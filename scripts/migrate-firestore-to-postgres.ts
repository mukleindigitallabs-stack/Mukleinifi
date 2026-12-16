/**
 * Non-destructive Firestore-to-PostgreSQL migration utility.
 * Reads a JSON export of Firestore collections (or exported MukleinifiStore backup)
 * and idempotently upserts records into PostgreSQL without deleting source records.
 *
 * Usage:
 *   npx tsx scripts/migrate-firestore-to-postgres.ts --input ./firestore-export.json
 */
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { closePool, withPgTransaction, type SqlExecutor } from '../src/db/index.ts';
import { encryptSecret } from '../src/db/crypto.ts';
import { runMigrations } from '../src/db/migrate.ts';

export interface LegacyExportPayload {
  tenants?: Array<Record<string, unknown>>;
  users?: Array<Record<string, unknown>>;
  sites?: Array<Record<string, unknown>>;
  routers?: Array<Record<string, unknown>>;
  packages?: Array<Record<string, unknown>>;
  customers?: Array<Record<string, unknown>>;
  voucherBatches?: Array<Record<string, unknown>>;
  vouchers?: Array<Record<string, unknown>>;
  payments?: Array<Record<string, unknown>>;
  withdrawals?: Array<Record<string, unknown>>;
  payoutSettings?: Array<Record<string, unknown>>;
  auditLogs?: Array<Record<string, unknown>>;
}

export interface MigrationSummary {
  tenants: number;
  users: number;
  sites: number;
  routers: number;
  packages: number;
  customers: number;
  vouchers: number;
  payments: number;
  withdrawals: number;
  auditLogs: number;
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v);
}

function asInt(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

export async function importLegacyPayloadToPostgres(
  payload: LegacyExportPayload,
  executorOverride?: SqlExecutor,
): Promise<MigrationSummary> {
  const run = async (tx: SqlExecutor): Promise<MigrationSummary> => {
    const counts: MigrationSummary = {
      tenants: 0,
      users: 0,
      sites: 0,
      routers: 0,
      packages: 0,
      customers: 0,
      vouchers: 0,
      payments: 0,
      withdrawals: 0,
      auditLogs: 0,
    };

    for (const t of payload.tenants || []) {
      const id = asString(t.id);
      if (!id) continue;
      await tx.query(
        `INSERT INTO tenants (
          id, owner_uid, name, slug, owner_name, email, phone, city, country,
          currency, plan, subscription_status, monthly_fee_ugx, router_quota, settings_json
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          phone = EXCLUDED.phone,
          plan = EXCLUDED.plan,
          subscription_status = EXCLUDED.subscription_status,
          updated_at = NOW()`,
        [
          id,
          asString(t.ownerUid, 'legacy-owner'),
          asString(t.name, 'Unnamed Hotspot'),
          asString(t.slug, id.toLowerCase()),
          asString(t.ownerName, 'Operator'),
          asString(t.email, 'operator@example.com'),
          asString(t.phone, '+256700000000'),
          asString(t.city, 'Kampala'),
          asString(t.country, 'Uganda'),
          asString(t.currency, 'UGX'),
          asString(t.plan, 'Starter'),
          asString(t.subscriptionStatus, 'Active'),
          asInt(t.monthlyFeeUgx, 0),
          asInt(t.routerQuota, 3),
          JSON.stringify(t.settings || {}),
        ],
      );
      counts.tenants++;
    }

    for (const u of payload.users || []) {
      const id = asString(u.id || u.uid);
      const email = asString(u.email).trim().toLowerCase();
      if (!id || !email) continue;
      await tx.query(
        `INSERT INTO users (
          id, firebase_uid, email, display_name, role, active_tenant_id, email_verified, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (email) DO UPDATE SET
          display_name = EXCLUDED.display_name,
          role = EXCLUDED.role,
          active_tenant_id = COALESCE(EXCLUDED.active_tenant_id, users.active_tenant_id),
          updated_at = NOW()`,
        [
          id,
          asString(u.uid || u.firebaseUid) || null,
          email,
          asString(u.displayName || u.name, email),
          asString(u.role, 'Owner'),
          asString(u.activeTenantId || u.tenantId) || null,
          Boolean(u.emailVerified ?? true),
          asString(u.status, 'Active'),
        ],
      );
      counts.users++;
    }

    for (const s of payload.sites || []) {
      const id = asString(s.id);
      const tenantId = asString(s.tenantId);
      if (!id || !tenantId) continue;
      await tx.query(
        `INSERT INTO sites (id, tenant_id, name, location)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, location = EXCLUDED.location, updated_at = NOW()`,
        [id, tenantId, asString(s.name, 'Main Site'), asString(s.location, '')],
      );
      counts.sites++;
    }

    for (const r of payload.routers || []) {
      const id = asString(r.id);
      const tenantId = asString(r.tenantId);
      const host = asString(r.host);
      if (!id || !tenantId || !host) continue;
      const rawRadiusSecret = asString(r.radiusSecret, `mk_${id}`);
      const encryptedRadius = encryptSecret(rawRadiusSecret);
      await tx.query(
        `INSERT INTO routers (
          id, tenant_id, site_id, name, host, api_port, radius_secret_encrypted, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          host = EXCLUDED.host,
          updated_at = NOW()`,
        [
          id,
          tenantId,
          asString(r.siteId) || null,
          asString(r.name, host),
          host,
          asInt(r.apiPort, 8729),
          encryptedRadius,
          asString(r.status, 'Pending'),
        ],
      );
      await tx.query(
        `INSERT INTO nas (nasname, shortname, type, ports, secret, description)
         VALUES ($1,$2,'mikrotik',3799,$3,$4)
         ON CONFLICT (nasname) DO UPDATE SET secret = EXCLUDED.secret, shortname = EXCLUDED.shortname`,
        [host, asString(r.name, id).slice(0, 32), rawRadiusSecret, `Tenant ${tenantId}`],
      );
      counts.routers++;
    }

    for (const p of payload.packages || []) {
      const id = asString(p.id);
      const tenantId = asString(p.tenantId);
      if (!id || !tenantId) continue;
      const validityHours = Math.max(1, asInt(p.validityHours, 24));
      const validitySeconds = asInt(p.validitySeconds, validityHours * 3600);
      const downloadKbps = asInt(p.downloadKbps, asInt(p.downloadMbps, 2) * 1024);
      const uploadKbps = asInt(p.uploadKbps, asInt(p.uploadMbps, 1) * 1024);
      const dataLimitMb = asInt(p.dataLimitMb, 0);
      const dataLimitBytes = dataLimitMb > 0 ? dataLimitMb * 1024 * 1024 : null;
      const groupName = `pkg_${id}`;
      await tx.query(
        `INSERT INTO packages (
          id, tenant_id, name, category, price_ugx, validity_seconds, duration_limit_seconds,
          data_limit_bytes, download_kbps, upload_kbps, simultaneous_use, radius_group_name, active
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          price_ugx = EXCLUDED.price_ugx,
          download_kbps = EXCLUDED.download_kbps,
          upload_kbps = EXCLUDED.upload_kbps,
          updated_at = NOW()`,
        [
          id,
          tenantId,
          asString(p.name, 'Hotspot Package'),
          asString(p.category, 'time'),
          asInt(p.priceUgx, 1000),
          validitySeconds,
          validitySeconds,
          dataLimitBytes,
          downloadKbps,
          uploadKbps,
          Math.max(1, asInt(p.simultaneousUse || p.sharedUsers, 1)),
          groupName,
          p.active !== false,
        ],
      );
      await tx.query(`DELETE FROM radgroupreply WHERE groupname = $1`, [groupName]);
      await tx.query(
        `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES
          ($1, 'Mikrotik-Rate-Limit', '=', $2),
          ($1, 'Session-Timeout', '=', $3),
          ($1, 'Acct-Interim-Interval', '=', '300')`,
        [groupName, `${uploadKbps}k/${downloadKbps}k`, String(validitySeconds)],
      );
      if (dataLimitBytes) {
        await tx.query(
          `INSERT INTO radgroupreply (groupname, attribute, op, value) VALUES ($1, 'Mikrotik-Total-Limit', '=', $2)`,
          [groupName, String(dataLimitBytes)],
        );
      }
      counts.packages++;
    }

    for (const c of payload.customers || []) {
      const id = asString(c.id);
      const tenantId = asString(c.tenantId);
      if (!id || !tenantId) continue;
      await tx.query(
        `INSERT INTO customers (id, tenant_id, name, phone, email, mac_address, username_code, status, loyalty_points)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone, status = EXCLUDED.status, updated_at = NOW()`,
        [
          id,
          tenantId,
          asString(c.name, 'Hotspot User'),
          asString(c.phone, ''),
          asString(c.email) || null,
          asString(c.macAddress) || null,
          asString(c.usernameCode) || null,
          asString(c.status, 'Active'),
          asInt(c.loyaltyPoints, 0),
        ],
      );
      counts.customers++;
    }

    for (const v of payload.vouchers || []) {
      const id = asString(v.id);
      const tenantId = asString(v.tenantId);
      const packageId = asString(v.packageId);
      const username = asString(v.username || v.code);
      if (!id || !tenantId || !packageId || !username) continue;
      const password = asString(v.password, username);
      const durationSec = Math.max(60, asInt(v.durationLimitSeconds, 86400));
      await tx.query(
        `INSERT INTO vouchers (
          id, tenant_id, package_id, customer_id, site_id, router_id, username, password,
          purchase_price_ugx, status, duration_limit_seconds, simultaneous_use
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (id) DO NOTHING`,
        [
          id,
          tenantId,
          packageId,
          asString(v.customerId) || null,
          asString(v.siteId) || null,
          asString(v.routerId) || null,
          username,
          password,
          asInt(v.purchasePriceUgx, 0),
          asString(v.status, 'Unused'),
          durationSec,
          Math.max(1, asInt(v.simultaneousUse, 1)),
        ],
      );
      const status = asString(v.status, 'Unused');
      if (status === 'Unused' || status === 'Active') {
        await tx.query(`DELETE FROM radcheck WHERE username = $1`, [username]);
        await tx.query(
          `INSERT INTO radcheck (username, attribute, op, value) VALUES
            ($1, 'Cleartext-Password', ':=', $2),
            ($1, 'Simultaneous-Use', ':=', $3)`,
          [username, password, String(Math.max(1, asInt(v.simultaneousUse, 1)))],
        );
        await tx.query(`DELETE FROM radusergroup WHERE username = $1`, [username]);
        await tx.query(
          `INSERT INTO radusergroup (username, groupname, priority) VALUES ($1, $2, 1)`,
          [username, `pkg_${packageId}`],
        );
      }
      counts.vouchers++;
    }

    for (const pay of payload.payments || []) {
      const id = asString(pay.id);
      const tenantId = asString(pay.tenantId);
      const packageId = asString(pay.packageId);
      const reference = asString(pay.reference);
      if (!id || !tenantId || !packageId || !reference) continue;
      await tx.query(
        `INSERT INTO payments (
          id, tenant_id, package_id, voucher_id, customer_id, router_id,
          reference, provider, provider_tx_id, method, phone, customer_name, amount_ugx, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,'marzpay',$8,$9,$10,$11,$12,$13)
        ON CONFLICT (id) DO NOTHING`,
        [
          id,
          tenantId,
          packageId,
          asString(pay.voucherId) || null,
          asString(pay.customerId) || null,
          asString(pay.routerId) || null,
          reference,
          asString(pay.providerTxId || pay.externalId) || null,
          asString(pay.method, 'MarzPay'),
          asString(pay.phone, ''),
          asString(pay.customerName) || null,
          asInt(pay.amountUgx, 0),
          asString(pay.status, 'Pending'),
        ],
      );
      counts.payments++;
    }

    for (const w of payload.withdrawals || []) {
      const id = asString(w.id);
      const tenantId = asString(w.tenantId);
      const reference = asString(w.reference);
      if (!id || !tenantId || !reference) continue;
      await tx.query(
        `INSERT INTO withdrawals (
          id, tenant_id, reference, provider, channel, destination, amount_ugx, fee_ugx, status
        ) VALUES ($1,$2,$3,'marzpay',$4,$5,$6,$7,$8)
        ON CONFLICT (id) DO NOTHING`,
        [
          id,
          tenantId,
          reference,
          asString(w.channel, 'MarzPay'),
          asString(w.destination, ''),
          asInt(w.amountUgx, 0),
          asInt(w.feeUgx, 0),
          asString(w.status, 'Pending'),
        ],
      );
      counts.withdrawals++;
    }

    for (const a of payload.auditLogs || []) {
      const id = asString(a.id);
      if (!id) continue;
      await tx.query(
        `INSERT INTO audit_logs (id, tenant_id, actor_email, action, resource_type, resource_id, metadata)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [
          id,
          asString(a.tenantId) || null,
          asString(a.actorEmail || a.actor) || null,
          asString(a.action, 'legacy.import'),
          asString(a.resourceType || a.category, 'system'),
          asString(a.resourceId) || null,
          JSON.stringify(a),
        ],
      );
      counts.auditLogs++;
    }

    return counts;
  };

  if (executorOverride) {
    return run(executorOverride);
  }
  return withPgTransaction(run);
}

const isCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.basename(process.argv[1]).startsWith('migrate-firestore-to-postgres');

if (isCli) {
  const inputIdx = process.argv.indexOf('--input');
  const inputPath = inputIdx >= 0 ? process.argv[inputIdx + 1] : '';
  if (!inputPath) {
    console.error('Usage: npx tsx scripts/migrate-firestore-to-postgres.ts --input <export.json>');
    process.exit(1);
  }
  runMigrations()
    .then(async () => {
      const raw = await fs.readFile(path.resolve(process.cwd(), inputPath), 'utf8');
      const parsed = JSON.parse(raw) as LegacyExportPayload;
      const summary = await importLegacyPayloadToPostgres(parsed);
      console.log('Migration completed (source Firestore data preserved):', summary);
      await closePool();
    })
    .catch(async (err) => {
      console.error('Migration failed:', err);
      await closePool();
      process.exit(1);
    });
}
