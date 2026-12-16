import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import { createPostgresTestHarness } from './helpers/pg-test-harness.ts';
import { PgPaymentLedgerService } from '../src/backend/payments/pg-payment-ledger.service.ts';
import { PaymentsService } from '../src/backend/payments/payments.service.ts';
import { JobQueueService } from '../src/backend/worker/job-queue.service.ts';
import { RadiusService } from '../src/backend/radius/radius.service.ts';
import { importLegacyPayloadToPostgres } from '../scripts/migrate-firestore-to-postgres.ts';
import type { SqlExecutor } from '../src/db/index.ts';

describe('MarzPay Webhooks, Transactional Voucher Issuance, Background Workers & Migration', () => {
  let executor: SqlExecutor;
  let cleanup: () => void;

  beforeEach(async () => {
    const harness = await createPostgresTestHarness();
    executor = harness.executor;
    cleanup = harness.cleanup;

    await executor.query(
      `INSERT INTO tenants (id, owner_uid, name, slug, owner_name, email, phone)
       VALUES ('ten_1', 'usr_1', 'Muklein Hotspot', 'muklein-hotspot', 'David', 'owner@mukleinifi.ug', '+256772000000')`,
    );
    await executor.query(
      `INSERT INTO packages (
         id, tenant_id, name, category, price_ugx, validity_seconds, duration_limit_seconds,
         download_kbps, upload_kbps, simultaneous_use, radius_group_name
       ) VALUES ('pkg_1', 'ten_1', 'Weekly Pass', 'weekly', 5000, 604800, 604800, 5120, 2048, 1, 'pkg_pkg_1')`,
    );
  });

  afterEach(() => {
    delete process.env.MARZPAY_WEBHOOK_SECRET;
    cleanup();
  });

  it('verifies MarzPay webhook signatures, provisions one voucher atomically, and ignores duplicate webhooks', async () => {
    const ledger = new PgPaymentLedgerService();
    const pending = await ledger.savePendingPayment(
      {
        tenantId: 'ten_1',
        packageId: 'pkg_1',
        reference: 'MARZPAY-REF-001',
        providerTxId: 'uuid-marz-001',
        method: 'MarzPay',
        phone: '+256772123456',
        amountUgx: 5000,
        idempotencyKey: 'idem-001',
      },
      executor,
    );
    expect(pending.status).toBe('Pending');

    // First confirmation creates exactly 1 voucher + radcheck entry
    const first = await ledger.confirmPaymentAndProvisionVoucher(
      { referenceOrExternalId: 'MARZPAY-REF-001', providerTxId: 'uuid-marz-001', signatureValid: true },
      executor,
    );
    expect(first.alreadyConfirmed).toBe(false);
    expect(first.voucher?.username).toMatch(/^MK-/);

    // Duplicate webhook confirmation returns the same voucher without creating another
    const second = await ledger.confirmPaymentAndProvisionVoucher(
      { referenceOrExternalId: 'uuid-marz-001', providerTxId: 'uuid-marz-001', signatureValid: true },
      executor,
    );
    expect(second.alreadyConfirmed).toBe(true);
    expect(second.voucher?.id).toBe(first.voucher?.id);

    const voucherCount = await executor.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM vouchers');
    expect(Number(voucherCount.rows[0].cnt)).toBe(1);

    // Test invalid webhook signature rejection on PaymentsService
    process.env.MARZPAY_WEBHOOK_SECRET = 'test-webhook-secret';
    const payments = new PaymentsService(ledger);
    const body = { status: 'completed', data: { reference: 'MARZPAY-REF-001' } };
    const rawBody = Buffer.from(JSON.stringify(body));
    await expect(
      payments.handleWebhook('marzpay', rawBody, { 'x-marzpay-signature': 'bad-signature' }, body),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const validSig = crypto.createHmac('sha256', 'test-webhook-secret').update(rawBody).digest('hex');
    const okWebhook = await payments.handleWebhook('marzpay', rawBody, { 'x-marzpay-signature': validSig }, body);
    expect(okWebhook.received).toBe(true);
  });

  it('claims and executes PostgreSQL SKIP LOCKED background jobs for voucher expiry & retries', async () => {
    const radius = new RadiusService();
    const queue = new JobQueueService(radius);

    // Insert an already-past-expiry active voucher
    await executor.query(
      `INSERT INTO vouchers (
         id, tenant_id, package_id, username, password, purchase_price_ugx, status,
         activated_at, expires_at, duration_limit_seconds
       ) VALUES (
         'vch_exp', 'ten_1', 'pkg_1', 'MK-EXPIRED1', 'pass', 5000, 'Active',
         NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 hour', 86400
       )`,
    );
    await executor.query(
      `INSERT INTO radcheck (username, attribute, op, value) VALUES ('MK-EXPIRED1', 'Cleartext-Password', ':=', 'pass')`,
    );

    const job = await queue.enqueue(
      'voucher-expiry',
      'sweep-expired',
      {},
      { tenantId: 'ten_1', idempotencyKey: 'job-sweep-1', executor },
    );
    expect(job.status).toBe('pending');

    const result = await queue.processBatch(10, executor);
    expect(result.processed).toBe(1);
    expect(result.succeeded).toBe(1);

    const vRes = await executor.query<{ status: string }>(`SELECT status FROM vouchers WHERE id = 'vch_exp'`);
    expect(vRes.rows[0].status).toBe('Expired');
    const rcRes = await executor.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM radcheck WHERE username = 'MK-EXPIRED1'`);
    expect(Number(rcRes.rows[0].cnt)).toBe(0);
  });

  it('imports legacy Firestore backup records non-destructively into PostgreSQL', async () => {
    const summary = await importLegacyPayloadToPostgres(
      {
        tenants: [{ id: 'ten_legacy', ownerUid: 'u1', name: 'Legacy Cafe', slug: 'legacy-cafe', ownerName: 'Sam', email: 'sam@cafe.ug', phone: '+256770000111' }],
        packages: [{ id: 'pkg_leg', tenantId: 'ten_legacy', name: '1 Hour', priceUgx: 500, validityHours: 1, downloadMbps: 3, uploadMbps: 1 }],
        vouchers: [{ id: 'v_leg', tenantId: 'ten_legacy', packageId: 'pkg_leg', code: 'LEG-1001', status: 'Unused' }],
        routers: [{ id: 'r_leg', tenantId: 'ten_legacy', name: 'Cafe-Router', host: '10.24.0.88', radiusSecret: 'LegacyRadius99' }],
      },
      executor,
    );
    expect(summary.tenants).toBe(1);
    expect(summary.packages).toBe(1);
    expect(summary.vouchers).toBe(1);
    expect(summary.routers).toBe(1);

    const nasRes = await executor.query<{ nasname: string }>(`SELECT nasname FROM nas WHERE nasname = '10.24.0.88'`);
    expect(nasRes.rows.length).toBe(1);
  });
});
