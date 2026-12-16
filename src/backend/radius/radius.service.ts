import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import dgram from 'node:dgram';
import { spawn } from 'node:child_process';
import { getPool, withPgTransaction, type SqlExecutor } from '../../db/index.ts';
import { decryptSecret } from '../../db/crypto.ts';

function runRadclient(args: string[], stdinPayload: string): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('radclient', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('radclient timed out'));
    }, 4000);

    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });

    child.stdin.write(stdinPayload);
    child.stdin.end();
  });
}

export interface RadiusAuthRequest {
  username: string;
  password: string;
  nasIpAddress: string;
  callingStationId?: string;
  calledStationId?: string;
}

export interface RadiusAuthResponse {
  accepted: boolean;
  reply: 'Access-Accept' | 'Access-Reject';
  reason?: string;
  attributes: Record<string, string | number>;
}

export interface RadiusAccountingInput {
  acctStatusType: 'Start' | 'Interim-Update' | 'Stop';
  acctSessionId: string;
  acctUniqueId?: string;
  username: string;
  nasIpAddress: string;
  callingStationId?: string;
  calledStationId?: string;
  framedIpAddress?: string;
  acctSessionTime?: number;
  acctInputOctets?: number;
  acctOutputOctets?: number;
  acctTerminateCause?: string;
}

export interface DisconnectSessionResult {
  ok: boolean;
  mode: 'radclient' | 'udp-rfc5176' | 'dry-run';
  targetHost: string;
  coaPort: number;
  acctSessionId: string;
  username: string;
  code?: 'Disconnect-ACK' | 'Disconnect-NAK' | 'Timeout';
  message: string;
}

function formatFreeRadiusExpiration(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(date.getUTCDate()).padStart(2, '0');
  const mon = months[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${day} ${mon} ${year} ${hh}:${mm}:${ss}`;
}

function encodeRadiusStringAttr(type: number, value: string): Buffer {
  const valBuf = Buffer.from(value, 'utf8');
  const out = Buffer.alloc(2 + valBuf.length);
  out[0] = type;
  out[1] = out.length;
  valBuf.copy(out, 2);
  return out;
}

/**
 * Builds an RFC 5176 RADIUS Disconnect-Request packet (Code 40) signed with the NAS secret.
 */
export function buildRadiusDisconnectPacket(params: {
  identifier: number;
  secret: string;
  username: string;
  acctSessionId: string;
  framedIpAddress?: string | null;
}): Buffer {
  const attrs: Buffer[] = [encodeRadiusStringAttr(1, params.username)];
  if (params.acctSessionId) {
    attrs.push(encodeRadiusStringAttr(44, params.acctSessionId));
  }
  if (params.framedIpAddress) {
    const octets = params.framedIpAddress.split('.').map((n) => Number(n));
    if (octets.length === 4 && octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      const ipBuf = Buffer.alloc(6);
      ipBuf[0] = 8; // Framed-IP-Address
      ipBuf[1] = 6;
      octets.forEach((o, i) => {
        ipBuf[2 + i] = o;
      });
      attrs.push(ipBuf);
    }
  }

  const attrBytes = Buffer.concat(attrs);
  const totalLen = 20 + attrBytes.length;
  const packet = Buffer.alloc(totalLen);
  packet[0] = 40; // Disconnect-Request
  packet[1] = params.identifier & 0xff;
  packet.writeUInt16BE(totalLen, 2);
  // Authenticator bytes [4..19] zeroed before MD5 per RFC 5176 Section 2.1
  attrBytes.copy(packet, 20);

  const authHash = crypto
    .createHash('md5')
    .update(packet)
    .update(Buffer.from(params.secret, 'utf8'))
    .digest();
  authHash.copy(packet, 4);
  return packet;
}

@Injectable()
export class RadiusService {
  async syncRouterNas(
    tx: SqlExecutor,
    router: { host: string; wgIp?: string | null; name: string; coaPort: number; radiusSecret: string; tenantId: string },
  ): Promise<void> {
    const nasIp = router.wgIp?.trim() || router.host.trim();
    const shortname = router.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'mikrotik';
    await tx.query(
      `INSERT INTO nas (nasname, shortname, type, ports, secret, description)
       VALUES ($1, $2, 'mikrotik', $3, $4, $5)
       ON CONFLICT (nasname) DO UPDATE SET
         shortname = EXCLUDED.shortname,
         ports = EXCLUDED.ports,
         secret = EXCLUDED.secret,
         description = EXCLUDED.description`,
      [nasIp, shortname, router.coaPort || 3799, router.radiusSecret, `Tenant ${router.tenantId}`],
    );
  }

  async syncPackageGroup(
    tx: SqlExecutor,
    pkg: {
      radiusGroupName: string;
      downloadKbps: number;
      uploadKbps: number;
      durationLimitSeconds: number;
      dataLimitBytes: number | null;
      simultaneousUse: number;
    },
  ): Promise<void> {
    await tx.query('DELETE FROM radgroupcheck WHERE groupname = $1', [pkg.radiusGroupName]);
    await tx.query(
      `INSERT INTO radgroupcheck (groupname, attribute, op, value) VALUES ($1, 'Simultaneous-Use', ':=', $2)`,
      [pkg.radiusGroupName, String(Math.max(1, pkg.simultaneousUse))],
    );

    await tx.query('DELETE FROM radgroupreply WHERE groupname = $1', [pkg.radiusGroupName]);
    await tx.query(
      `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES
        ($1, 'Mikrotik-Rate-Limit', '=', $2),
        ($1, 'Session-Timeout', '=', $3),
        ($1, 'Acct-Interim-Interval', '=', '300')`,
      [
        pkg.radiusGroupName,
        `${pkg.uploadKbps}k/${pkg.downloadKbps}k`,
        String(Math.max(60, pkg.durationLimitSeconds)),
      ],
    );

    if (pkg.dataLimitBytes && pkg.dataLimitBytes > 0) {
      await tx.query(
        `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ($1, 'Mikrotik-Total-Limit', '=', $2)`,
        [pkg.radiusGroupName, String(pkg.dataLimitBytes)],
      );
    }
  }

  async syncVoucherToRadius(
    tx: SqlExecutor,
    voucher: {
      username: string;
      password: string;
      status: string;
      expiresAt: Date | null;
      durationLimitSeconds: number;
      usedSeconds: number;
      dataLimitBytes: number | null;
      usedBytes: number;
      downloadKbps: number;
      uploadKbps: number;
      simultaneousUse: number;
      radiusGroupName: string;
    },
  ): Promise<void> {
    await tx.query('DELETE FROM radcheck WHERE username = $1', [voucher.username]);
    await tx.query('DELETE FROM radreply WHERE username = $1', [voucher.username]);
    await tx.query('DELETE FROM radusergroup WHERE username = $1', [voucher.username]);

    if (voucher.status !== 'Unused' && voucher.status !== 'Active') {
      return;
    }

    await tx.query(
      `INSERT INTO radcheck (username, attribute, op, value) VALUES
        ($1, 'Cleartext-Password', ':=', $2),
        ($1, 'Simultaneous-Use', ':=', $3)`,
      [voucher.username, voucher.password, String(Math.max(1, voucher.simultaneousUse))],
    );

    if (voucher.expiresAt) {
      await tx.query(
        `INSERT INTO radcheck (username, attribute, op, value) VALUES ($1, 'Expiration', ':=', $2)`,
        [voucher.username, formatFreeRadiusExpiration(voucher.expiresAt)],
      );
    }

    const remainingSeconds = Math.max(0, voucher.durationLimitSeconds - voucher.usedSeconds);
    const rateLimit = `${voucher.uploadKbps}k/${voucher.downloadKbps}k`;
    await tx.query(
      `INSERT INTO radreply (username, attribute, op, value) VALUES
        ($1, 'Mikrotik-Rate-Limit', '=', $2),
        ($1, 'Session-Timeout', '=', $3),
        ($1, 'Acct-Interim-Interval', '=', '300')`,
      [voucher.username, rateLimit, String(remainingSeconds)],
    );

    if (voucher.dataLimitBytes && voucher.dataLimitBytes > 0) {
      const remainingBytes = Math.max(0, voucher.dataLimitBytes - voucher.usedBytes);
      await tx.query(
        `INSERT INTO radreply (username, attribute, op, value) VALUES ($1, 'Mikrotik-Total-Limit', '=', $2)`,
        [voucher.username, String(remainingBytes)],
      );
    }

    await tx.query(
      `INSERT INTO radusergroup (username, groupname, priority) VALUES ($1, $2, 1)`,
      [voucher.username, voucher.radiusGroupName],
    );
  }

  /**
   * Evaluates a RADIUS Access-Request against PostgreSQL vouchers, radcheck, and radacct.
   */
  async authorizeRequest(
    req: RadiusAuthRequest,
    executorOverride?: SqlExecutor,
  ): Promise<RadiusAuthResponse> {
    const run = async (tx: SqlExecutor): Promise<RadiusAuthResponse> => {
      const reject = async (reason: string): Promise<RadiusAuthResponse> => {
        await tx.query(
          `INSERT INTO radpostauth (username, pass, reply, calledstationid, callingstationid, class)
           VALUES ($1, $2, 'Access-Reject', $3, $4, $5)`,
          [req.username, '[REDACTED]', req.calledStationId || null, req.callingStationId || null, reason],
        );
        return { accepted: false, reply: 'Access-Reject', reason, attributes: {} };
      };

      const vRes = await tx.query<{
        id: string;
        tenant_id: string;
        package_id: string;
        username: string;
        password: string;
        status: string;
        activated_at: string | Date | null;
        expires_at: string | Date | null;
        duration_limit_seconds: number;
        data_limit_bytes: string | number | null;
        used_seconds: number;
        used_bytes: string | number;
        download_kbps: number;
        upload_kbps: number;
        simultaneous_use: number;
      }>(
        `SELECT v.id, v.tenant_id, v.package_id, v.username, v.password, v.status,
                v.activated_at, v.expires_at, v.duration_limit_seconds, v.data_limit_bytes,
                v.used_seconds, v.used_bytes, v.download_kbps, v.upload_kbps, v.simultaneous_use
         FROM vouchers v
         WHERE v.username = $1
         LIMIT 1`,
        [req.username],
      );

      if (vRes.rows.length === 0) {
        return reject('Unknown voucher username.');
      }

      const voucher = vRes.rows[0];
      if (voucher.password !== req.password) {
        return reject('Invalid voucher password.');
      }
      if (voucher.status === 'Revoked') {
        return reject('Voucher has been revoked.');
      }
      if (voucher.status === 'Expired') {
        return reject('Voucher has expired.');
      }

      const now = new Date();
      let expiresAt = voucher.expires_at ? new Date(voucher.expires_at) : null;
      if (expiresAt && expiresAt.getTime() <= now.getTime()) {
        await tx.query(
          `UPDATE vouchers SET status = 'Expired', updated_at = NOW() WHERE id = $1`,
          [voucher.id],
        );
        await tx.query('DELETE FROM radcheck WHERE username = $1', [voucher.username]);
        return reject('Voucher validity window elapsed.');
      }

      const usedSeconds = Number(voucher.used_seconds || 0);
      const remainingSeconds = Number(voucher.duration_limit_seconds) - usedSeconds;
      if (remainingSeconds <= 0) {
        await tx.query(
          `UPDATE vouchers SET status = 'Expired', updated_at = NOW() WHERE id = $1`,
          [voucher.id],
        );
        return reject('Package time allowance exhausted.');
      }

      const dataLimitBytes = voucher.data_limit_bytes != null ? Number(voucher.data_limit_bytes) : null;
      const usedBytes = Number(voucher.used_bytes || 0);
      if (dataLimitBytes !== null && dataLimitBytes > 0 && usedBytes >= dataLimitBytes) {
        await tx.query(
          `UPDATE vouchers SET status = 'Expired', updated_at = NOW() WHERE id = $1`,
          [voucher.id],
        );
        return reject('Package data allowance exhausted.');
      }

      // Check Simultaneous-Use against live radacct rows
      const activeRes = await tx.query<{ cnt: string | number }>(
        `SELECT COUNT(*)::int AS cnt FROM radacct WHERE username = $1 AND acctstoptime IS NULL`,
        [req.username],
      );
      const activeCount = Number(activeRes.rows[0]?.cnt || 0);
      if (activeCount >= Math.max(1, Number(voucher.simultaneous_use || 1))) {
        return reject(`Simultaneous login limit (${voucher.simultaneous_use}) reached.`);
      }

      // Activate Unused voucher on first Access-Accept
      if (voucher.status === 'Unused') {
        const pkgRes = await tx.query<{ validity_seconds: number; radius_group_name: string }>(
          `SELECT validity_seconds, radius_group_name FROM packages WHERE id = $1 LIMIT 1`,
          [voucher.package_id],
        );
        const validitySec = Number(pkgRes.rows[0]?.validity_seconds || voucher.duration_limit_seconds);
        expiresAt = new Date(now.getTime() + validitySec * 1000);
        await tx.query(
          `UPDATE vouchers
           SET status = 'Active', activated_at = COALESCE(activated_at, $2), expires_at = COALESCE(expires_at, $3), updated_at = NOW()
           WHERE id = $1`,
          [voucher.id, now.toISOString(), expiresAt.toISOString()],
        );
      }

      const effectiveTimeout = expiresAt
        ? Math.max(1, Math.min(remainingSeconds, Math.floor((expiresAt.getTime() - now.getTime()) / 1000)))
        : remainingSeconds;

      const attrs: Record<string, string | number> = {
        'Mikrotik-Rate-Limit': `${voucher.upload_kbps}k/${voucher.download_kbps}k`,
        'Session-Timeout': effectiveTimeout,
        'Acct-Interim-Interval': 300,
      };
      if (dataLimitBytes !== null && dataLimitBytes > 0) {
        attrs['Mikrotik-Total-Limit'] = Math.max(0, dataLimitBytes - usedBytes);
      }

      await tx.query(
        `INSERT INTO radpostauth (username, pass, reply, calledstationid, callingstationid, class)
         VALUES ($1, '[REDACTED]', 'Access-Accept', $2, $3, $4)`,
        [req.username, req.calledStationId || null, req.callingStationId || null, voucher.package_id],
      );

      return {
        accepted: true,
        reply: 'Access-Accept',
        attributes: attrs,
      };
    };

    if (executorOverride) return run(executorOverride);
    return withPgTransaction(run);
  }

  /**
   * Processes RADIUS Accounting Start, Interim-Update, and Stop against PostgreSQL `radacct` & `vouchers`.
   */
  async processAccountingPacket(
    input: RadiusAccountingInput,
    executorOverride?: SqlExecutor,
  ): Promise<{ ok: boolean; shouldDisconnect: boolean; reason?: string }> {
    const run = async (tx: SqlExecutor) => {
      const uniqueId =
        input.acctUniqueId?.trim() || `${input.nasIpAddress}:${input.acctSessionId}:${input.username}`;
      const sessionSec = Math.max(0, Math.round(Number(input.acctSessionTime || 0)));
      const inBytes = Math.max(0, Math.round(Number(input.acctInputOctets || 0)));
      const outBytes = Math.max(0, Math.round(Number(input.acctOutputOctets || 0)));
      const totalBytes = inBytes + outBytes;

      if (input.acctStatusType === 'Start') {
        await tx.query(
          `INSERT INTO radacct (
             acctsessionid, acctuniqueid, username, nasipaddress, acctstarttime, acctupdatetime,
             acctsessiontime, acctinputoctets, acctoutputoctets, calledstationid, callingstationid, framedipaddress
           ) VALUES ($1,$2,$3,$4::inet,NOW(),NOW(),0,0,0,$5,$6,$7::inet)
           ON CONFLICT (acctuniqueid) DO UPDATE SET
             acctupdatetime = NOW()`,
          [
            input.acctSessionId,
            uniqueId,
            input.username,
            input.nasIpAddress,
            input.calledStationId || null,
            input.callingStationId || null,
            input.framedIpAddress || null,
          ],
        );
      } else if (input.acctStatusType === 'Interim-Update') {
        await tx.query(
          `UPDATE radacct
           SET acctupdatetime = NOW(),
               acctsessiontime = $2,
               acctinputoctets = $3,
               acctoutputoctets = $4,
               framedipaddress = COALESCE($5::inet, framedipaddress)
           WHERE acctuniqueid = $1`,
          [uniqueId, sessionSec, inBytes, outBytes, input.framedIpAddress || null],
        );
      } else if (input.acctStatusType === 'Stop') {
        await tx.query(
          `UPDATE radacct
           SET acctstoptime = NOW(),
               acctupdatetime = NOW(),
               acctsessiontime = $2,
               acctinputoctets = $3,
               acctoutputoctets = $4,
               acctterminatecause = $5
           WHERE acctuniqueid = $1`,
          [uniqueId, sessionSec, inBytes, outBytes, input.acctTerminateCause || 'User-Request'],
        );
      }

      // Recompute cumulative usage across all sessions for this voucher
      const usageRes = await tx.query<{ total_sec: string | number; total_bytes: string | number }>(
        `SELECT COALESCE(SUM(acctsessiontime), 0) AS total_sec,
                COALESCE(SUM(COALESCE(acctinputoctets, 0) + COALESCE(acctoutputoctets, 0)), 0) AS total_bytes
         FROM radacct
         WHERE username = $1`,
        [input.username],
      );
      const cumSec = Number(usageRes.rows[0]?.total_sec || sessionSec);
      const cumBytes = Number(usageRes.rows[0]?.total_bytes || totalBytes);

      const vRes = await tx.query<{
        id: string;
        status: string;
        expires_at: string | Date | null;
        duration_limit_seconds: number;
        data_limit_bytes: string | number | null;
      }>(
        `SELECT id, status, expires_at, duration_limit_seconds, data_limit_bytes
         FROM vouchers WHERE username = $1 LIMIT 1`,
        [input.username],
      );

      if (vRes.rows.length === 0) {
        return { ok: true, shouldDisconnect: false };
      }
      const v = vRes.rows[0];
      await tx.query(
        `UPDATE vouchers SET used_seconds = $2, used_bytes = $3, updated_at = NOW() WHERE id = $1`,
        [v.id, cumSec, cumBytes],
      );

      let disconnectReason: string | undefined;
      if (v.status === 'Revoked') {
        disconnectReason = 'Voucher revoked';
      } else if (v.expires_at && new Date(v.expires_at).getTime() <= Date.now()) {
        disconnectReason = 'Voucher expired';
      } else if (cumSec >= Number(v.duration_limit_seconds)) {
        disconnectReason = 'Duration limit reached';
      } else if (v.data_limit_bytes != null && Number(v.data_limit_bytes) > 0 && cumBytes >= Number(v.data_limit_bytes)) {
        disconnectReason = 'Data cap reached';
      }

      if (disconnectReason && v.status !== 'Revoked') {
        await tx.query(`UPDATE vouchers SET status = 'Expired', updated_at = NOW() WHERE id = $1`, [v.id]);
        await tx.query('DELETE FROM radcheck WHERE username = $1', [input.username]);
      }

      return {
        ok: true,
        shouldDisconnect: Boolean(disconnectReason && input.acctStatusType !== 'Stop'),
        reason: disconnectReason,
      };
    };

    if (executorOverride) return run(executorOverride);
    return withPgTransaction(run);
  }

  /**
   * Sends a RADIUS Disconnect-Request (UDP 3799) to terminate an active session on MikroTik.
   */
  async sendDisconnectRequest(params: {
    targetHost: string;
    coaPort?: number;
    radiusSecret: string;
    username: string;
    acctSessionId: string;
    framedIpAddress?: string | null;
    dryRun?: boolean;
  }): Promise<DisconnectSessionResult> {
    const port = params.coaPort || 3799;
    if (params.dryRun) {
      buildRadiusDisconnectPacket({
        identifier: 1,
        secret: params.radiusSecret,
        username: params.username,
        acctSessionId: params.acctSessionId,
        framedIpAddress: params.framedIpAddress,
      });
      return {
        ok: true,
        mode: 'dry-run',
        targetHost: params.targetHost,
        coaPort: port,
        acctSessionId: params.acctSessionId,
        username: params.username,
        code: 'Disconnect-ACK',
        message: 'Validated RFC 5176 Disconnect-Request packet (dry-run).',
      };
    }

    // Prefer native FreeRADIUS radclient on Ubuntu VPS when installed
    try {
      const payloadLines = [
        `User-Name = "${params.username.replace(/"/g, '')}"`,
        `Acct-Session-Id = "${params.acctSessionId.replace(/"/g, '')}"`,
      ];
      if (params.framedIpAddress) {
        payloadLines.push(`Framed-IP-Address = ${params.framedIpAddress}`);
      }
      const { stdout } = await runRadclient(
        ['-x', `${params.targetHost}:${port}`, 'disconnect', params.radiusSecret],
        `${payloadLines.join('\n')}\n`,
      );
      const ack = String(stdout || '').includes('Disconnect-ACK');
      return {
        ok: ack,
        mode: 'radclient',
        targetHost: params.targetHost,
        coaPort: port,
        acctSessionId: params.acctSessionId,
        username: params.username,
        code: ack ? 'Disconnect-ACK' : 'Disconnect-NAK',
        message: ack ? 'Session disconnected via radclient.' : 'MikroTik returned Disconnect-NAK.',
      };
    } catch {
      // Fallback: raw UDP RFC 5176 Disconnect-Request
      const packet = buildRadiusDisconnectPacket({
        identifier: Math.floor(Math.random() * 255),
        secret: params.radiusSecret,
        username: params.username,
        acctSessionId: params.acctSessionId,
        framedIpAddress: params.framedIpAddress,
      });
      return new Promise<DisconnectSessionResult>((resolve) => {
        const socket = dgram.createSocket('udp4');
        const timer = setTimeout(() => {
          socket.close();
          resolve({
            ok: false,
            mode: 'udp-rfc5176',
            targetHost: params.targetHost,
            coaPort: port,
            acctSessionId: params.acctSessionId,
            username: params.username,
            code: 'Timeout',
            message: `Timed out waiting for CoA response from ${params.targetHost}:${port}.`,
          });
        }, 3000);

        socket.once('message', (msg) => {
          clearTimeout(timer);
          socket.close();
          const code = msg[0];
          const ack = code === 41; // Disconnect-ACK
          resolve({
            ok: ack,
            mode: 'udp-rfc5176',
            targetHost: params.targetHost,
            coaPort: port,
            acctSessionId: params.acctSessionId,
            username: params.username,
            code: ack ? 'Disconnect-ACK' : 'Disconnect-NAK',
            message: ack ? 'MikroTik acknowledged Disconnect-Request.' : 'MikroTik rejected Disconnect-Request.',
          });
        });

        socket.send(packet, port, params.targetHost, (err) => {
          if (err) {
            clearTimeout(timer);
            socket.close();
            resolve({
              ok: false,
              mode: 'udp-rfc5176',
              targetHost: params.targetHost,
              coaPort: port,
              acctSessionId: params.acctSessionId,
              username: params.username,
              code: 'Timeout',
              message: err.message,
            });
          }
        });
      });
    }
  }

  async lookupRouterSecretForNas(nasIp: string): Promise<{ secret: string; coaPort: number } | null> {
    const pool = getPool();
    if (!pool) return null;
    const res = await pool.query<{ radius_secret_encrypted: string; radius_coa_port: number }>(
      `SELECT radius_secret_encrypted, radius_coa_port
       FROM routers
       WHERE host = $1 OR wg_ip = $1
       LIMIT 1`,
      [nasIp],
    );
    if (res.rows.length === 0) return null;
    return {
      secret: decryptSecret(res.rows[0].radius_secret_encrypted),
      coaPort: Number(res.rows[0].radius_coa_port || 3799),
    };
  }
}
