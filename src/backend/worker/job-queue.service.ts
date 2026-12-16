import { Inject, Injectable, Optional } from '@nestjs/common';
import crypto from 'node:crypto';
import { getPool, isPostgresConfigured, withPgTransaction, type SqlExecutor } from '../../db/index.ts';
import { decryptSecret } from '../../db/crypto.ts';
import { RadiusService } from '../radius/radius.service.ts';

export type JobQueueName =
  | 'router-sync'
  | 'radius-accounting'
  | 'payment-verify'
  | 'voucher-expiry'
  | 'payment-reconcile'
  | 'session-expiry'
  | 'customer-notifications'
  | 'usage-calc'
  | 'radius-disconnect'
  | 'db-maintenance';

export interface QueuedJob<T = Record<string, unknown>> {
  id: string;
  queue: JobQueueName;
  name: string;
  tenantId?: string | null;
  payload: T;
  status: 'pending' | 'processing' | 'completed' | 'active' | 'failed' | 'dead';
  attempts: number;
  createdAt: string;
  finishedAt?: string;
  lastError?: string | null;
}

/**
 * PostgreSQL-backed background job queue using FOR UPDATE SKIP LOCKED.
 * Replaces Redis/BullMQ completely while preventing duplicate concurrent execution.
 */
@Injectable()
export class JobQueueService {
  private readonly memoryJobs: QueuedJob[] = [];
  private readonly workerId = `worker_${process.pid}_${crypto.randomBytes(3).toString('hex')}`;

  constructor(@Optional() @Inject(RadiusService) private readonly radiusService?: RadiusService) {}

  async enqueue<T extends Record<string, unknown>>(
    queue: JobQueueName,
    name: string,
    payload: T,
    options?: {
      tenantId?: string | null;
      idempotencyKey?: string;
      runAt?: Date;
      maxAttempts?: number;
      executor?: SqlExecutor;
    },
  ): Promise<QueuedJob<T>> {
    const pool = options?.executor ?? getPool();
    if (!pool) {
      const memJob: QueuedJob<T> = {
        id: `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        queue,
        name,
        tenantId: options?.tenantId ?? null,
        payload,
        status: 'completed',
        attempts: 1,
        createdAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
      };
      this.memoryJobs.unshift(memJob);
      if (this.memoryJobs.length > 100) this.memoryJobs.length = 100;
      return memJob;
    }

    const runAt = (options?.runAt ?? new Date()).toISOString();
    const maxAttempts = options?.maxAttempts ?? 5;

    if (options?.idempotencyKey) {
      const res = await pool.query<{
        id: number;
        queue: JobQueueName;
        job_name: string;
        tenant_id: string | null;
        payload: T;
        status: QueuedJob['status'];
        attempts: number;
        created_at: string;
      }>(
        `INSERT INTO background_jobs (queue, job_name, tenant_id, payload, status, max_attempts, idempotency_key, run_at)
         VALUES ($1,$2,$3,$4::jsonb,'pending',$5,$6,$7)
         ON CONFLICT (idempotency_key) DO UPDATE SET updated_at = NOW()
         RETURNING id, queue, job_name, tenant_id, payload, status, attempts, created_at`,
        [queue, name, options.tenantId || null, JSON.stringify(payload), maxAttempts, options.idempotencyKey, runAt],
      );
      const row = res.rows[0];
      return {
        id: String(row.id),
        queue: row.queue,
        name: row.job_name,
        tenantId: row.tenant_id,
        payload: row.payload,
        status: row.status,
        attempts: Number(row.attempts),
        createdAt: new Date(row.created_at).toISOString(),
      };
    }

    const res = await pool.query<{
      id: number;
      queue: JobQueueName;
      job_name: string;
      tenant_id: string | null;
      payload: T;
      status: QueuedJob['status'];
      attempts: number;
      created_at: string;
    }>(
      `INSERT INTO background_jobs (queue, job_name, tenant_id, payload, status, max_attempts, run_at)
       VALUES ($1,$2,$3,$4::jsonb,'pending',$5,$6)
       RETURNING id, queue, job_name, tenant_id, payload, status, attempts, created_at`,
      [queue, name, options?.tenantId || null, JSON.stringify(payload), maxAttempts, runAt],
    );
    const row = res.rows[0];
    return {
      id: String(row.id),
      queue: row.queue,
      name: row.job_name,
      tenantId: row.tenant_id,
      payload: row.payload,
      status: row.status,
      attempts: Number(row.attempts),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  /**
   * Atomically claims up to `batchSize` eligible jobs using PostgreSQL FOR UPDATE SKIP LOCKED.
   */
  async claimPendingJobs(batchSize = 10, executorOverride?: SqlExecutor): Promise<QueuedJob[]> {
    const run = async (tx: SqlExecutor): Promise<QueuedJob[]> => {
      const candidates = await tx.query<{ id: number }>(
        `SELECT id
         FROM background_jobs
         WHERE status IN ('pending', 'failed')
           AND run_at <= NOW()
           AND attempts < max_attempts
         ORDER BY run_at ASC, id ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED`,
        [batchSize],
      );
      if (candidates.rows.length === 0) return [];

      const ids = candidates.rows.map((r) => Number(r.id));
      const placeholders = ids.map((_, idx) => `$${idx + 2}`).join(', ');
      const claimed = await tx.query<{
        id: number;
        queue: JobQueueName;
        job_name: string;
        tenant_id: string | null;
        payload: Record<string, unknown>;
        attempts: number;
        created_at: string;
      }>(
        `UPDATE background_jobs
         SET status = 'processing',
             attempts = attempts + 1,
             locked_at = NOW(),
             locked_by = $1,
             updated_at = NOW()
         WHERE id IN (${placeholders})
         RETURNING id, queue, job_name, tenant_id, payload, attempts, created_at`,
        [this.workerId, ...ids],
      );

      return claimed.rows.map((r) => ({
        id: String(r.id),
        queue: r.queue,
        name: r.job_name,
        tenantId: r.tenant_id,
        payload: r.payload || {},
        status: 'processing',
        attempts: Number(r.attempts),
        createdAt: new Date(r.created_at).toISOString(),
      }));
    };

    if (executorOverride) return run(executorOverride);
    if (!isPostgresConfigured()) return [];
    return withPgTransaction(run);
  }

  async markCompleted(jobId: string, executorOverride?: SqlExecutor): Promise<void> {
    const pool = executorOverride ?? getPool();
    if (!pool) return;
    await pool.query(
      `UPDATE background_jobs
       SET status = 'completed', finished_at = NOW(), locked_at = NULL, updated_at = NOW()
       WHERE id = $1`,
      [Number(jobId)],
    );
  }

  async markFailed(jobId: string, attempts: number, errorMessage: string, executorOverride?: SqlExecutor): Promise<void> {
    const pool = executorOverride ?? getPool();
    if (!pool) return;
    const backoffSeconds = Math.min(3600, Math.pow(2, Math.max(1, attempts)) * 15);
    const nextRunAt = new Date(Date.now() + backoffSeconds * 1000).toISOString();
    await pool.query(
      `UPDATE background_jobs
       SET status = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'failed' END,
           last_error = $2,
           locked_at = NULL,
           run_at = $3,
           updated_at = NOW()
       WHERE id = $1`,
      [Number(jobId), errorMessage.slice(0, 1000), nextRunAt],
    );
  }

  /**
   * Executes one batch of PostgreSQL SKIP LOCKED jobs.
   */
  async processBatch(batchSize = 10, executorOverride?: SqlExecutor): Promise<{ processed: number; succeeded: number; failed: number }> {
    const jobs = await this.claimPendingJobs(batchSize, executorOverride);
    let succeeded = 0;
    let failed = 0;

    for (const job of jobs) {
      try {
        await this.executeJob(job, executorOverride);
        await this.markCompleted(job.id, executorOverride);
        succeeded++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await this.markFailed(job.id, job.attempts, msg, executorOverride);
        failed++;
      }
    }

    return { processed: jobs.length, succeeded, failed };
  }

  async executeJob(job: QueuedJob, executorOverride?: SqlExecutor): Promise<void> {
    const pool = executorOverride ?? getPool();
    if (!pool) return;

    switch (job.queue) {
      case 'voucher-expiry': {
        const expiredRes = await pool.query<{ id: string; username: string }>(
          `UPDATE vouchers
           SET status = 'Expired', updated_at = NOW()
           WHERE status IN ('Unused', 'Active')
             AND (
               (expires_at IS NOT NULL AND expires_at <= NOW())
               OR used_seconds >= duration_limit_seconds
               OR (data_limit_bytes IS NOT NULL AND data_limit_bytes > 0 AND used_bytes >= data_limit_bytes)
             )
           RETURNING id, username`,
        );
        for (const row of expiredRes.rows) {
          await pool.query('DELETE FROM radcheck WHERE username = $1', [row.username]);
          await this.enqueue(
            'radius-disconnect',
            'disconnect-expired-voucher',
            { username: row.username, reason: 'Voucher expired' },
            { idempotencyKey: `disc_v_${row.id}`, executor: pool },
          );
        }
        break;
      }

      case 'session-expiry': {
        const active = await pool.query<{
          acctsessionid: string;
          acctuniqueid: string;
          username: string;
          nasipaddress: string;
          framedipaddress: string | null;
        }>(
          `SELECT a.acctsessionid, a.acctuniqueid, a.username, a.nasipaddress::text AS nasipaddress, a.framedipaddress::text AS framedipaddress
           FROM radacct a
           JOIN vouchers v ON v.username = a.username
           WHERE a.acctstoptime IS NULL
             AND (
               v.status IN ('Expired', 'Revoked')
               OR (v.expires_at IS NOT NULL AND v.expires_at <= NOW())
               OR v.used_seconds >= v.duration_limit_seconds
               OR (v.data_limit_bytes IS NOT NULL AND v.data_limit_bytes > 0 AND v.used_bytes >= v.data_limit_bytes)
             )
           LIMIT 50`,
        );
        for (const sess of active.rows) {
          await this.enqueue(
            'radius-disconnect',
            'disconnect-expired-session',
            {
              username: sess.username,
              acctSessionId: sess.acctsessionid,
              acctUniqueId: sess.acctuniqueid,
              nasIpAddress: sess.nasipaddress,
              framedIpAddress: sess.framedipaddress,
            },
            { idempotencyKey: `disc_s_${sess.acctuniqueid}`, executor: pool },
          );
        }
        break;
      }

      case 'radius-disconnect': {
        const username = String(job.payload.username || '');
        const nasIp = job.payload.nasIpAddress ? String(job.payload.nasIpAddress) : '';
        const acctSessionId = job.payload.acctSessionId ? String(job.payload.acctSessionId) : '';
        const framedIp = job.payload.framedIpAddress ? String(job.payload.framedIpAddress) : null;
        if (!username) break;

        let targets: Array<{ acctsessionid: string; acctuniqueid: string; nasipaddress: string; framedipaddress: string | null }> = [];
        if (nasIp && acctSessionId) {
          targets = [{ acctsessionid: acctSessionId, acctuniqueid: String(job.payload.acctUniqueId || ''), nasipaddress: nasIp, framedipaddress: framedIp }];
        } else {
          const open = await pool.query<{ acctsessionid: string; acctuniqueid: string; nasipaddress: string; framedipaddress: string | null }>(
            `SELECT acctsessionid, acctuniqueid, nasipaddress::text AS nasipaddress, framedipaddress::text AS framedipaddress
             FROM radacct WHERE username = $1 AND acctstoptime IS NULL`,
            [username],
          );
          targets = open.rows;
        }

        const radius = this.radiusService ?? new RadiusService();
        for (const t of targets) {
          const routerRes = await pool.query<{ radius_secret_encrypted: string; radius_coa_port: number }>(
            `SELECT radius_secret_encrypted, radius_coa_port FROM routers WHERE host = $1 OR wg_ip = $1 LIMIT 1`,
            [t.nasipaddress],
          );
          const secret = routerRes.rows[0]?.radius_secret_encrypted
            ? decryptSecret(routerRes.rows[0].radius_secret_encrypted)
            : process.env.RADIUS_SHARED_SECRET || '';
          const coaPort = Number(routerRes.rows[0]?.radius_coa_port || 3799);
          if (secret) {
            await radius.sendDisconnectRequest({
              targetHost: t.nasipaddress,
              coaPort,
              radiusSecret: secret,
              username,
              acctSessionId: t.acctsessionid,
              framedIpAddress: t.framedipaddress,
              dryRun: Boolean(job.payload.dryRun),
            });
          }
          await pool.query(
            `UPDATE radacct SET acctstoptime = NOW(), acctterminatecause = 'Admin-Reset'
             WHERE acctsessionid = $1 AND username = $2 AND acctstoptime IS NULL`,
            [t.acctsessionid, username],
          );
        }
        break;
      }

      case 'usage-calc': {
        await pool.query(
          `UPDATE vouchers v
           SET used_seconds = COALESCE(agg.sec, 0),
               used_bytes = COALESCE(agg.bytes, 0),
               updated_at = NOW()
           FROM (
             SELECT username,
                    SUM(COALESCE(acctsessiontime, 0))::int AS sec,
                    SUM(COALESCE(acctinputoctets, 0) + COALESCE(acctoutputoctets, 0))::bigint AS bytes
             FROM radacct
             GROUP BY username
           ) agg
           WHERE v.username = agg.username`,
        );
        break;
      }

      case 'customer-notifications': {
        const notifId = job.payload.notificationId ? String(job.payload.notificationId) : null;
        if (notifId) {
          await pool.query(
            `UPDATE notifications SET status = 'Sent', sent_at = NOW() WHERE id = $1 AND status = 'Pending'`,
            [notifId],
          );
        }
        break;
      }

      case 'payment-reconcile': {
        // Triggered from API/worker cron; checks Pending payments older than 60s
        break;
      }

      case 'db-maintenance': {
        await pool.query(`DELETE FROM auth_sessions WHERE expires_at < NOW() - INTERVAL '7 days'`);
        await pool.query(`DELETE FROM background_jobs WHERE status = 'completed' AND finished_at < NOW() - INTERVAL '30 days'`);
        break;
      }

      default:
        break;
    }
  }

  async listRecent(limit = 20, tenantId?: string): Promise<QueuedJob[]> {
    const pool = getPool();
    if (!pool) {
      const items = tenantId ? this.memoryJobs.filter((j) => j.tenantId === tenantId) : this.memoryJobs;
      return items.slice(0, limit);
    }
    try {
      const res = await pool.query<{
        id: number;
        queue: JobQueueName;
        job_name: string;
        tenant_id: string | null;
        payload: Record<string, unknown>;
        status: QueuedJob['status'];
        attempts: number;
        last_error: string | null;
        created_at: string;
        finished_at: string | null;
      }>(
        tenantId
          ? `SELECT id, queue, job_name, tenant_id, payload, status, attempts, last_error, created_at, finished_at
             FROM background_jobs
             WHERE tenant_id = $1
             ORDER BY id DESC
             LIMIT $2`
          : `SELECT id, queue, job_name, tenant_id, payload, status, attempts, last_error, created_at, finished_at
             FROM background_jobs
             ORDER BY id DESC
             LIMIT $1`,
        tenantId ? [tenantId, limit] : [limit],
      );
      return res.rows.map((r) => ({
        id: String(r.id),
        queue: r.queue,
        name: r.job_name,
        tenantId: r.tenant_id,
        payload: r.payload || {},
        status: r.status,
        attempts: Number(r.attempts),
        lastError: r.last_error,
        createdAt: new Date(r.created_at).toISOString(),
        finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : undefined,
      }));
    } catch {
      return this.memoryJobs.slice(0, limit);
    }
  }
}
