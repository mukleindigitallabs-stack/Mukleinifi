import { Injectable, NotFoundException } from '@nestjs/common';
import crypto from 'node:crypto';
import { getPool, withPgTransaction, type SqlExecutor } from '../../db/index.ts';
import { generateOpaqueToken } from '../../db/crypto.ts';
import { RadiusService } from '../radius/radius.service.ts';

export interface ConfirmedVoucherResult {
  paymentId: string;
  reference: string;
  status: 'Confirmed';
  alreadyConfirmed: boolean;
  voucher: {
    id: string;
    username: string;
    password: string;
    packageId: string;
    status: string;
    durationLimitSeconds: number;
    dataLimitBytes: number | null;
  } | null;
}

function generateVoucherCode(prefix = 'MK', length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let body = '';
  for (let i = 0; i < length; i++) {
    body += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}-${body}`;
}

function generateVoucherPassword(length = 8): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

@Injectable()
export class PgPaymentLedgerService {
  private readonly radius = new RadiusService();

  async savePendingPayment(
    input: {
      tenantId: string;
      packageId: string;
      reference: string;
      providerTxId?: string | null;
      method: 'MarzPay' | 'Manual Cash';
      phone: string;
      customerName?: string;
      amountUgx: number;
      idempotencyKey?: string;
      providerPayload?: Record<string, unknown>;
    },
    executorOverride?: SqlExecutor,
  ) {
    const run = async (tx: SqlExecutor) => {
      if (input.idempotencyKey) {
        const existing = await tx.query<{
          id: string;
          reference: string;
          provider_tx_id: string | null;
          status: string;
          amount_ugx: number;
          voucher_id: string | null;
        }>(
          `SELECT id, reference, provider_tx_id, status, amount_ugx, voucher_id
           FROM payments WHERE idempotency_key = $1 LIMIT 1`,
          [input.idempotencyKey],
        );
        if (existing.rows.length > 0) {
          return existing.rows[0];
        }
      }

      const paymentId = `pay_${generateOpaqueToken(8)}`;
      await tx.query(
        `INSERT INTO payments (
           id, tenant_id, package_id, reference, provider, provider_tx_id, method,
           phone, customer_name, amount_ugx, status, idempotency_key, provider_payload
         ) VALUES ($1,$2,$3,$4,'marzpay',$5,$6,$7,$8,$9,'Pending',$10,$11::jsonb)`,
        [
          paymentId,
          input.tenantId,
          input.packageId,
          input.reference,
          input.providerTxId || null,
          input.method,
          input.phone,
          input.customerName || null,
          input.amountUgx,
          input.idempotencyKey || null,
          JSON.stringify(input.providerPayload || {}),
        ],
      );

      await tx.query(
        `INSERT INTO payment_audit_logs (id, tenant_id, payment_id, event_type, provider, reference, details)
         VALUES ($1,$2,$3,'payment.initiated','marzpay',$4,$5::jsonb)`,
        [
          `paud_${generateOpaqueToken(8)}`,
          input.tenantId,
          paymentId,
          input.reference,
          JSON.stringify({ amountUgx: input.amountUgx, method: input.method, phone: input.phone }),
        ],
      );

      return {
        id: paymentId,
        reference: input.reference,
        provider_tx_id: input.providerTxId || null,
        status: 'Pending',
        amount_ugx: input.amountUgx,
        voucher_id: null,
      };
    };

    if (executorOverride) return run(executorOverride);
    return withPgTransaction(run);
  }

  /**
   * Atomically marks a payment Confirmed and provisions its hotspot voucher + FreeRADIUS credentials.
   * Safe against duplicate webhooks or concurrent polling via SELECT ... FOR UPDATE.
   */
  async confirmPaymentAndProvisionVoucher(
    params: {
      referenceOrExternalId: string;
      providerTxId?: string | null;
      feeUgx?: number;
      signatureValid?: boolean | null;
      providerPayload?: Record<string, unknown>;
    },
    executorOverride?: SqlExecutor,
  ): Promise<ConfirmedVoucherResult> {
    const run = async (tx: SqlExecutor): Promise<ConfirmedVoucherResult> => {
      const pRes = await tx.query<{
        id: string;
        tenant_id: string;
        package_id: string;
        voucher_id: string | null;
        reference: string;
        status: string;
        amount_ugx: number;
      }>(
        `SELECT id, tenant_id, package_id, voucher_id, reference, status, amount_ugx
         FROM payments
         WHERE reference = $1 OR provider_tx_id = $1
         LIMIT 1
         FOR UPDATE`,
        [params.referenceOrExternalId],
      );

      if (pRes.rows.length === 0) {
        throw new NotFoundException(`Payment "${params.referenceOrExternalId}" not found.`);
      }

      const payment = pRes.rows[0];
      if (payment.status === 'Confirmed') {
        let existingVoucher: ConfirmedVoucherResult['voucher'] = null;
        if (payment.voucher_id) {
          const vRes = await tx.query<{
            id: string;
            username: string;
            password: string;
            package_id: string;
            status: string;
            duration_limit_seconds: number;
            data_limit_bytes: string | number | null;
          }>(
            `SELECT id, username, password, package_id, status, duration_limit_seconds, data_limit_bytes
             FROM vouchers WHERE id = $1 LIMIT 1`,
            [payment.voucher_id],
          );
          if (vRes.rows[0]) {
            const r = vRes.rows[0];
            existingVoucher = {
              id: r.id,
              username: r.username,
              password: r.password,
              packageId: r.package_id,
              status: r.status,
              durationLimitSeconds: Number(r.duration_limit_seconds),
              dataLimitBytes: r.data_limit_bytes != null ? Number(r.data_limit_bytes) : null,
            };
          }
        }
        await tx.query(
          `INSERT INTO payment_audit_logs (
             id, tenant_id, payment_id, event_type, provider, reference, signature_valid, details
           ) VALUES ($1,$2,$3,'payment.duplicate_ignored','marzpay',$4,$5,$6::jsonb)`,
          [
            `paud_${generateOpaqueToken(8)}`,
            payment.tenant_id,
            payment.id,
            payment.reference,
            params.signatureValid ?? null,
            JSON.stringify({ providerTxId: params.providerTxId || null }),
          ],
        );
        return {
          paymentId: payment.id,
          reference: payment.reference,
          status: 'Confirmed',
          alreadyConfirmed: true,
          voucher: existingVoucher,
        };
      }

      const pkgRes = await tx.query<{
        id: string;
        price_ugx: number;
        duration_limit_seconds: number;
        data_limit_bytes: string | number | null;
        download_kbps: number;
        upload_kbps: number;
        simultaneous_use: number;
        radius_group_name: string;
      }>(
        `SELECT id, price_ugx, duration_limit_seconds, data_limit_bytes, download_kbps, upload_kbps,
                simultaneous_use, radius_group_name
         FROM packages WHERE id = $1 LIMIT 1`,
        [payment.package_id],
      );
      const pkg = pkgRes.rows[0];
      if (!pkg) {
        throw new NotFoundException(`Package "${payment.package_id}" not found for payment confirmation.`);
      }

      const voucherId = `vch_${generateOpaqueToken(8)}`;
      const username = generateVoucherCode('MK', 8);
      const password = generateVoucherPassword(8);
      const durationSec = Number(pkg.duration_limit_seconds);
      const dataLimit = pkg.data_limit_bytes != null ? Number(pkg.data_limit_bytes) : null;

      await tx.query(
        `INSERT INTO vouchers (
           id, tenant_id, package_id, username, password, purchase_price_ugx, status,
           duration_limit_seconds, data_limit_bytes, download_kbps, upload_kbps,
           simultaneous_use, payment_id
         ) VALUES ($1,$2,$3,$4,$5,$6,'Unused',$7,$8,$9,$10,$11,$12)`,
        [
          voucherId,
          payment.tenant_id,
          pkg.id,
          username,
          password,
          payment.amount_ugx,
          durationSec,
          dataLimit,
          Number(pkg.download_kbps),
          Number(pkg.upload_kbps),
          Number(pkg.simultaneous_use || 1),
          payment.id,
        ],
      );

      await this.radius.syncVoucherToRadius(tx, {
        username,
        password,
        status: 'Unused',
        expiresAt: null,
        durationLimitSeconds: durationSec,
        usedSeconds: 0,
        dataLimitBytes: dataLimit,
        usedBytes: 0,
        downloadKbps: Number(pkg.download_kbps),
        uploadKbps: Number(pkg.upload_kbps),
        simultaneousUse: Number(pkg.simultaneous_use || 1),
        radiusGroupName: pkg.radius_group_name,
      });

      await tx.query(
        `UPDATE payments
         SET status = 'Confirmed',
             voucher_id = $2,
             provider_tx_id = COALESCE($3, provider_tx_id),
             fee_ugx = COALESCE($4, fee_ugx),
             provider_payload = $5::jsonb,
             verified_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [
          payment.id,
          voucherId,
          params.providerTxId || null,
          params.feeUgx ?? null,
          JSON.stringify(params.providerPayload || {}),
        ],
      );

      await tx.query(
        `INSERT INTO payment_audit_logs (
           id, tenant_id, payment_id, event_type, provider, reference, signature_valid, details
         ) VALUES ($1,$2,$3,'payment.confirmed_voucher_issued','marzpay',$4,$5,$6::jsonb)`,
        [
          `paud_${generateOpaqueToken(8)}`,
          payment.tenant_id,
          payment.id,
          payment.reference,
          params.signatureValid ?? null,
          JSON.stringify({ voucherId, username }),
        ],
      );

      return {
        paymentId: payment.id,
        reference: payment.reference,
        status: 'Confirmed',
        alreadyConfirmed: false,
        voucher: {
          id: voucherId,
          username,
          password,
          packageId: pkg.id,
          status: 'Unused',
          durationLimitSeconds: durationSec,
          dataLimitBytes: dataLimit,
        },
      };
    };

    if (executorOverride) return run(executorOverride);
    return withPgTransaction(run);
  }

  async failPayment(
    referenceOrExternalId: string,
    reason: string,
    signatureValid?: boolean | null,
    executorOverride?: SqlExecutor,
  ): Promise<void> {
    const run = async (tx: SqlExecutor) => {
      const res = await tx.query<{ id: string; tenant_id: string; reference: string; status: string }>(
        `SELECT id, tenant_id, reference, status
         FROM payments WHERE reference = $1 OR provider_tx_id = $1 LIMIT 1 FOR UPDATE`,
        [referenceOrExternalId],
      );
      const row = res.rows[0];
      if (!row || row.status === 'Confirmed') return;
      await tx.query(`UPDATE payments SET status = 'Failed', updated_at = NOW() WHERE id = $1`, [row.id]);
      await tx.query(
        `INSERT INTO payment_audit_logs (
           id, tenant_id, payment_id, event_type, provider, reference, signature_valid, details
         ) VALUES ($1,$2,$3,'payment.failed','marzpay',$4,$5,$6::jsonb)`,
        [
          `paud_${generateOpaqueToken(8)}`,
          row.tenant_id,
          row.id,
          row.reference,
          signatureValid ?? null,
          JSON.stringify({ reason }),
        ],
      );
    };

    if (executorOverride) return run(executorOverride);
    await withPgTransaction(run);
  }

  async findPaymentByRefOrExternalId(ref: string) {
    const pool = getPool();
    if (!pool) return null;
    const res = await pool.query<{
      id: string;
      tenant_id: string;
      package_id: string;
      voucher_id: string | null;
      reference: string;
      provider_tx_id: string | null;
      status: string;
      amount_ugx: number;
    }>(
      `SELECT id, tenant_id, package_id, voucher_id, reference, provider_tx_id, status, amount_ugx
       FROM payments WHERE reference = $1 OR provider_tx_id = $1 LIMIT 1`,
      [ref],
    );
    return res.rows[0] || null;
  }
}
