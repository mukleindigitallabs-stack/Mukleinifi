/**
 * Standalone Ubuntu VPS Background Worker Runner (mukleinifi-worker.service).
 * Polls PostgreSQL `background_jobs` using FOR UPDATE SKIP LOCKED (zero Redis)
 * and schedules periodic voucher expiry, session expiry, usage aggregation,
 * payment reconciliation, and database maintenance jobs.
 */
import 'dotenv/config';
import { closePool, isPostgresConfigured } from '../../db/index.ts';
import { RadiusService } from '../radius/radius.service.ts';
import { JobQueueService } from './job-queue.service.ts';

const POLL_INTERVAL_MS = Math.max(1000, Number(process.env.WORKER_POLL_MS || 5000));

async function schedulePeriodicJobs(queue: JobQueueService) {
  const minuteBucket = Math.floor(Date.now() / 60_000);
  await queue.enqueue('voucher-expiry', 'sweep-expired-vouchers', {}, { idempotencyKey: `sweep_v_${minuteBucket}` });
  await queue.enqueue('session-expiry', 'sweep-expired-sessions', {}, { idempotencyKey: `sweep_s_${minuteBucket}` });

  const fiveMinBucket = Math.floor(Date.now() / 300_000);
  await queue.enqueue('usage-calc', 'recompute-voucher-usage', {}, { idempotencyKey: `usage_${fiveMinBucket}` });

  const hourlyBucket = Math.floor(Date.now() / 3_600_000);
  await queue.enqueue('db-maintenance', 'cleanup-expired-records', {}, { idempotencyKey: `maint_${hourlyBucket}` });
}

async function main() {
  if (!isPostgresConfigured()) {
    console.error('Worker aborted: PostgreSQL connection env vars (DATABASE_URL or PG_HOST) are not set.');
    process.exit(1);
  }

  const radius = new RadiusService();
  const queue = new JobQueueService(radius);
  let shuttingDown = false;

  const stop = async () => {
    shuttingDown = true;
    await closePool();
    process.exit(0);
  };
  process.on('SIGINT', () => void stop());
  process.on('SIGTERM', () => void stop());

  console.log(`Mukleinifi PostgreSQL worker started (poll=${POLL_INTERVAL_MS}ms, Redis-free).`);

  while (!shuttingDown) {
    try {
      await schedulePeriodicJobs(queue);
      const summary = await queue.processBatch(20);
      if (summary.processed > 0) {
        console.log(
          `[worker] processed=${summary.processed} succeeded=${summary.succeeded} failed=${summary.failed}`,
        );
      }
    } catch (err) {
      console.error('[worker] loop error:', err instanceof Error ? err.message : String(err));
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }
}

void main();
