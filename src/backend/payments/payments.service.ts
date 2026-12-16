import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import { getPool, isPostgresConfigured } from '../../db/index.ts';
import { generateOpaqueToken } from '../../db/crypto.ts';
import { PgPaymentLedgerService } from './pg-payment-ledger.service.ts';

export type PaymentGatewayProvider = 'marzpay';

export interface InitiatePaymentDto {
  method?: string;
  phone: string;
  amountUgx: number;
  packageId: string;
  tenantId?: string;
  customerName?: string;
  idempotencyKey?: string;
}

export interface InitiateWithdrawalDto {
  tenantId: string;
  channel: 'MarzPay' | 'Bank Transfer';
  destination: string;
  amountUgx: number;
  beneficiaryName?: string;
  bankCode?: string;
  idempotencyKey?: string;
}

interface CollectionTrackingRecord {
  reference: string;
  providerReference: string;
  externalId: string | null;
  provider: PaymentGatewayProvider | null;
  configured: boolean;
  method: 'MarzPay';
  phone: string;
  amountUgx: number;
  packageId: string;
  tenantId: string;
  status: 'Pending' | 'Confirmed' | 'Failed';
  message: string;
  paymentLink?: string;
  createdAt: string;
  updatedAt: string;
}

interface WithdrawalTrackingRecord {
  reference: string;
  providerReference: string;
  externalId: string | null;
  provider: PaymentGatewayProvider | null;
  configured: boolean;
  ownerUid: string;
  tenantId: string;
  channel: 'MarzPay' | 'Bank Transfer';
  destination: string;
  amountUgx: number;
  feeUgx: number;
  status: 'Pending' | 'Completed' | 'Failed';
  message: string;
  createdAt: string;
  updatedAt: string;
}

function timingSafeEqualsText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

@Injectable()
export class PaymentsService {
  private readonly collections = new Map<string, CollectionTrackingRecord>();
  private readonly collectionIdempotency = new Map<string, string>();
  private readonly withdrawals = new Map<string, WithdrawalTrackingRecord>();
  private readonly withdrawalIdempotency = new Map<string, string>();

  constructor(@Optional() @Inject(PgPaymentLedgerService) private readonly pgLedger?: PgPaymentLedgerService) {}

  private marzPayBaseUrl(): string {
    return (process.env.MARZPAY_BASE_URL || 'https://wallet.wearemarz.com/api/v1').replace(/\/+$/, '');
  }

  private marzPayBasicAuthHeader(): string {
    const key = process.env.MARZPAY_API_KEY?.trim() || '';
    const secret = process.env.MARZPAY_API_SECRET?.trim() || '';
    return `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
  }

  private marzPayCallbackUrl(): string | undefined {
    if (process.env.MARZPAY_CALLBACK_URL?.trim()) {
      return process.env.MARZPAY_CALLBACK_URL.trim();
    }
    if (process.env.APP_URL?.trim()) {
      return `${process.env.APP_URL.trim().replace(/\/+$/, '')}/v1/payments/webhook/marzpay`;
    }
    return undefined;
  }

  private isMarzPayConfigured(): boolean {
    return Boolean(process.env.MARZPAY_API_KEY?.trim() && process.env.MARZPAY_API_SECRET?.trim());
  }

  getGatewayCapabilities() {
    const marzpay = this.isMarzPayConfigured();

    return {
      ok: true,
      primaryProvider: marzpay ? 'marzpay' : null,
      collections: {
        marzpayConfigured: marzpay,
        anyConfigured: marzpay,
      },
      disbursements: {
        marzpayConfigured: marzpay,
        anyConfigured: marzpay,
      },
    };
  }

  normalizeUgandaMsisdn(rawPhone: string): { msisdn: string; local: string; e164: string } {
    const cleaned = rawPhone.replace(/[\s\-().]/g, '');
    let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
    if (digits.startsWith('0') && digits.length === 10) {
      digits = `256${digits.slice(1)}`;
    } else if (digits.length === 9 && digits.startsWith('7')) {
      digits = `256${digits}`;
    }

    if (!/^2567[0-9]{8}$/.test(digits)) {
      throw new BadRequestException(
        'Enter a valid Uganda mobile-money phone number (e.g. +256 772 000 000 or 0772 000 000).',
      );
    }

    return {
      msisdn: digits,
      local: `0${digits.slice(3)}`,
      e164: `+${digits}`,
    };
  }

  private mapMarzPayStatusToCollection(rawStatus: unknown): 'Pending' | 'Confirmed' | 'Failed' {
    const st = String(rawStatus || '').toLowerCase();
    if (st === 'completed' || st === 'successful' || st === 'success') return 'Confirmed';
    if (st === 'failed' || st === 'cancelled' || st === 'rejected' || st === 'expired') return 'Failed';
    return 'Pending';
  }

  private mapMarzPayStatusToWithdrawal(rawStatus: unknown): 'Pending' | 'Completed' | 'Failed' {
    const st = String(rawStatus || '').toLowerCase();
    if (st === 'completed' || st === 'successful' || st === 'success') return 'Completed';
    if (st === 'failed' || st === 'cancelled' || st === 'rejected' || st === 'reversed') return 'Failed';
    return 'Pending';
  }

  private extractMarzPayTx(json: Record<string, unknown>): {
    uuid: string | null;
    reference: string | null;
    status: string;
    charge: number;
    message: string | null;
  } {
    const data = (json.data && typeof json.data === 'object' ? json.data : json) as Record<string, unknown>;
    const collectionObj =
      data.collection && typeof data.collection === 'object' ? (data.collection as Record<string, unknown>) : null;
    const disbursementObj =
      data.disbursement && typeof data.disbursement === 'object' ? (data.disbursement as Record<string, unknown>) : null;
    const nestedParent = collectionObj || disbursementObj || data;
    const tx = (
      nestedParent.transaction && typeof nestedParent.transaction === 'object'
        ? nestedParent.transaction
        : data.transaction && typeof data.transaction === 'object'
        ? data.transaction
        : nestedParent
    ) as Record<string, unknown>;

    const uuid =
      typeof tx.uuid === 'string'
        ? tx.uuid
        : typeof nestedParent.uuid === 'string'
        ? nestedParent.uuid
        : typeof data.uuid === 'string'
        ? data.uuid
        : typeof json.uuid === 'string'
        ? json.uuid
        : null;
    const reference =
      typeof tx.reference === 'string'
        ? tx.reference
        : typeof nestedParent.reference === 'string'
        ? nestedParent.reference
        : typeof data.reference === 'string'
        ? data.reference
        : null;
    const status = String(tx.status ?? nestedParent.status ?? data.status ?? json.status ?? 'pending');
    const charge = Number(tx.charge ?? nestedParent.charge ?? data.charge ?? 0) || 0;
    const message =
      typeof json.message === 'string'
        ? json.message
        : typeof data.message === 'string'
        ? data.message
        : typeof tx.status_reason === 'string'
        ? tx.status_reason
        : typeof tx.message === 'string'
        ? tx.message
        : null;

    return { uuid, reference, status, charge, message };
  }

  private sanitizeExternalLookupId(externalId?: string): string | null {
    const clean = (externalId || '').trim();
    if (!clean || !/^[a-zA-Z0-9_-]{8,128}$/.test(clean)) return null;
    return clean;
  }

  async initiateMobileMoney(body: InitiatePaymentDto) {
    const phone = this.normalizeUgandaMsisdn(body.phone);
    if (body.method !== 'MarzPay' && body.method !== 'Mobile Money') {
      throw new BadRequestException('Choose MarzPay for mobile-money payments.');
    }
    const method: 'MarzPay' = 'MarzPay';

    const amountUgx = Math.round(Number(body.amountUgx));
    if (!Number.isFinite(amountUgx) || amountUgx < 100 || amountUgx > 50_000_000) {
      throw new BadRequestException('Amount must be between UGX 100 and UGX 50,000,000.');
    }

    const idempotencyKey = body.idempotencyKey?.trim();
    if (idempotencyKey) {
      const existingRef = this.collectionIdempotency.get(idempotencyKey);
      const existing = existingRef ? this.collections.get(existingRef) : undefined;
      if (existing) {
        return {
          ok: true,
          configured: existing.configured,
          provider: existing.provider,
          method: existing.method,
          reference: existing.reference,
          externalId: existing.externalId,
          status: existing.status,
          amountUgx: existing.amountUgx,
          paymentLink: existing.paymentLink,
          message: existing.message,
        };
      }
    }

    const reference = `MARZPAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const providerReference = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    if (!this.isMarzPayConfigured()) {
      const record: CollectionTrackingRecord = {
        reference,
        providerReference,
        externalId: null,
        provider: null,
        configured: false,
        method,
        phone: phone.e164,
        amountUgx,
        packageId: body.packageId.trim(),
        tenantId: body.tenantId?.trim() || 'default',
        status: 'Pending',
        message:
          'MarzPay API credentials (MARZPAY_API_KEY / MARZPAY_API_SECRET) are not configured on the server yet. Payment saved as Pending for operator verification.',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.collections.set(reference, record);
      if (idempotencyKey) this.collectionIdempotency.set(idempotencyKey, reference);
      if (isPostgresConfigured() && this.pgLedger) {
        await this.pgLedger.savePendingPayment({
          tenantId: record.tenantId,
          packageId: record.packageId,
          reference,
          providerTxId: providerReference,
          method,
          phone: phone.e164,
          customerName: body.customerName,
          amountUgx,
          idempotencyKey,
        }).catch(() => undefined);
      }

      return {
        ok: true,
        configured: false,
        provider: null,
        method,
        reference,
        externalId: null,
        status: 'Pending',
        amountUgx,
        message: record.message,
      };
    }

    const callbackUrl = this.marzPayCallbackUrl();
    const resp = await fetch(`${this.marzPayBaseUrl()}/collect-money`, {
      method: 'POST',
      headers: {
        Authorization: this.marzPayBasicAuthHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        amount: amountUgx,
        phone_number: phone.e164,
        country: 'UG',
        reference: providerReference,
        method: 'mobile_money',
        description: `Mukleinifi Wi-Fi voucher (${reference})`.slice(0, 255),
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        metadata: [
          { key: 'mukleinifi_ref', value: reference },
          { key: 'tenant_id', value: body.tenantId?.trim() || 'default' },
          { key: 'package_id', value: body.packageId.trim() },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = this.extractMarzPayTx(json);
    if (!resp.ok || json.status === 'error' || json.success === false) {
      throw new BadGatewayException(
        parsed.message || `MarzPay rejected mobile-money collection (${resp.status}).`,
      );
    }

    const externalId = parsed.uuid || providerReference;
    const status = this.mapMarzPayStatusToCollection(parsed.status);
    let message: string;
    if (status === 'Confirmed') {
      message = parsed.message || 'MarzPay payment confirmed.';
    } else if (status === 'Failed') {
      throw new BadGatewayException(parsed.message || 'MarzPay mobile-money prompt failed.');
    } else {
      message =
        parsed.message ||
        `Check ${phone.e164} and enter your Mobile Money PIN to approve UGX ${amountUgx.toLocaleString()} via MarzPay.`;
    }

    const record: CollectionTrackingRecord = {
      reference,
      providerReference,
      externalId,
      provider: 'marzpay',
      configured: true,
      method,
      phone: phone.e164,
      amountUgx,
      packageId: body.packageId.trim(),
      tenantId: body.tenantId?.trim() || 'default',
      status,
      message,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.collections.set(reference, record);
    if (idempotencyKey) this.collectionIdempotency.set(idempotencyKey, reference);
    if (isPostgresConfigured() && this.pgLedger) {
      await this.pgLedger.savePendingPayment({
        tenantId: record.tenantId,
        packageId: record.packageId,
        reference,
        providerTxId: externalId,
        method,
        phone: phone.e164,
        customerName: body.customerName,
        amountUgx,
        idempotencyKey,
        providerPayload: json,
      }).catch(() => undefined);
    }

    return {
      ok: true,
      configured: true,
      provider: 'marzpay' as const,
      method,
      reference,
      externalId,
      status,
      amountUgx,
      message,
    };
  }

  async getCollectionStatus(reference: string, fallbackExternalId?: string) {
    const cleanRef = reference.trim();
    const record = this.collections.get(cleanRef);
    if (!record) {
      const lookupId = this.sanitizeExternalLookupId(fallbackExternalId);
      if (lookupId && this.isMarzPayConfigured()) {
        const resp = await fetch(`${this.marzPayBaseUrl()}/transactions/${encodeURIComponent(lookupId)}`, {
          headers: {
            Authorization: this.marzPayBasicAuthHeader(),
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(12000),
        });
        if (resp.ok) {
          const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
          const parsed = this.extractMarzPayTx(json);
          const mapped = this.mapMarzPayStatusToCollection(parsed.status);
          return {
            ok: true,
            configured: true,
            provider: 'marzpay' as const,
            reference: cleanRef,
            externalId: parsed.uuid || lookupId,
            status: mapped,
            amountUgx: 0,
            message:
              mapped === 'Confirmed'
                ? `MarzPay payment confirmed (${parsed.uuid || lookupId}).`
                : mapped === 'Failed'
                ? parsed.message || 'Customer cancelled or MarzPay payment failed.'
                : parsed.message || 'Awaiting customer Mobile Money PIN approval.',
          };
        }
      }
      throw new NotFoundException(`Payment reference ${cleanRef} was not found.`);
    }

    if (record.status === 'Confirmed' || record.status === 'Failed' || !record.configured || !record.provider) {
      return {
        ok: true,
        configured: record.configured,
        provider: record.provider,
        reference: record.reference,
        externalId: record.externalId,
        status: record.status,
        amountUgx: record.amountUgx,
        message: record.message,
      };
    }

    const lookupId = record.externalId || record.providerReference;
    const resp = await fetch(`${this.marzPayBaseUrl()}/transactions/${encodeURIComponent(lookupId)}`, {
      headers: {
        Authorization: this.marzPayBasicAuthHeader(),
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      const parsed = this.extractMarzPayTx(json);
      record.status = this.mapMarzPayStatusToCollection(parsed.status);
      if (parsed.uuid) record.externalId = parsed.uuid;
      if (record.status === 'Confirmed') {
        record.message = `MarzPay payment confirmed (${record.externalId || lookupId}).`;
      } else if (record.status === 'Failed') {
        record.message = parsed.message || 'Customer cancelled or MarzPay payment failed.';
      }
      record.updatedAt = new Date().toISOString();
    }

    return {
      ok: true,
      configured: record.configured,
      provider: record.provider,
      reference: record.reference,
      externalId: record.externalId,
      status: record.status,
      amountUgx: record.amountUgx,
      message: record.message,
    };
  }

  async handleWebhook(
    provider: string,
    rawBody: Buffer | undefined,
    headers: Record<string, string | string[] | undefined>,
    payload: Record<string, unknown>,
  ) {
    if (provider !== 'marzpay') {
      throw new BadRequestException('Only MarzPay webhooks are supported.');
    }

    const secret = process.env.MARZPAY_WEBHOOK_SECRET?.trim();
    const incomingSig = String(headers['x-marzpay-signature'] || '').trim();
    if (secret) {
      const computedHex = crypto
        .createHmac('sha256', secret)
        .update(rawBody || Buffer.from(JSON.stringify(payload)))
        .digest('hex');
      const computedB64 = crypto
        .createHmac('sha256', secret)
        .update(rawBody || Buffer.from(JSON.stringify(payload)))
        .digest('base64');
      const sigMatches =
        Boolean(incomingSig) &&
        (timingSafeEqualsText(computedHex, incomingSig) || timingSafeEqualsText(computedB64, incomingSig));
      if (!sigMatches) {
        throw new UnauthorizedException('Invalid MarzPay webhook signature.');
      }
    } else if (!this.isMarzPayConfigured()) {
      throw new UnauthorizedException('MarzPay credentials or webhook secret are not configured.');
    }

    const parsed = this.extractMarzPayTx(payload);
    const lookupKey = parsed.reference || parsed.uuid;
    const collectionMatch = Array.from(this.collections.values()).find(
      (c) =>
        (parsed.uuid && c.externalId === parsed.uuid) ||
        (parsed.reference && (c.providerReference === parsed.reference || c.reference === parsed.reference)),
    );
    if (collectionMatch) {
      if (secret) {
        collectionMatch.status = this.mapMarzPayStatusToCollection(parsed.status);
        if (parsed.message) collectionMatch.message = parsed.message;
        collectionMatch.updatedAt = new Date().toISOString();
      } else {
        await this.getCollectionStatus(collectionMatch.reference);
      }
    }

    if (isPostgresConfigured() && this.pgLedger && lookupKey) {
      const targetStatus = secret
        ? this.mapMarzPayStatusToCollection(parsed.status)
        : (await this.getCollectionStatus(lookupKey, parsed.uuid || undefined).catch(() => ({ status: 'Pending' }))).status;
      if (targetStatus === 'Confirmed') {
        await this.pgLedger
          .confirmPaymentAndProvisionVoucher({
            referenceOrExternalId: lookupKey,
            providerTxId: parsed.uuid,
            feeUgx: parsed.charge,
            signatureValid: Boolean(secret),
            providerPayload: payload,
          })
          .catch(() => undefined);
      } else if (targetStatus === 'Failed') {
        await this.pgLedger
          .failPayment(lookupKey, parsed.message || 'MarzPay payment failed', Boolean(secret))
          .catch(() => undefined);
      }
    }

    const withdrawalMatch = Array.from(this.withdrawals.values()).find(
      (w) =>
        (parsed.uuid && w.externalId === parsed.uuid) ||
        (parsed.reference && (w.providerReference === parsed.reference || w.reference === parsed.reference)),
    );
    if (withdrawalMatch) {
      if (secret) {
        withdrawalMatch.status = this.mapMarzPayStatusToWithdrawal(parsed.status);
        if (parsed.charge > 0) withdrawalMatch.feeUgx = parsed.charge;
        if (parsed.message) withdrawalMatch.message = parsed.message;
        withdrawalMatch.updatedAt = new Date().toISOString();
      } else {
        await this.getWithdrawalStatus(withdrawalMatch.ownerUid, withdrawalMatch.reference);
      }
    }

    if (isPostgresConfigured() && lookupKey) {
      const pool = getPool();
      if (pool) {
        const wStatus = this.mapMarzPayStatusToWithdrawal(parsed.status);
        if (wStatus === 'Completed' || wStatus === 'Failed') {
          await pool
            .query(
              `UPDATE withdrawals
               SET status = $2,
                   fee_ugx = CASE WHEN $3 > 0 THEN $3 ELSE fee_ugx END,
                   completed_at = CASE WHEN $2 = 'Completed' THEN NOW() ELSE completed_at END,
                   updated_at = NOW()
               WHERE reference = $1 OR provider_tx_id = $1`,
              [lookupKey, wStatus, parsed.charge || 0],
            )
            .catch(() => undefined);
        }
      }
    }

    return { received: true };
  }

  async initiateWithdrawal(callerUid: string, body: InitiateWithdrawalDto) {
    if (!body?.tenantId?.trim()) {
      throw new BadRequestException('Workspace tenantId is required.');
    }
    if (body.channel !== 'MarzPay' && body.channel !== 'Bank Transfer') {
      throw new BadRequestException('Choose MarzPay or Bank Transfer.');
    }

    const amountUgx = Math.round(Number(body.amountUgx));
    if (!Number.isFinite(amountUgx) || amountUgx < 1000 || amountUgx > 50_000_000) {
      throw new BadRequestException('Withdrawal amount must be between UGX 1,000 and UGX 50,000,000.');
    }

    let normalizedDestination = body.destination?.trim() || '';
    if (!normalizedDestination) {
      throw new BadRequestException('Approved withdrawal destination is required.');
    }
    if (body.channel === 'MarzPay') {
      normalizedDestination = this.normalizeUgandaMsisdn(normalizedDestination).e164;
    }

    const idempotencyKey = body.idempotencyKey?.trim();
    if (idempotencyKey) {
      const existingRef = this.withdrawalIdempotency.get(`${callerUid}:${idempotencyKey}`);
      const existing = existingRef ? this.withdrawals.get(existingRef) : undefined;
      if (existing) {
        return {
          ok: true,
          configured: existing.configured,
          provider: existing.provider,
          reference: existing.reference,
          externalId: existing.externalId,
          status: existing.status,
          feeUgx: existing.feeUgx,
          destination: existing.destination,
          message: existing.message,
        };
      }
    }

    const reference = `WDR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const providerReference = crypto.randomUUID();
    const canAutoDisburse = body.channel === 'MarzPay' && this.isMarzPayConfigured();
    const nowIso = new Date().toISOString();

    if (!canAutoDisburse) {
      const record: WithdrawalTrackingRecord = {
        reference,
        providerReference,
        externalId: null,
        provider: null,
        configured: false,
        ownerUid: callerUid,
        tenantId: body.tenantId.trim(),
        channel: body.channel,
        destination: normalizedDestination,
        amountUgx,
        feeUgx: 0,
        status: 'Pending',
        message:
          body.channel === 'Bank Transfer'
            ? 'Bank payout logged as Pending for manual settlement.'
            : 'MarzPay API credentials (MARZPAY_API_KEY / MARZPAY_API_SECRET) are not configured on the server yet. Withdrawal logged as Pending for manual settlement.',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.withdrawals.set(reference, record);
      if (idempotencyKey) this.withdrawalIdempotency.set(`${callerUid}:${idempotencyKey}`, reference);

      return {
        ok: true,
        configured: false,
        provider: null,
        reference,
        externalId: null,
        status: 'Pending',
        feeUgx: 0,
        destination: normalizedDestination,
        message: record.message,
      };
    }

    const callbackUrl = this.marzPayCallbackUrl();
    const resp = await fetch(`${this.marzPayBaseUrl()}/send-money`, {
      method: 'POST',
      headers: {
        Authorization: this.marzPayBasicAuthHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        amount: amountUgx,
        phone_number: normalizedDestination,
        country: 'UG',
        reference: providerReference,
        description: `Mukleinifi payout ${reference}`.slice(0, 255),
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        metadata: [
          { key: 'mukleinifi_ref', value: reference },
          { key: 'tenant_id', value: body.tenantId.trim() },
          { key: 'owner_uid', value: callerUid },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = this.extractMarzPayTx(json);
    if (!resp.ok || json.status === 'error' || json.success === false) {
      throw new BadGatewayException(
        parsed.message || `MarzPay rejected disbursement (${resp.status}).`,
      );
    }

    const externalId = parsed.uuid || providerReference;
    const feeUgx = parsed.charge;
    const status = this.mapMarzPayStatusToWithdrawal(parsed.status);
    let message: string;
    if (status === 'Completed') {
      message = parsed.message || `MarzPay payout ${reference} completed to ${normalizedDestination}.`;
    } else if (status === 'Failed') {
      throw new BadGatewayException(parsed.message || 'MarzPay disbursement failed.');
    } else {
      message = parsed.message || `MarzPay payout ${reference} sent to ${normalizedDestination} for settlement.`;
    }

    const record: WithdrawalTrackingRecord = {
      reference,
      providerReference,
      externalId,
      provider: 'marzpay',
      configured: true,
      ownerUid: callerUid,
      tenantId: body.tenantId.trim(),
      channel: body.channel,
      destination: normalizedDestination,
      amountUgx,
      feeUgx,
      status,
      message,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.withdrawals.set(reference, record);
    if (idempotencyKey) this.withdrawalIdempotency.set(`${callerUid}:${idempotencyKey}`, reference);
    if (isPostgresConfigured()) {
      const pool = getPool();
      if (pool) {
        await pool
          .query(
            `INSERT INTO withdrawals (
               id, tenant_id, requested_by_user_id, reference, provider, provider_tx_id,
               channel, destination, beneficiary_name, amount_ugx, fee_ugx, status, idempotency_key
             ) VALUES ($1,$2,$3,$4,'marzpay',$5,$6,$7,$8,$9,$10,$11,$12)
             ON CONFLICT (reference) DO NOTHING`,
            [
              `wdr_${generateOpaqueToken(8)}`,
              record.tenantId,
              callerUid,
              reference,
              externalId,
              record.channel,
              normalizedDestination,
              body.beneficiaryName || null,
              amountUgx,
              feeUgx,
              status,
              idempotencyKey || null,
            ],
          )
          .catch(() => undefined);
      }
    }

    return {
      ok: true,
      configured: true,
      provider: 'marzpay' as const,
      reference,
      externalId,
      status,
      feeUgx,
      destination: normalizedDestination,
      message,
    };
  }

  async getWithdrawalStatus(callerUid: string, reference: string, fallbackExternalId?: string) {
    const cleanRef = reference.trim();
    const record = this.withdrawals.get(cleanRef);
    if (!record) {
      const lookupId = this.sanitizeExternalLookupId(fallbackExternalId);
      if (lookupId && this.isMarzPayConfigured()) {
        const resp = await fetch(`${this.marzPayBaseUrl()}/transactions/${encodeURIComponent(lookupId)}`, {
          headers: {
            Authorization: this.marzPayBasicAuthHeader(),
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(12000),
        });
        if (resp.ok) {
          const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
          const parsed = this.extractMarzPayTx(json);
          const mapped = this.mapMarzPayStatusToWithdrawal(parsed.status);
          return {
            ok: true,
            configured: true,
            provider: 'marzpay' as const,
            reference: cleanRef,
            externalId: parsed.uuid || lookupId,
            status: mapped,
            feeUgx: parsed.charge,
            message:
              mapped === 'Completed'
                ? `MarzPay payout settled (${parsed.uuid || lookupId}).`
                : mapped === 'Failed'
                ? parsed.message || 'MarzPay payout failed.'
                : parsed.message || `MarzPay payout ${cleanRef} is being settled.`,
          };
        }
      }
      throw new NotFoundException(`Withdrawal reference ${cleanRef} was not found.`);
    }
    if (record.ownerUid !== callerUid) {
      throw new ForbiddenException('You do not have access to this withdrawal record.');
    }

    if (record.status === 'Completed' || record.status === 'Failed' || !record.configured || !record.provider) {
      return {
        ok: true,
        configured: record.configured,
        provider: record.provider,
        reference: record.reference,
        externalId: record.externalId,
        status: record.status,
        feeUgx: record.feeUgx,
        message: record.message,
      };
    }

    const lookupId = record.externalId || record.providerReference;
    const resp = await fetch(`${this.marzPayBaseUrl()}/transactions/${encodeURIComponent(lookupId)}`, {
      headers: {
        Authorization: this.marzPayBasicAuthHeader(),
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
      const parsed = this.extractMarzPayTx(json);
      record.status = this.mapMarzPayStatusToWithdrawal(parsed.status);
      if (parsed.charge > 0) record.feeUgx = parsed.charge;
      if (record.status === 'Completed') {
        record.message = `MarzPay payout settled (${record.externalId || lookupId}).`;
      } else if (record.status === 'Failed') {
        record.message = parsed.message || 'MarzPay payout failed.';
      }
      record.updatedAt = new Date().toISOString();
    }

    return {
      ok: true,
      configured: record.configured,
      provider: record.provider,
      reference: record.reference,
      externalId: record.externalId,
      status: record.status,
      feeUgx: record.feeUgx,
      message: record.message,
    };
  }
}
