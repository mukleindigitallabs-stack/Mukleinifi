import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { getPool } from '../../db/index.ts';
import { decryptSecret } from '../../db/crypto.ts';
import { AuthService } from '../auth/auth.service.ts';
import {
  PaymentsService,
  type InitiatePaymentDto,
  type InitiateWithdrawalDto,
} from '../payments/payments.service.ts';
import { PgPaymentLedgerService } from '../payments/pg-payment-ledger.service.ts';
import { RadiusService, type RadiusAccountingInput } from '../radius/radius.service.ts';
import {
  RoutersService,
  type RegisterRouterDto,
  type RouterBootstrapDto,
  type RouterTestDto,
} from '../routers/routers.service.ts';

@Controller('api/v1')
export class V1NetworkPaymentsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(PaymentsService) private readonly paymentsService: PaymentsService,
    @Inject(PgPaymentLedgerService) private readonly pgLedger: PgPaymentLedgerService,
    @Inject(RoutersService) private readonly routersService: RoutersService,
    @Inject(RadiusService) private readonly radiusService: RadiusService,
  ) {}

  // ---- PAYMENTS ----
  @Get('payments/gateway-status')
  gatewayStatus() {
    return this.paymentsService.getGatewayCapabilities();
  }

  @Get('payments')
  async listPayments(@Req() req: Request, @Query() query: Record<string, unknown>) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, query.tenantId as string | undefined);
    const limit = Math.min(100, Math.max(1, Number(query.limit || 25)));
    const page = Math.max(1, Number(query.page || 1));
    const offset = (page - 1) * limit;
    const pool = getPool();
    if (!pool) return { ok: true, items: [], page, limit, total: 0 };

    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT * FROM payments WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [tenantId, limit, offset],
      ),
      pool.query<{ cnt: string | number }>(`SELECT COUNT(*)::int AS cnt FROM payments WHERE tenant_id = $1`, [tenantId]),
    ]);
    return { ok: true, items: itemsRes.rows, page, limit, total: Number(countRes.rows[0]?.cnt || 0) };
  }

  @Post('payments/initiate')
  async initiatePayment(@Body() body: InitiatePaymentDto) {
    if (!body?.phone?.trim() || !body?.packageId?.trim() || !Number.isFinite(Number(body?.amountUgx)) || Number(body.amountUgx) <= 0) {
      throw new BadRequestException('Missing required payment fields.');
    }
    if (body.method !== 'MarzPay' && body.method !== 'Mobile Money') {
      throw new BadRequestException('Choose MarzPay for mobile-money payments.');
    }
    return this.paymentsService.initiateMobileMoney(body);
  }

  @Get('payments/status/:reference')
  async paymentStatus(@Param('reference') reference: string, @Query('externalId') externalId?: string) {
    if (!reference?.trim()) {
      throw new BadRequestException('Payment reference is required.');
    }
    const status = await this.paymentsService.getCollectionStatus(reference, externalId);
    const dbRecord = await this.pgLedger.findPaymentByRefOrExternalId(reference.trim());
    if (dbRecord && status.status === 'Confirmed') {
      const confirmed = await this.pgLedger.confirmPaymentAndProvisionVoucher({
        referenceOrExternalId: reference.trim(),
        providerTxId: status.externalId,
      });
      return { ...status, voucher: confirmed.voucher };
    }
    return status;
  }

  @Post('payments/webhook/:provider')
  async paymentWebhook(
    @Param('provider') provider: string,
    @Req() req: Request & { rawBody?: Buffer },
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, unknown>,
  ) {
    return this.paymentsService.handleWebhook(provider, req.rawBody, headers, body || {});
  }

  @Get('payments/audit-logs')
  async paymentAuditLogs(@Req() req: Request, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager']);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const pool = getPool();
    if (!pool) return { ok: true, items: [] };
    const res = await pool.query(
      `SELECT * FROM payment_audit_logs WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [tenantId],
    );
    return { ok: true, items: res.rows };
  }

  // ---- WITHDRAWALS ----
  @Post('withdrawals/initiate')
  async initiateWithdrawal(@Req() req: Request, @Body() body: InitiateWithdrawalDto) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    return this.paymentsService.initiateWithdrawal(ctx.userId, { ...body, tenantId });
  }

  @Get('withdrawals/status/:reference')
  async withdrawalStatus(
    @Req() req: Request,
    @Param('reference') reference: string,
    @Query('externalId') externalId?: string,
  ) {
    const ctx = await this.authService.requireAuth(req);
    return this.paymentsService.getWithdrawalStatus(ctx.userId, reference, externalId);
  }

  // ---- ROUTERS ----
  @Get('routers')
  async listRouters(@Req() req: Request, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const items = await this.routersService.listRouters(tenantId);
    return { ok: true, items };
  }

  @Post('routers')
  async registerRouter(@Req() req: Request, @Body() body: RegisterRouterDto) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Network Technician']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    return this.routersService.registerRouterInPostgres({ ...body, tenantId });
  }

  @Get('routers/bootstrap.rsc')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Cache-Control', 'no-store, max-age=0')
  bootstrapRouter(@Query() query: RouterBootstrapDto): string {
    return this.routersService.createBootstrapScript(query);
  }

  @Post('routers/:id/heartbeat')
  async routerHeartbeat(
    @Param('id') id: string,
    @Body() body: { tenantId: string; token: string },
  ) {
    if (!body?.tenantId || !body?.token) {
      throw new BadRequestException('tenantId and token are required.');
    }
    return this.routersService.recordHeartbeat(id, body.tenantId, body.token);
  }

  @Post('routers/:id/test')
  async testRouter(@Req() req: Request, @Param('id') id: string, @Body() body: RouterTestDto) {
    await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Network Technician']);
    if (!body?.host || typeof body.host !== 'string') {
      throw new BadRequestException('Router host/IP is required.');
    }
    return this.routersService.testRouterConnectivity(id, body);
  }

  @Post('routers/:id/sync')
  async syncRouter(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { voucherCodes?: string[]; host?: string },
  ) {
    await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Network Technician']);
    const codes = Array.isArray(body?.voucherCodes) ? body.voucherCodes : [];
    return this.routersService.syncVouchers(id, codes, body?.host || '');
  }

  // ---- ACTIVE SESSIONS & DISCONNECT (CoA / UDP 3799) ----
  @Get('sessions')
  async listSessions(@Req() req: Request, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const pool = getPool();
    if (!pool) return { ok: true, items: [] };

    const res = await pool.query(
      `SELECT a.radacctid, a.acctsessionid, a.acctuniqueid, a.username, a.nasipaddress::text AS nasipaddress,
              a.framedipaddress::text AS framedipaddress, a.callingstationid, a.acctstarttime,
              a.acctupdatetime, a.acctsessiontime, a.acctinputoctets, a.acctoutputoctets
       FROM radacct a
       JOIN vouchers v ON v.username = a.username
       WHERE v.tenant_id = $1 AND a.acctstoptime IS NULL
       ORDER BY a.acctstarttime DESC
       LIMIT 200`,
      [tenantId],
    );
    return { ok: true, items: res.rows };
  }

  @Post('sessions/:acctUniqueId/disconnect')
  async disconnectSession(
    @Req() req: Request,
    @Param('acctUniqueId') acctUniqueId: string,
    @Body() body: { tenantId?: string; dryRun?: boolean },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Network Technician']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    const pool = getPool();
    if (!pool) throw new BadRequestException('PostgreSQL not configured.');

    const sRes = await pool.query<{
      acctsessionid: string;
      username: string;
      nasipaddress: string;
      framedipaddress: string | null;
    }>(
      `SELECT a.acctsessionid, a.username, a.nasipaddress::text AS nasipaddress, a.framedipaddress::text AS framedipaddress
       FROM radacct a
       JOIN vouchers v ON v.username = a.username
       WHERE a.acctuniqueid = $1 AND v.tenant_id = $2 AND a.acctstoptime IS NULL
       LIMIT 1`,
      [acctUniqueId, tenantId],
    );
    const session = sRes.rows[0];
    if (!session) throw new NotFoundException('Active session not found.');

    const rRes = await pool.query<{ radius_secret_encrypted: string; radius_coa_port: number }>(
      `SELECT radius_secret_encrypted, radius_coa_port FROM routers WHERE tenant_id = $1 AND (host = $2 OR wg_ip = $2) LIMIT 1`,
      [tenantId, session.nasipaddress],
    );
    const secret = rRes.rows[0]?.radius_secret_encrypted
      ? decryptSecret(rRes.rows[0].radius_secret_encrypted)
      : process.env.RADIUS_SHARED_SECRET || '';
    if (!secret) {
      throw new BadRequestException('Router RADIUS secret is not configured for CoA disconnect.');
    }

    const res = await this.radiusService.sendDisconnectRequest({
      targetHost: session.nasipaddress,
      coaPort: Number(rRes.rows[0]?.radius_coa_port || 3799),
      radiusSecret: secret,
      username: session.username,
      acctSessionId: session.acctsessionid,
      framedIpAddress: session.framedipaddress,
      dryRun: Boolean(body?.dryRun),
    });

    await pool.query(
      `UPDATE radacct SET acctstoptime = NOW(), acctterminatecause = 'Admin-Reset'
       WHERE acctuniqueid = $1 AND acctstoptime IS NULL`,
      [acctUniqueId],
    );

    return { ok: res.ok, disconnect: res };
  }

  // ---- ACCOUNTING & POST-AUTH LOGS ----
  @Get('accounting')
  async getAccounting(@Req() req: Request, @Query() query: Record<string, unknown>) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, query.tenantId as string | undefined);
    const limit = Math.min(100, Math.max(1, Number(query.limit || 25)));
    const page = Math.max(1, Number(query.page || 1));
    const offset = (page - 1) * limit;
    const pool = getPool();
    if (!pool) return { ok: true, accounting: [], authLogs: [], page, limit };

    const [acctRes, authRes] = await Promise.all([
      pool.query(
        `SELECT a.radacctid, a.acctsessionid, a.acctuniqueid, a.username, a.nasipaddress::text AS nasipaddress,
                a.acctstarttime, a.acctstoptime, a.acctsessiontime, a.acctinputoctets, a.acctoutputoctets,
                a.acctterminatecause, a.callingstationid
         FROM radacct a
         JOIN vouchers v ON v.username = a.username
         WHERE v.tenant_id = $1
         ORDER BY a.radacctid DESC
         LIMIT $2 OFFSET $3`,
        [tenantId, limit, offset],
      ),
      pool.query(
        `SELECT p.id, p.username, p.reply, p.callingstationid, p.authdate, p.class
         FROM radpostauth p
         JOIN vouchers v ON v.username = p.username
         WHERE v.tenant_id = $1
         ORDER BY p.id DESC
         LIMIT $2 OFFSET $3`,
        [tenantId, limit, offset],
      ),
    ]);

    return { ok: true, accounting: acctRes.rows, authLogs: authRes.rows, page, limit };
  }

  @Post('accounting/ingest')
  async ingestAccounting(@Req() req: Request, @Body() body: RadiusAccountingInput) {
    await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Network Technician']);
    if (!body?.acctStatusType || !body?.acctSessionId || !body?.username || !body?.nasIpAddress) {
      throw new BadRequestException('acctStatusType, acctSessionId, username, and nasIpAddress are required.');
    }
    return this.radiusService.processAccountingPacket(body);
  }
}
