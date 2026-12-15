import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import crypto from 'node:crypto';

export type PaymentGatewayProvider = 'marzpay' | 'mtn_momo' | 'airtel_money' | 'flutterwave';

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
  channel: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer';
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
  method: 'MTN Mobile Money' | 'Airtel Money';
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
  channel: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer';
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

  private mtnBaseUrl(): string {
    return (process.env.MOMO_BASE_URL || 'https://sandbox.momodeveloper.mtn.com').replace(/\/+$/, '');
  }

  private mtnTargetEnv(): string {
    return (process.env.MOMO_TARGET_ENV || 'sandbox').trim();
  }

  private airtelBaseUrl(): string {
    return process.env.AIRTEL_ENV === 'production'
      ? 'https://openapi.airtel.africa'
      : 'https://openapiuat.airtel.africa';
  }

  private isMarzPayConfigured(): boolean {
    return Boolean(process.env.MARZPAY_API_KEY?.trim() && process.env.MARZPAY_API_SECRET?.trim());
  }

  private isFlutterwaveConfigured(): boolean {
    return Boolean(process.env.FLW_SECRET_KEY?.trim());
  }

  private isMtnCollectionConfigured(): boolean {
    return Boolean(
      process.env.MOMO_COLLECTION_SUBSCRIPTION_KEY?.trim() &&
        process.env.MOMO_COLLECTION_API_USER?.trim() &&
        process.env.MOMO_COLLECTION_API_KEY?.trim(),
    );
  }

  private isMtnDisbursementConfigured(): boolean {
    return Boolean(
      process.env.MOMO_DISBURSEMENT_SUBSCRIPTION_KEY?.trim() &&
        process.env.MOMO_DISBURSEMENT_API_USER?.trim() &&
        process.env.MOMO_DISBURSEMENT_API_KEY?.trim(),
    );
  }

  private isAirtelConfigured(): boolean {
    return Boolean(process.env.AIRTEL_CLIENT_ID?.trim() && process.env.AIRTEL_CLIENT_SECRET?.trim());
  }

  getGatewayCapabilities() {
    const marzpay = this.isMarzPayConfigured();
    const flw = this.isFlutterwaveConfigured();
    const mtnCol = this.isMtnCollectionConfigured();
    const mtnDisb = this.isMtnDisbursementConfigured();
    const airtel = this.isAirtelConfigured();

    return {
      ok: true,
      primaryProvider: marzpay ? 'marzpay' : flw ? 'flutterwave' : mtnCol || airtel ? 'direct_telco' : null,
      collections: {
        marzpayConfigured: marzpay,
        mtnConfigured: marzpay || mtnCol || flw,
        airtelConfigured: marzpay || airtel || flw,
        flutterwaveConfigured: flw,
        anyConfigured: marzpay || mtnCol || airtel || flw,
      },
      disbursements: {
        marzpayConfigured: marzpay,
        mtnConfigured: marzpay || mtnDisb || flw,
        airtelConfigured: marzpay || airtel || flw,
        bankConfigured: flw,
        flutterwaveConfigured: flw,
        anyConfigured: marzpay || mtnDisb || airtel || flw,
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

  private detectUgandaNetwork(msisdn: string): 'MTN Mobile Money' | 'Airtel Money' | null {
    // 25670X, 25674X, 25675X -> Airtel Uganda; 25676X, 25677X, 25678X, 25679X -> MTN Uganda
    const prefix = msisdn.slice(3, 5);
    if (prefix === '70' || prefix === '74' || prefix === '75') {
      return 'Airtel Money';
    }
    if (prefix === '76' || prefix === '77' || prefix === '78' || prefix === '79') {
      return 'MTN Mobile Money';
    }
    return null;
  }

  private selectCollectionProvider(method: 'MTN Mobile Money' | 'Airtel Money'): PaymentGatewayProvider | null {
    if (this.isMarzPayConfigured()) {
      return 'marzpay';
    }
    if (method === 'MTN Mobile Money' && this.isMtnCollectionConfigured()) {
      return 'mtn_momo';
    }
    if (method === 'Airtel Money' && this.isAirtelConfigured()) {
      return 'airtel_money';
    }
    if (this.isFlutterwaveConfigured()) {
      return 'flutterwave';
    }
    return null;
  }

  private selectDisbursementProvider(
    channel: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer',
  ): PaymentGatewayProvider | null {
    if (channel !== 'Bank Transfer' && this.isMarzPayConfigured()) {
      return 'marzpay';
    }
    if (channel === 'MTN Mobile Money' && this.isMtnDisbursementConfigured()) {
      return 'mtn_momo';
    }
    if (channel === 'Airtel Money' && this.isAirtelConfigured()) {
      return 'airtel_money';
    }
    if (this.isFlutterwaveConfigured()) {
      return 'flutterwave';
    }
    return null;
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

  private async getMtnAccessToken(product: 'collection' | 'disbursement'): Promise<string> {
    const subKey =
      product === 'collection'
        ? process.env.MOMO_COLLECTION_SUBSCRIPTION_KEY!.trim()
        : process.env.MOMO_DISBURSEMENT_SUBSCRIPTION_KEY!.trim();
    const apiUser =
      product === 'collection'
        ? process.env.MOMO_COLLECTION_API_USER!.trim()
        : process.env.MOMO_DISBURSEMENT_API_USER!.trim();
    const apiKey =
      product === 'collection'
        ? process.env.MOMO_COLLECTION_API_KEY!.trim()
        : process.env.MOMO_DISBURSEMENT_API_KEY!.trim();

    const basic = Buffer.from(`${apiUser}:${apiKey}`).toString('base64');
    const resp = await fetch(`${this.mtnBaseUrl()}/${product}/token/`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Ocp-Apim-Subscription-Key': subKey,
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!resp.ok) {
      throw new BadGatewayException(`MTN MoMo authentication failed (${resp.status}). Check MTN API credentials.`);
    }
    const json = (await resp.json()) as { access_token?: string };
    if (!json.access_token) {
      throw new BadGatewayException('MTN MoMo authentication did not return an access token.');
    }
    return json.access_token;
  }

  private async getAirtelAccessToken(): Promise<string> {
    const resp = await fetch(`${this.airtelBaseUrl()}/auth/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: '*/*' },
      body: JSON.stringify({
        client_id: process.env.AIRTEL_CLIENT_ID!.trim(),
        client_secret: process.env.AIRTEL_CLIENT_SECRET!.trim(),
        grant_type: 'client_credentials',
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) {
      throw new BadGatewayException(`Airtel Money authentication failed (${resp.status}). Check Airtel API credentials.`);
    }
    const json = (await resp.json()) as { access_token?: string };
    if (!json.access_token) {
      throw new BadGatewayException('Airtel Money authentication did not return an access token.');
    }
    return json.access_token;
  }

  async initiateMobileMoney(body: InitiatePaymentDto) {
    const phone = this.normalizeUgandaMsisdn(body.phone);
    const detected = this.detectUgandaNetwork(phone.msisdn);
    const requestedMethod =
      body.method === 'Airtel Money'
        ? 'Airtel Money'
        : body.method === 'MTN Mobile Money'
        ? 'MTN Mobile Money'
        : body.method === 'Mobile Money'
        ? detected || 'MTN Mobile Money'
        : null;
    if (!requestedMethod) {
      throw new BadRequestException('Choose MTN Mobile Money, Airtel Money, or Mobile Money.');
    }

    const amountUgx = Math.round(Number(body.amountUgx));
    if (!Number.isFinite(amountUgx) || amountUgx < 100 || amountUgx > 50_000_000) {
      throw new BadRequestException('Amount must be between UGX 100 and UGX 50,000,000.');
    }

    // MarzPay processes both MTN MoMo and Airtel Money via one API; align the network label with the MSISDN prefix
    const provider = this.selectCollectionProvider(requestedMethod);
    const method: 'MTN Mobile Money' | 'Airtel Money' =
      provider === 'marzpay' || provider === null ? detected || requestedMethod : requestedMethod;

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

    const prefix = method === 'Airtel Money' ? 'AIRTEL-UG' : 'MOMO-UG';
    const reference = `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const providerReference = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    if (!provider) {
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

    let externalId: string | null = null;
    let status: 'Pending' | 'Confirmed' | 'Failed' = 'Pending';
    let paymentLink: string | undefined;
    let message = `Approve the ${method} prompt sent to ${phone.e164} by entering your PIN.`;

    if (provider === 'marzpay') {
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
      externalId = parsed.uuid || providerReference;
      status = this.mapMarzPayStatusToCollection(parsed.status);
      if (status === 'Confirmed') {
        message = parsed.message || 'MarzPay payment confirmed.';
      } else if (status === 'Failed') {
        throw new BadGatewayException(parsed.message || 'MarzPay mobile-money prompt failed.');
      } else {
        message = parsed.message || `Check ${phone.e164} and enter your ${method} PIN to approve UGX ${amountUgx.toLocaleString()}.`;
      }
    } else if (provider === 'mtn_momo') {
      const uuid = providerReference;
      const token = await this.getMtnAccessToken('collection');
      const targetEnv = this.mtnTargetEnv();
      const currency = targetEnv === 'sandbox' ? 'EUR' : 'UGX';
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        'X-Reference-Id': uuid,
        'X-Target-Environment': targetEnv,
        'Ocp-Apim-Subscription-Key': process.env.MOMO_COLLECTION_SUBSCRIPTION_KEY!.trim(),
        'Content-Type': 'application/json',
      };
      if (process.env.MOMO_CALLBACK_URL?.trim()) {
        headers['X-Callback-Url'] = process.env.MOMO_CALLBACK_URL.trim();
      }

      const resp = await fetch(`${this.mtnBaseUrl()}/collection/v1_0/requesttopay`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amount: String(amountUgx),
          currency,
          externalId: reference,
          payer: { partyIdType: 'MSISDN', partyId: phone.msisdn },
          payerMessage: `Wi-Fi voucher (${reference})`,
          payeeNote: `Mukleinifi hotspot package ${body.packageId}`,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new BadGatewayException(
          `MTN MoMo rejected the payment prompt (${resp.status}). ${errText.slice(0, 140)}`.trim(),
        );
      }
      externalId = uuid;
    } else if (provider === 'airtel_money') {
      const token = await this.getAirtelAccessToken();
      const resp = await fetch(`${this.airtelBaseUrl()}/merchant/v1/payments/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: '*/*',
          'X-Country': 'UG',
          'X-Currency': 'UGX',
        },
        body: JSON.stringify({
          reference,
          subscriber: {
            country: 'UG',
            currency: 'UGX',
            msisdn: phone.msisdn.slice(3),
          },
          transaction: {
            amount: amountUgx,
            country: 'UG',
            currency: 'UGX',
            id: reference,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        data?: { transaction?: { id?: string; status?: string } };
        status?: { message?: string; success?: boolean };
      };
      if (!resp.ok || json.status?.success === false) {
        throw new BadGatewayException(json.status?.message || `Airtel Money rejected the prompt (${resp.status}).`);
      }
      externalId = json.data?.transaction?.id || reference;
      if (json.data?.transaction?.status === 'TS') {
        status = 'Confirmed';
        message = 'Airtel Money payment confirmed.';
      }
    } else if (provider === 'flutterwave') {
      const network = method === 'Airtel Money' ? 'AIRTEL' : 'MTN';
      const resp = await fetch('https://api.flutterwave.com/v3/charges?type=mobile_money_uganda', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.FLW_SECRET_KEY!.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tx_ref: reference,
          amount: amountUgx,
          currency: 'UGX',
          network,
          email: 'hotspot-guest@mukleinifi.ug',
          phone_number: phone.msisdn,
          fullname: body.customerName?.trim() || 'Hotspot Customer',
          redirect_url: process.env.APP_URL?.trim() || undefined,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: { id?: number | string; status?: string };
        meta?: { authorization?: { redirect?: string; instruction?: string } };
      };

      if (!resp.ok || json.status !== 'success') {
        throw new BadGatewayException(json.message || `Mobile-money gateway declined charge (${resp.status}).`);
      }
      externalId = json.data?.id ? String(json.data.id) : reference;
      paymentLink = json.meta?.authorization?.redirect;
      if (json.meta?.authorization?.instruction) {
        message = json.meta.authorization.instruction;
      }
      if (json.data?.status === 'successful') {
        status = 'Confirmed';
        message = 'Mobile-money payment confirmed.';
      }
    }

    const record: CollectionTrackingRecord = {
      reference,
      providerReference,
      externalId,
      provider,
      configured: true,
      method,
      phone: phone.e164,
      amountUgx,
      packageId: body.packageId.trim(),
      tenantId: body.tenantId?.trim() || 'default',
      status,
      message,
      paymentLink,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.collections.set(reference, record);
    if (idempotencyKey) this.collectionIdempotency.set(idempotencyKey, reference);

    return {
      ok: true,
      configured: true,
      provider,
      method,
      reference,
      externalId,
      status,
      amountUgx,
      paymentLink,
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
                ? `MarzPay mobile-money payment confirmed (${parsed.uuid || lookupId}).`
                : mapped === 'Failed'
                ? parsed.message || 'Customer cancelled or MarzPay payment failed.'
                : parsed.message || 'Awaiting customer Mobile Money PIN approval.',
          };
        }
      }
      if (this.isFlutterwaveConfigured()) {
        return this.verifyFlutterwaveCollectionByRef(cleanRef);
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

    if (record.provider === 'marzpay') {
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
          record.message = `MarzPay mobile-money payment confirmed (${record.externalId || lookupId}).`;
        } else if (record.status === 'Failed') {
          record.message = parsed.message || 'Customer cancelled or MarzPay payment failed.';
        }
        record.updatedAt = new Date().toISOString();
      }
    } else if (record.provider === 'mtn_momo' && record.externalId) {
      const token = await this.getMtnAccessToken('collection');
      const resp = await fetch(
        `${this.mtnBaseUrl()}/collection/v1_0/requesttopay/${encodeURIComponent(record.externalId)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Target-Environment': this.mtnTargetEnv(),
            'Ocp-Apim-Subscription-Key': process.env.MOMO_COLLECTION_SUBSCRIPTION_KEY!.trim(),
          },
          signal: AbortSignal.timeout(12000),
        },
      );
      if (resp.ok) {
        const json = (await resp.json()) as { status?: string; reason?: string; financialTransactionId?: string };
        const mtnStatus = (json.status || '').toUpperCase();
        if (mtnStatus === 'SUCCESSFUL') {
          record.status = 'Confirmed';
          record.message = `MTN MoMo payment confirmed (${json.financialTransactionId || record.externalId}).`;
        } else if (mtnStatus === 'FAILED' || mtnStatus === 'REJECTED' || mtnStatus === 'TIMEOUT') {
          record.status = 'Failed';
          record.message = json.reason ? `MTN MoMo payment failed: ${json.reason}` : 'MTN MoMo payment failed or timed out.';
        }
        record.updatedAt = new Date().toISOString();
      }
    } else if (record.provider === 'airtel_money') {
      const token = await this.getAirtelAccessToken();
      const txId = record.externalId || record.reference;
      const resp = await fetch(`${this.airtelBaseUrl()}/standard/v1/payments/${encodeURIComponent(txId)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: '*/*',
          'X-Country': 'UG',
          'X-Currency': 'UGX',
        },
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: { transaction?: { status?: string; message?: string; airtel_money_id?: string } };
        };
        const st = json.data?.transaction?.status;
        if (st === 'TS') {
          record.status = 'Confirmed';
          record.message = `Airtel Money payment confirmed (${json.data?.transaction?.airtel_money_id || txId}).`;
        } else if (st === 'TF') {
          record.status = 'Failed';
          record.message = json.data?.transaction?.message || 'Airtel Money payment failed.';
        }
        record.updatedAt = new Date().toISOString();
      }
    } else if (record.provider === 'flutterwave') {
      const verified = await this.verifyFlutterwaveCollectionByRef(record.reference, record.amountUgx);
      record.status = verified.status;
      record.message = verified.message;
      record.externalId = verified.externalId || record.externalId;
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

  private async verifyFlutterwaveCollectionByRef(reference: string, expectedAmountUgx?: number) {
    const resp = await fetch(
      `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY!.trim()}` },
        signal: AbortSignal.timeout(12000),
      },
    );
    const json = (await resp.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      data?: { id?: number | string; status?: string; amount?: number; currency?: string };
    };
    const st = (json.data?.status || '').toLowerCase();
    let mappedStatus: 'Pending' | 'Confirmed' | 'Failed' = 'Pending';
    let message = 'Awaiting customer PIN approval on mobile money.';
    if (
      st === 'successful' &&
      json.data?.currency === 'UGX' &&
      (!expectedAmountUgx || Number(json.data.amount) >= expectedAmountUgx)
    ) {
      mappedStatus = 'Confirmed';
      message = 'Flutterwave Mobile Money payment verified.';
    } else if (st === 'failed' || st === 'cancelled') {
      mappedStatus = 'Failed';
      message = json.message || 'Customer declined or mobile-money transaction failed.';
    }
    return {
      ok: true,
      configured: true,
      provider: 'flutterwave' as const,
      reference,
      externalId: json.data?.id ? String(json.data.id) : null,
      status: mappedStatus,
      amountUgx: Number(json.data?.amount) || expectedAmountUgx || 0,
      message,
    };
  }

  async handleWebhook(
    provider: string,
    rawBody: Buffer | undefined,
    headers: Record<string, string | string[] | undefined>,
    payload: Record<string, unknown>,
  ) {
    if (provider === 'marzpay') {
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
          // Verify authoritatively against MarzPay /transactions/{uuid} when webhook signing secret is unset
          await this.getCollectionStatus(collectionMatch.reference);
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

      return { received: true };
    }

    if (provider === 'flutterwave') {
      const configuredHash = process.env.FLW_WEBHOOK_HASH?.trim();
      const incomingHash = String(headers['verif-hash'] || '').trim();
      if (!configuredHash || !incomingHash || !timingSafeEqualsText(configuredHash, incomingHash)) {
        throw new UnauthorizedException('Invalid Flutterwave webhook signature.');
      }

      const event = String(payload.event || '');
      const data = (payload.data || {}) as Record<string, unknown>;
      if (event === 'charge.completed') {
        const txRef = String(data.tx_ref || '').trim();
        if (txRef) {
          const verified = await this.verifyFlutterwaveCollectionByRef(txRef);
          const existing = this.collections.get(txRef);
          if (existing) {
            existing.status = verified.status;
            existing.message = verified.message;
            existing.externalId = verified.externalId || existing.externalId;
            existing.updatedAt = new Date().toISOString();
          }
        }
      } else if (event === 'transfer.completed') {
        const ref = String(data.reference || '').trim();
        const st = String(data.status || '').toUpperCase();
        const existingWdr = ref ? this.withdrawals.get(ref) : undefined;
        if (existingWdr) {
          if (st === 'SUCCESSFUL') {
            existingWdr.status = 'Completed';
            existingWdr.message = 'Mobile-money / bank payout settled.';
          } else if (st === 'FAILED') {
            existingWdr.status = 'Failed';
            existingWdr.message = String(data.complete_message || 'Transfer failed.');
          }
          existingWdr.updatedAt = new Date().toISOString();
        }
      }
      return { received: true };
    }

    if (provider === 'mtn_momo') {
      const secret = process.env.MOMO_WEBHOOK_SECRET?.trim();
      const sig = String(headers['x-callback-signature'] || headers['x-momo-signature'] || '').trim();
      if (secret) {
        const computed = crypto
          .createHmac('sha256', secret)
          .update(rawBody || Buffer.from(JSON.stringify(payload)))
          .digest('hex');
        if (!sig || !timingSafeEqualsText(computed, sig)) {
          throw new UnauthorizedException('Invalid MTN MoMo webhook signature.');
        }
      }

      const externalRef = String(payload.externalId || payload.referenceId || '').trim();
      if (externalRef && this.collections.has(externalRef)) {
        await this.getCollectionStatus(externalRef);
      }
      return { received: true };
    }

    if (provider === 'airtel_money') {
      const secret = process.env.AIRTEL_WEBHOOK_HASH?.trim();
      const sig = String(headers['x-airtel-signature'] || headers['x-signature'] || '').trim();
      if (!secret) {
        throw new UnauthorizedException('Airtel webhook signature secret is not configured.');
      }
      const computed = crypto
        .createHmac('sha256', secret)
        .update(rawBody || Buffer.from(JSON.stringify(payload)))
        .digest('base64');
      if (!sig || !timingSafeEqualsText(computed, sig)) {
        throw new UnauthorizedException('Invalid Airtel Money webhook signature.');
      }
      const tx = (payload.transaction || {}) as Record<string, unknown>;
      const ref = String(tx.id || '').trim();
      if (ref && this.collections.has(ref)) {
        await this.getCollectionStatus(ref);
      }
      return { received: true };
    }

    throw new BadRequestException('Unsupported webhook provider.');
  }

  async initiateWithdrawal(callerUid: string, body: InitiateWithdrawalDto) {
    if (!body?.tenantId?.trim()) {
      throw new BadRequestException('Workspace tenantId is required.');
    }
    if (
      body.channel !== 'MTN Mobile Money' &&
      body.channel !== 'Airtel Money' &&
      body.channel !== 'Bank Transfer'
    ) {
      throw new BadRequestException('Choose MTN Mobile Money, Airtel Money, or Bank Transfer.');
    }

    const amountUgx = Math.round(Number(body.amountUgx));
    if (!Number.isFinite(amountUgx) || amountUgx < 1000 || amountUgx > 50_000_000) {
      throw new BadRequestException('Withdrawal amount must be between UGX 1,000 and UGX 50,000,000.');
    }

    let normalizedDestination = body.destination?.trim() || '';
    if (!normalizedDestination) {
      throw new BadRequestException('Approved withdrawal destination is required.');
    }
    let msisdnDigits = '';
    if (body.channel !== 'Bank Transfer') {
      const normalized = this.normalizeUgandaMsisdn(normalizedDestination);
      normalizedDestination = normalized.e164;
      msisdnDigits = normalized.msisdn;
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
    const provider = this.selectDisbursementProvider(body.channel);
    const nowIso = new Date().toISOString();

    if (!provider) {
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
            ? 'Bank payout requires operator settlement or Flutterwave credentials. Logged as Pending.'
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

    let externalId: string | null = null;
    let status: 'Pending' | 'Completed' | 'Failed' = 'Pending';
    let feeUgx = 0;
    let message = `Withdrawal ${reference} submitted via ${body.channel}.`;

    if (provider === 'marzpay') {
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
      externalId = parsed.uuid || providerReference;
      feeUgx = parsed.charge;
      status = this.mapMarzPayStatusToWithdrawal(parsed.status);
      if (status === 'Completed') {
        message = parsed.message || `MarzPay payout ${reference} completed to ${normalizedDestination}.`;
      } else if (status === 'Failed') {
        throw new BadGatewayException(parsed.message || 'MarzPay disbursement failed.');
      } else {
        message = parsed.message || `MarzPay payout ${reference} sent to ${normalizedDestination} for settlement.`;
      }
    } else if (provider === 'mtn_momo') {
      const uuid = providerReference;
      const token = await this.getMtnAccessToken('disbursement');
      const targetEnv = this.mtnTargetEnv();
      const currency = targetEnv === 'sandbox' ? 'EUR' : 'UGX';
      const resp = await fetch(`${this.mtnBaseUrl()}/disbursement/v1_0/transfer`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Reference-Id': uuid,
          'X-Target-Environment': targetEnv,
          'Ocp-Apim-Subscription-Key': process.env.MOMO_DISBURSEMENT_SUBSCRIPTION_KEY!.trim(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: String(amountUgx),
          currency,
          externalId: reference,
          payee: { partyIdType: 'MSISDN', partyId: msisdnDigits },
          payerMessage: `Mukleinifi payout ${reference}`,
          payeeNote: 'Hotspot revenue settlement',
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new BadGatewayException(
          `MTN MoMo disbursement rejected (${resp.status}). ${errText.slice(0, 140)}`.trim(),
        );
      }
      externalId = uuid;
      message = `MTN MoMo disbursement ${reference} queued for settlement.`;
    } else if (provider === 'airtel_money') {
      if (!process.env.AIRTEL_PIN?.trim()) {
        throw new BadGatewayException('AIRTEL_PIN must be configured on the server to process Airtel Money payouts.');
      }
      const token = await this.getAirtelAccessToken();
      const resp = await fetch(`${this.airtelBaseUrl()}/standard/v1/disbursements/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: '*/*',
          'X-Country': 'UG',
          'X-Currency': 'UGX',
        },
        body: JSON.stringify({
          payee: { msisdn: msisdnDigits.slice(3) },
          reference,
          pin: process.env.AIRTEL_PIN.trim(),
          transaction: { amount: amountUgx, id: reference },
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        data?: { transaction?: { reference_id?: string; status?: string } };
        status?: { message?: string; success?: boolean };
      };
      if (!resp.ok || json.status?.success === false) {
        throw new BadGatewayException(json.status?.message || `Airtel Money payout failed (${resp.status}).`);
      }
      externalId = json.data?.transaction?.reference_id || reference;
      if (json.data?.transaction?.status === 'TS') {
        status = 'Completed';
        message = 'Airtel Money payout completed.';
      }
    } else if (provider === 'flutterwave') {
      const accountBank = body.channel === 'Bank Transfer' ? body.bankCode?.trim() || '' : 'MPS';
      if (body.channel === 'Bank Transfer' && !accountBank) {
        throw new BadRequestException('Bank code is required for automated Flutterwave bank payouts.');
      }
      const resp = await fetch('https://api.flutterwave.com/v3/transfers', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.FLW_SECRET_KEY!.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          account_bank: accountBank,
          account_number: body.channel === 'Bank Transfer' ? normalizedDestination : msisdnDigits,
          amount: amountUgx,
          narration: `Mukleinifi payout ${reference}`,
          currency: 'UGX',
          reference,
          beneficiary_name: body.beneficiaryName?.trim() || 'Hotspot Operator',
        }),
        signal: AbortSignal.timeout(15000),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: { id?: number | string; status?: string; fee?: number };
      };
      if (!resp.ok || json.status !== 'success') {
        throw new BadGatewayException(json.message || `Flutterwave payout rejected (${resp.status}).`);
      }
      externalId = json.data?.id ? String(json.data.id) : reference;
      feeUgx = Number(json.data?.fee) || 0;
      const flwStatus = (json.data?.status || '').toUpperCase();
      if (flwStatus === 'SUCCESSFUL') {
        status = 'Completed';
        message = 'Payout settled via Flutterwave.';
      } else if (flwStatus === 'FAILED') {
        status = 'Failed';
        message = json.message || 'Flutterwave payout failed.';
      } else {
        message = `Flutterwave payout ${reference} queued (${flwStatus || 'NEW'}).`;
      }
    }

    const record: WithdrawalTrackingRecord = {
      reference,
      providerReference,
      externalId,
      provider,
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

    return {
      ok: true,
      configured: true,
      provider,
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

    if (record.provider === 'marzpay') {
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
    } else if (record.provider === 'mtn_momo' && record.externalId) {
      const token = await this.getMtnAccessToken('disbursement');
      const resp = await fetch(
        `${this.mtnBaseUrl()}/disbursement/v1_0/transfer/${encodeURIComponent(record.externalId)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Target-Environment': this.mtnTargetEnv(),
            'Ocp-Apim-Subscription-Key': process.env.MOMO_DISBURSEMENT_SUBSCRIPTION_KEY!.trim(),
          },
          signal: AbortSignal.timeout(12000),
        },
      );
      if (resp.ok) {
        const json = (await resp.json()) as { status?: string; reason?: string };
        const st = (json.status || '').toUpperCase();
        if (st === 'SUCCESSFUL') {
          record.status = 'Completed';
          record.message = 'MTN MoMo payout completed.';
        } else if (st === 'FAILED' || st === 'REJECTED') {
          record.status = 'Failed';
          record.message = json.reason || 'MTN MoMo payout failed.';
        }
        record.updatedAt = new Date().toISOString();
      }
    } else if (record.provider === 'airtel_money') {
      const token = await this.getAirtelAccessToken();
      const resp = await fetch(`${this.airtelBaseUrl()}/standard/v1/disbursements/${encodeURIComponent(record.reference)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: '*/*',
          'X-Country': 'UG',
          'X-Currency': 'UGX',
        },
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: { transaction?: { status?: string; message?: string } };
        };
        const st = json.data?.transaction?.status;
        if (st === 'TS') {
          record.status = 'Completed';
          record.message = 'Airtel Money payout completed.';
        } else if (st === 'TF') {
          record.status = 'Failed';
          record.message = json.data?.transaction?.message || 'Airtel Money payout failed.';
        }
        record.updatedAt = new Date().toISOString();
      }
    } else if (record.provider === 'flutterwave' && record.externalId) {
      const resp = await fetch(`https://api.flutterwave.com/v3/transfers/${encodeURIComponent(record.externalId)}`, {
        headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY!.trim()}` },
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          data?: { status?: string; complete_message?: string; fee?: number };
        };
        const st = (json.data?.status || '').toUpperCase();
        if (typeof json.data?.fee === 'number') record.feeUgx = json.data.fee;
        if (st === 'SUCCESSFUL') {
          record.status = 'Completed';
          record.message = 'Payout settled via Flutterwave.';
        } else if (st === 'FAILED') {
          record.status = 'Failed';
          record.message = json.data?.complete_message || 'Flutterwave payout failed.';
        }
        record.updatedAt = new Date().toISOString();
      }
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
