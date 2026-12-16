import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import net from 'node:net';
import { getPool, withPgTransaction } from '../../db/index.ts';
import { decryptSecret, encryptSecret, generateOpaqueToken, hashSessionToken } from '../../db/crypto.ts';
import { RadiusService } from '../radius/radius.service.ts';
import { JobQueueService } from '../worker/job-queue.service.ts';

export interface RouterBootstrapDto {
  routerId: string;
  tenantId: string;
  ownerUid: string;
  token: string;
  projectId: string;
  databaseId: string;
}

export interface RouterTestDto {
  host: string;
  apiPort?: number;
}

export interface RegisterRouterDto {
  id?: string;
  tenantId: string;
  siteId?: string;
  name: string;
  host: string;
  wgIp?: string;
  apiPort?: number;
  restPort?: number;
  connectionMode?: 'rest-ssl' | 'api-ssl' | 'heartbeat';
  apiUsername?: string;
  apiPassword?: string;
  radiusSecret: string;
  radiusCoaPort?: number;
}

export function validateRouterTargetHost(rawHost: string): string {
  const host = rawHost.trim();
  if (!host || host.length > 253) {
    throw new BadRequestException('Invalid router host address.');
  }
  const lower = host.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.startsWith('169.254.') ||
    lower === 'metadata.google.internal'
  ) {
    throw new BadRequestException('Router host points to a restricted loopback or metadata address.');
  }
  if (!/^[a-zA-Z0-9.:-]+$/.test(host)) {
    throw new BadRequestException('Router host contains unsupported characters.');
  }
  return host;
}

@Injectable()
export class RoutersService {
  constructor(
    @Inject(JobQueueService) private readonly jobQueue: JobQueueService,
    @Inject(RadiusService) private readonly radiusService: RadiusService,
  ) {}

  createBootstrapScript(input: RouterBootstrapDto): string {
    const validId = (value: string) => /^[A-Za-z0-9_-]{1,128}$/.test(value);
    if (!validId(input.routerId) || !validId(input.tenantId) || !validId(input.ownerUid)) {
      throw new BadRequestException('Invalid router setup identifiers.');
    }
    if (!/^[a-f0-9]{64}$/.test(input.token)) {
      throw new BadRequestException('Invalid router setup token.');
    }
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(input.projectId)) {
      throw new BadRequestException('Invalid Firebase project identifier.');
    }
    if (input.databaseId !== '(default)' && !/^[A-Za-z0-9_-]{1,128}$/.test(input.databaseId)) {
      throw new BadRequestException('Invalid Firestore database identifier.');
    }

    const vpsApiBase = process.env.APP_URL?.trim()?.replace(/\/+$/, '');
    const quoteRouterOs = (value: string) =>
      `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`;

    if (vpsApiBase) {
      const heartbeatUrl = `${vpsApiBase}/api/v1/routers/${encodeURIComponent(input.routerId)}/heartbeat`;
      const payload = JSON.stringify({
        routerId: input.routerId,
        tenantId: input.tenantId,
        token: input.token,
      });
      const heartbeatCommand = `/tool fetch url=${quoteRouterOs(heartbeatUrl)} http-method=post http-header-field=${quoteRouterOs('Content-Type: application/json')} http-data=${quoteRouterOs(payload)} output=none check-certificate=yes`;
      return [
        '# Mukleinifi VPS secure outbound router link',
        '/system scheduler remove [find where name="mukleinifi-heartbeat"]',
        '/system script remove [find where name="mukleinifi-heartbeat"]',
        `/system script add name=mukleinifi-heartbeat policy=ftp,read,test source=${quoteRouterOs(heartbeatCommand)}`,
        '/system scheduler add name=mukleinifi-heartbeat interval=5m start-time=startup on-event="/system script run mukleinifi-heartbeat" policy=ftp,read,test',
        '/system script run mukleinifi-heartbeat',
        '',
      ].join('\n');
    }

    const databasePath = encodeURIComponent(input.databaseId);
    const documentName = `projects/${input.projectId}/databases/${input.databaseId}/documents/tenants/${input.tenantId}/routerLinks/${input.routerId}`;
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${input.projectId}/databases/${databasePath}/documents:commit`;
    const commitBody = JSON.stringify({
      writes: [
        {
          update: {
            name: documentName,
            fields: {
              routerId: { stringValue: input.routerId },
              tenantId: { stringValue: input.tenantId },
              ownerUid: { stringValue: input.ownerUid },
              token: { stringValue: input.token },
              linked: { booleanValue: true },
            },
          },
          updateMask: { fieldPaths: ['routerId', 'tenantId', 'ownerUid', 'token', 'linked'] },
          updateTransforms: [{ fieldPath: 'linkedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    });
    const heartbeatCommand = `/tool fetch url=${quoteRouterOs(commitUrl)} http-method=post http-header-field=${quoteRouterOs('Content-Type: application/json')} http-data=${quoteRouterOs(commitBody)} output=none check-certificate=yes`;

    return [
      '# Mukleinifi secure outbound router link',
      '/system scheduler remove [find where name="mukleinifi-heartbeat"]',
      '/system script remove [find where name="mukleinifi-heartbeat"]',
      `/system script add name=mukleinifi-heartbeat policy=ftp,read,test source=${quoteRouterOs(heartbeatCommand)}`,
      '/system scheduler add name=mukleinifi-heartbeat interval=5m start-time=startup on-event="/system script run mukleinifi-heartbeat" policy=ftp,read,test',
      '/system script run mukleinifi-heartbeat',
      '',
    ].join('\n');
  }

  async registerRouterInPostgres(dto: RegisterRouterDto) {
    const host = validateRouterTargetHost(dto.host);
    const wgIp = dto.wgIp?.trim() ? validateRouterTargetHost(dto.wgIp) : null;
    if (!dto.radiusSecret?.trim() || dto.radiusSecret.trim().length < 8) {
      throw new BadRequestException('RADIUS shared secret must be at least 8 characters.');
    }

    const routerId = dto.id?.trim() || `rtr_${generateOpaqueToken(8)}`;
    const encryptedRadius = encryptSecret(dto.radiusSecret.trim());
    const encryptedApi = dto.apiPassword?.trim() ? encryptSecret(dto.apiPassword.trim()) : null;
    const heartbeatToken = generateOpaqueToken(32);
    const heartbeatTokenHash = hashSessionToken(heartbeatToken);
    const coaPort = Number(dto.radiusCoaPort) || 3799;

    await withPgTransaction(async (tx) => {
      await tx.query(
        `INSERT INTO routers (
          id, tenant_id, site_id, name, host, wg_ip, api_port, rest_port,
          connection_mode, api_username, encrypted_api_secret, radius_secret_encrypted,
          radius_coa_port, nas_short_name, heartbeat_token_hash, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'Pending')
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          host = EXCLUDED.host,
          wg_ip = EXCLUDED.wg_ip,
          api_port = EXCLUDED.api_port,
          rest_port = EXCLUDED.rest_port,
          connection_mode = EXCLUDED.connection_mode,
          api_username = COALESCE(EXCLUDED.api_username, routers.api_username),
          encrypted_api_secret = COALESCE(EXCLUDED.encrypted_api_secret, routers.encrypted_api_secret),
          radius_secret_encrypted = EXCLUDED.radius_secret_encrypted,
          radius_coa_port = EXCLUDED.radius_coa_port,
          updated_at = NOW()`,
        [
          routerId,
          dto.tenantId,
          dto.siteId || null,
          dto.name.trim(),
          host,
          wgIp,
          Number(dto.apiPort) || 8729,
          Number(dto.restPort) || 443,
          dto.connectionMode || 'rest-ssl',
          dto.apiUsername?.trim() || null,
          encryptedApi,
          encryptedRadius,
          coaPort,
          dto.name.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'mikrotik',
          heartbeatTokenHash,
        ],
      );

      await this.radiusService.syncRouterNas(tx, {
        host,
        wgIp,
        name: dto.name.trim(),
        coaPort,
        radiusSecret: dto.radiusSecret.trim(),
        tenantId: dto.tenantId,
      });
    });

    return {
      ok: true,
      id: routerId,
      tenantId: dto.tenantId,
      name: dto.name.trim(),
      host,
      wgIp,
      radiusCoaPort: coaPort,
      heartbeatToken,
      status: 'Pending',
    };
  }

  async recordHeartbeat(routerId: string, tenantId: string, rawToken: string) {
    const pool = getPool();
    if (!pool) {
      throw new BadRequestException('PostgreSQL database is not configured.');
    }
    const tokenHash = hashSessionToken(rawToken);
    const res = await pool.query<{ id: string }>(
      `UPDATE routers
       SET status = 'Online', last_seen_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 AND heartbeat_token_hash = $3
       RETURNING id`,
      [routerId, tenantId, tokenHash],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException('Router heartbeat token did not match.');
    }
    return { ok: true, routerId, status: 'Online', lastSeenAt: new Date().toISOString() };
  }

  async listRouters(tenantId?: string) {
    const pool = getPool();
    if (!pool) return [];
    const res = tenantId
      ? await pool.query(
          `SELECT id, tenant_id, site_id, name, host, wg_ip, api_port, rest_port, connection_mode,
                  radius_coa_port, nas_short_name, status, last_seen_at, ros_version, board_name,
                  cpu_load, memory_pct, created_at, updated_at
           FROM routers WHERE tenant_id = $1 ORDER BY created_at DESC`,
          [tenantId],
        )
      : await pool.query(
          `SELECT id, tenant_id, site_id, name, host, wg_ip, api_port, rest_port, connection_mode,
                  radius_coa_port, nas_short_name, status, last_seen_at, ros_version, board_name,
                  cpu_load, memory_pct, created_at, updated_at
           FROM routers ORDER BY created_at DESC LIMIT 200`,
        );
    return res.rows;
  }

  private tcpProbe(
    host: string,
    port: number,
    timeoutMs = 2400,
  ): Promise<{ reachable: boolean; latencyMs: number; error?: string }> {
    return new Promise((resolve) => {
      const start = Date.now();
      const socket = new net.Socket();
      let settled = false;

      const finish = (reachable: boolean, error?: string) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve({ reachable, latencyMs: Date.now() - start, error });
      };

      socket.setTimeout(timeoutMs);
      socket.once('connect', () => finish(true));
      socket.once('timeout', () => finish(false, `Timed out after ${timeoutMs}ms connecting to ${host}:${port}`));
      socket.once('error', (err) => finish(false, err.message));

      try {
        socket.connect(port, host);
      } catch (err) {
        finish(false, err instanceof Error ? err.message : 'Socket error');
      }
    });
  }

  async testRouterConnectivity(routerId: string, body: RouterTestDto) {
    const safeHost = validateRouterTargetHost(body.host);
    const port = Number(body.apiPort) || 8728;
    const pool = getPool();

    // If stored REST credentials exist in PostgreSQL, attempt RouterOS REST system/resource query over HTTPS
    if (pool) {
      const rRes = await pool.query<{
        id: string;
        wg_ip: string | null;
        host: string;
        rest_port: number;
        connection_mode: string;
        api_username: string | null;
        encrypted_api_secret: string | null;
      }>(
        `SELECT id, wg_ip, host, rest_port, connection_mode, api_username, encrypted_api_secret
         FROM routers WHERE id = $1 LIMIT 1`,
        [routerId],
      );

      const stored = rRes.rows[0];
      if (stored?.api_username && stored.encrypted_api_secret && stored.connection_mode === 'rest-ssl') {
        const target = stored.wg_ip || stored.host;
        const secret = decryptSecret(stored.encrypted_api_secret);
        const auth = Buffer.from(`${stored.api_username}:${secret}`).toString('base64');
        const start = Date.now();
        try {
          const resp = await fetch(`https://${target}:${stored.rest_port || 443}/rest/system/resource`, {
            headers: { Authorization: `Basic ${auth}` },
            signal: AbortSignal.timeout(4000),
          });
          if (resp.ok) {
            const info = (await resp.json()) as Record<string, string>;
            const latencyMs = Date.now() - start;
            const totalMem = Number(info['total-memory'] || 0);
            const freeMem = Number(info['free-memory'] || 0);
            const memoryPct = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0;
            const cpuLoad = Number(info['cpu-load'] || 0);
            await pool.query(
              `UPDATE routers
               SET status = 'Online', last_seen_at = NOW(), ros_version = $2, board_name = $3,
                   cpu_load = $4, memory_pct = $5, updated_at = NOW()
               WHERE id = $1`,
              [routerId, info.version || null, info['board-name'] || null, cpuLoad, memoryPct],
            );
            return {
              ok: true,
              routerId,
              status: 'Online',
              latencyMs,
              identity: info['board-name'] || 'RouterOS REST',
              rosVersion: info.version || '7.x',
              boardName: info['board-name'] || 'MikroTik',
              cpuLoad,
              memoryPct,
              uptime: info.uptime || 'Reported',
              checkedAt: new Date().toISOString(),
            };
          }
        } catch {
          // Fall through to TCP probe
        }
      }
    }

    const probe = await this.tcpProbe(safeHost, port);
    if (!probe.reachable) {
      return {
        ok: false,
        routerId,
        status: 'Offline',
        latencyMs: probe.latencyMs,
        error: probe.error || `Unable to reach ${safeHost}:${port}`,
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      ok: true,
      routerId,
      status: 'Online',
      latencyMs: probe.latencyMs,
      identity: 'Not authenticated',
      rosVersion: 'Not queried',
      boardName: 'TCP port reachable',
      cpuLoad: 0,
      memoryPct: 0,
      uptime: 'Not reported',
      checkedAt: new Date().toISOString(),
    };
  }

  async syncVouchers(routerId: string, voucherCodes: string[], _host: string) {
    const pool = getPool();
    if (!pool) {
      return {
        ok: false,
        routerId,
        syncedCount: 0,
        message: 'PostgreSQL database is required to sync vouchers into FreeRADIUS.',
      };
    }

    let syncedCount = 0;
    await withPgTransaction(async (tx) => {
      const rows = voucherCodes.length
        ? await tx.query<{
            username: string;
            password: string;
            status: string;
            expires_at: string | Date | null;
            duration_limit_seconds: number;
            used_seconds: number;
            data_limit_bytes: string | number | null;
            used_bytes: string | number;
            download_kbps: number;
            upload_kbps: number;
            simultaneous_use: number;
            package_id: string;
          }>(
            `SELECT username, password, status, expires_at, duration_limit_seconds, used_seconds,
                    data_limit_bytes, used_bytes, download_kbps, upload_kbps, simultaneous_use, package_id
             FROM vouchers WHERE username = ANY($1::text[])`,
            [voucherCodes],
          )
        : await tx.query<{
            username: string;
            password: string;
            status: string;
            expires_at: string | Date | null;
            duration_limit_seconds: number;
            used_seconds: number;
            data_limit_bytes: string | number | null;
            used_bytes: string | number;
            download_kbps: number;
            upload_kbps: number;
            simultaneous_use: number;
            package_id: string;
          }>(
            `SELECT username, password, status, expires_at, duration_limit_seconds, used_seconds,
                    data_limit_bytes, used_bytes, download_kbps, upload_kbps, simultaneous_use, package_id
             FROM vouchers WHERE (router_id = $1 OR router_id IS NULL) AND status IN ('Unused', 'Active')`,
            [routerId],
          );

      for (const v of rows.rows) {
        await this.radiusService.syncVoucherToRadius(tx, {
          username: v.username,
          password: v.password,
          status: v.status,
          expiresAt: v.expires_at ? new Date(v.expires_at) : null,
          durationLimitSeconds: Number(v.duration_limit_seconds),
          usedSeconds: Number(v.used_seconds || 0),
          dataLimitBytes: v.data_limit_bytes != null ? Number(v.data_limit_bytes) : null,
          usedBytes: Number(v.used_bytes || 0),
          downloadKbps: Number(v.download_kbps),
          uploadKbps: Number(v.upload_kbps),
          simultaneousUse: Number(v.simultaneous_use || 1),
          radiusGroupName: `pkg_${v.package_id}`,
        });
        syncedCount++;
      }
    });

    await this.jobQueue.enqueue('router-sync', 'radius-voucher-sync', { routerId, syncedCount });
    return {
      ok: true,
      routerId,
      syncedCount,
      message: `Synchronized ${syncedCount} voucher(s) into PostgreSQL FreeRADIUS tables.`,
    };
  }
}
