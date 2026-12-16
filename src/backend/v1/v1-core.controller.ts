import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import crypto from 'node:crypto';
import type { Request } from 'express';
import { getPool, isPostgresConfigured, withPgTransaction } from '../../db/index.ts';
import { generateOpaqueToken } from '../../db/crypto.ts';
import { AuthService } from '../auth/auth.service.ts';
import { RadiusService } from '../radius/radius.service.ts';
import { JobQueueService } from '../worker/job-queue.service.ts';

function parsePagination(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit || 25)));
  return { page, limit, offset: (page - 1) * limit };
}

function randomVoucherString(prefix: string, length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}-${out}`;
}

function randomPasswordString(length = 8): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

@Controller('api/v1')
export class V1CoreController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(RadiusService) private readonly radiusService: RadiusService,
    @Inject(JobQueueService) private readonly jobQueue: JobQueueService,
  ) {}

  @Get('dashboard')
  async getDashboard(@Req() req: Request, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const pool = getPool();
    if (!pool) {
      return {
        ok: true,
        postgresConfigured: false,
        metrics: {
          totalCustomers: 0,
          activeVouchers: 0,
          expiredVouchers: 0,
          onlineUsers: 0,
          activeSessions: 0,
          todayRevenueUgx: 0,
          monthlyRevenueUgx: 0,
          successfulPayments: 0,
          failedPayments: 0,
          routersOnline: 0,
          routersTotal: 0,
          totalDataBytes: 0,
        },
        recentTransactions: [],
        recentAuthActivity: [],
      };
    }

    const [
      customersRes,
      vouchersRes,
      sessionsRes,
      paymentsRes,
      routersRes,
      usageRes,
      recentTxRes,
      recentAuthRes,
    ] = await Promise.all([
      pool.query<{ cnt: string | number }>(`SELECT COUNT(*)::int AS cnt FROM customers WHERE tenant_id = $1`, [tenantId]),
      pool.query<{ active_cnt: string | number; expired_cnt: string | number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status IN ('Unused', 'Active') THEN 1 ELSE 0 END), 0)::int AS active_cnt,
           COALESCE(SUM(CASE WHEN status = 'Expired' THEN 1 ELSE 0 END), 0)::int AS expired_cnt
         FROM vouchers WHERE tenant_id = $1`,
        [tenantId],
      ),
      pool.query<{ active_sessions: string | number; online_users: string | number }>(
        `SELECT
           COUNT(*)::int AS active_sessions,
           COUNT(DISTINCT a.username)::int AS online_users
         FROM radacct a
         JOIN vouchers v ON v.username = a.username
         WHERE v.tenant_id = $1 AND a.acctstoptime IS NULL`,
        [tenantId],
      ),
      pool.query<{
        today_rev: string | number;
        month_rev: string | number;
        confirmed_cnt: string | number;
        failed_cnt: string | number;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'Confirmed' AND created_at >= date_trunc('day', NOW()) THEN amount_ugx ELSE 0 END), 0)::bigint AS today_rev,
           COALESCE(SUM(CASE WHEN status = 'Confirmed' AND created_at >= date_trunc('month', NOW()) THEN amount_ugx ELSE 0 END), 0)::bigint AS month_rev,
           COALESCE(SUM(CASE WHEN status = 'Confirmed' THEN 1 ELSE 0 END), 0)::int AS confirmed_cnt,
           COALESCE(SUM(CASE WHEN status = 'Failed' THEN 1 ELSE 0 END), 0)::int AS failed_cnt
         FROM payments WHERE tenant_id = $1`,
        [tenantId],
      ),
      pool.query<{ online_cnt: string | number; total_cnt: string | number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'Online' THEN 1 ELSE 0 END), 0)::int AS online_cnt,
           COUNT(*)::int AS total_cnt
         FROM routers WHERE tenant_id = $1`,
        [tenantId],
      ),
      pool.query<{ total_bytes: string | number }>(
        `SELECT COALESCE(SUM(used_bytes), 0)::bigint AS total_bytes FROM vouchers WHERE tenant_id = $1`,
        [tenantId],
      ),
      pool.query(
        `SELECT id, reference, method, phone, customer_name, amount_ugx, status, created_at
         FROM payments WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 10`,
        [tenantId],
      ),
      pool.query(
        `SELECT p.id, p.username, p.reply, p.callingstationid, p.authdate, p.class
         FROM radpostauth p
         JOIN vouchers v ON v.username = p.username
         WHERE v.tenant_id = $1
         ORDER BY p.authdate DESC LIMIT 15`,
        [tenantId],
      ),
    ]);

    return {
      ok: true,
      postgresConfigured: true,
      metrics: {
        totalCustomers: Number(customersRes.rows[0]?.cnt || 0),
        activeVouchers: Number(vouchersRes.rows[0]?.active_cnt || 0),
        expiredVouchers: Number(vouchersRes.rows[0]?.expired_cnt || 0),
        onlineUsers: Number(sessionsRes.rows[0]?.online_users || 0),
        activeSessions: Number(sessionsRes.rows[0]?.active_sessions || 0),
        todayRevenueUgx: Number(paymentsRes.rows[0]?.today_rev || 0),
        monthlyRevenueUgx: Number(paymentsRes.rows[0]?.month_rev || 0),
        successfulPayments: Number(paymentsRes.rows[0]?.confirmed_cnt || 0),
        failedPayments: Number(paymentsRes.rows[0]?.failed_cnt || 0),
        routersOnline: Number(routersRes.rows[0]?.online_cnt || 0),
        routersTotal: Number(routersRes.rows[0]?.total_cnt || 0),
        totalDataBytes: Number(usageRes.rows[0]?.total_bytes || 0),
      },
      recentTransactions: recentTxRes.rows,
      recentAuthActivity: recentAuthRes.rows,
    };
  }

  // ---- CUSTOMERS ----
  @Get('customers')
  async listCustomers(@Req() req: Request, @Query() query: Record<string, unknown>) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, query.tenantId as string | undefined);
    const { page, limit, offset } = parsePagination(query);
    const pool = getPool();
    if (!pool) return { ok: true, items: [], page, limit, total: 0 };

    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT * FROM customers WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [tenantId, limit, offset],
      ),
      pool.query<{ cnt: string | number }>(`SELECT COUNT(*)::int AS cnt FROM customers WHERE tenant_id = $1`, [tenantId]),
    ]);
    return { ok: true, items: itemsRes.rows, page, limit, total: Number(countRes.rows[0]?.cnt || 0) };
  }

  @Post('customers')
  async createCustomer(
    @Req() req: Request,
    @Body() body: { tenantId?: string; name: string; phone: string; email?: string; macAddress?: string; notes?: string },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Cashier']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    if (!body?.name?.trim() || !body?.phone?.trim()) {
      throw new BadRequestException('Customer name and phone are required.');
    }
    if (!isPostgresConfigured()) throw new BadRequestException('PostgreSQL not configured.');
    const pool = getPool()!;
    const id = `cus_${generateOpaqueToken(8)}`;
    const res = await pool.query(
      `INSERT INTO customers (id, tenant_id, name, phone, email, mac_address, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        id,
        tenantId,
        body.name.trim(),
        body.phone.trim(),
        body.email?.trim() || null,
        body.macAddress?.trim() || null,
        body.notes?.trim() || null,
      ],
    );
    return { ok: true, customer: res.rows[0] };
  }

  // ---- PACKAGES ----
  @Get('packages')
  async listPackages(@Req() req: Request, @Query() query: Record<string, unknown>) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, query.tenantId as string | undefined);
    const { page, limit, offset } = parsePagination(query);
    const pool = getPool();
    if (!pool) return { ok: true, items: [], page, limit, total: 0 };

    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT * FROM packages WHERE tenant_id = $1 ORDER BY price_ugx ASC LIMIT $2 OFFSET $3`,
        [tenantId, limit, offset],
      ),
      pool.query<{ cnt: string | number }>(`SELECT COUNT(*)::int AS cnt FROM packages WHERE tenant_id = $1`, [tenantId]),
    ]);
    return { ok: true, items: itemsRes.rows, page, limit, total: Number(countRes.rows[0]?.cnt || 0) };
  }

  @Post('packages')
  async createPackage(
    @Req() req: Request,
    @Body()
    body: {
      tenantId?: string;
      name: string;
      category?: 'time' | 'daily' | 'weekly' | 'monthly' | 'data' | 'custom';
      priceUgx: number;
      validityHours?: number;
      validitySeconds?: number;
      dataLimitMb?: number;
      downloadMbps?: number;
      uploadMbps?: number;
      simultaneousUse?: number;
    },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    if (!body?.name?.trim() || !Number.isFinite(Number(body?.priceUgx)) || Number(body.priceUgx) <= 0) {
      throw new BadRequestException('Package name and positive priceUgx are required.');
    }
    const id = `pkg_${generateOpaqueToken(8)}`;
    const validitySec = Math.max(
      60,
      Math.round(Number(body.validitySeconds || (Number(body.validityHours || 24) * 3600))),
    );
    const downloadKbps = Math.max(128, Math.round(Number(body.downloadMbps || 2) * 1024));
    const uploadKbps = Math.max(128, Math.round(Number(body.uploadMbps || 1) * 1024));
    const dataLimitBytes = body.dataLimitMb && Number(body.dataLimitMb) > 0 ? Math.round(Number(body.dataLimitMb) * 1024 * 1024) : null;
    const simultaneousUse = Math.max(1, Math.round(Number(body.simultaneousUse || 1)));
    const radiusGroupName = `pkg_${id}`;

    const pkg = await withPgTransaction(async (tx) => {
      const res = await tx.query(
        `INSERT INTO packages (
           id, tenant_id, name, category, price_ugx, validity_seconds, duration_limit_seconds,
           data_limit_bytes, download_kbps, upload_kbps, simultaneous_use, radius_group_name, active
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE) RETURNING *`,
        [
          id,
          tenantId,
          body.name.trim(),
          body.category || 'time',
          Math.round(Number(body.priceUgx)),
          validitySec,
          validitySec,
          dataLimitBytes,
          downloadKbps,
          uploadKbps,
          simultaneousUse,
          radiusGroupName,
        ],
      );
      await this.radiusService.syncPackageGroup(tx, {
        radiusGroupName,
        downloadKbps,
        uploadKbps,
        durationLimitSeconds: validitySec,
        dataLimitBytes,
        simultaneousUse,
      });
      return res.rows[0];
    });

    return { ok: true, package: pkg };
  }

  @Delete('packages/:id')
  async deletePackage(@Req() req: Request, @Param('id') id: string, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager']);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const pool = getPool();
    if (!pool) throw new BadRequestException('PostgreSQL not configured.');
    const res = await pool.query(`UPDATE packages SET active = FALSE, updated_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING id`, [
      id,
      tenantId,
    ]);
    if (res.rows.length === 0) throw new NotFoundException('Package not found.');
    return { ok: true, id };
  }

  // ---- VOUCHERS ----
  @Get('vouchers')
  async listVouchers(@Req() req: Request, @Query() query: Record<string, unknown>) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, query.tenantId as string | undefined);
    const { page, limit, offset } = parsePagination(query);
    const status = typeof query.status === 'string' && query.status.trim() ? query.status.trim() : null;
    const pool = getPool();
    if (!pool) return { ok: true, items: [], page, limit, total: 0 };

    const whereClause = status ? `tenant_id = $1 AND status = $2` : `tenant_id = $1`;
    const params = status ? [tenantId, status] : [tenantId];
    const [itemsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT * FROM vouchers WHERE ${whereClause} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      ),
      pool.query<{ cnt: string | number }>(`SELECT COUNT(*)::int AS cnt FROM vouchers WHERE ${whereClause}`, params),
    ]);
    return { ok: true, items: itemsRes.rows, page, limit, total: Number(countRes.rows[0]?.cnt || 0) };
  }

  @Post('vouchers/batch')
  async createVoucherBatch(
    @Req() req: Request,
    @Body() body: { tenantId?: string; packageId: string; quantity: number; prefix?: string; routerId?: string; siteId?: string },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Cashier']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    const qty = Math.min(500, Math.max(1, Math.round(Number(body?.quantity || 1))));
    const prefix = (body?.prefix || 'MK').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'MK';

    const result = await withPgTransaction(async (tx) => {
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
         FROM packages WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
        [body.packageId, tenantId],
      );
      const pkg = pkgRes.rows[0];
      if (!pkg) throw new NotFoundException('Package not found.');

      const batchId = `bat_${generateOpaqueToken(8)}`;
      await tx.query(
        `INSERT INTO voucher_batches (id, tenant_id, package_id, site_id, router_id, prefix, quantity, created_by_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [batchId, tenantId, pkg.id, body.siteId || null, body.routerId || null, prefix, qty, ctx.userId],
      );

      const created: Array<{ id: string; username: string; password: string }> = [];
      for (let i = 0; i < qty; i++) {
        const voucherId = `vch_${generateOpaqueToken(8)}`;
        const username = randomVoucherString(prefix, 8);
        const password = randomPasswordString(8);
        const dataLimit = pkg.data_limit_bytes != null ? Number(pkg.data_limit_bytes) : null;

        await tx.query(
          `INSERT INTO vouchers (
             id, tenant_id, batch_id, package_id, site_id, router_id, username, password,
             purchase_price_ugx, status, duration_limit_seconds, data_limit_bytes,
             download_kbps, upload_kbps, simultaneous_use
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Unused',$10,$11,$12,$13,$14)`,
          [
            voucherId,
            tenantId,
            batchId,
            pkg.id,
            body.siteId || null,
            body.routerId || null,
            username,
            password,
            pkg.price_ugx,
            pkg.duration_limit_seconds,
            dataLimit,
            pkg.download_kbps,
            pkg.upload_kbps,
            pkg.simultaneous_use,
          ],
        );

        await this.radiusService.syncVoucherToRadius(tx, {
          username,
          password,
          status: 'Unused',
          expiresAt: null,
          durationLimitSeconds: Number(pkg.duration_limit_seconds),
          usedSeconds: 0,
          dataLimitBytes: dataLimit,
          usedBytes: 0,
          downloadKbps: Number(pkg.download_kbps),
          uploadKbps: Number(pkg.upload_kbps),
          simultaneousUse: Number(pkg.simultaneous_use || 1),
          radiusGroupName: pkg.radius_group_name,
        });
        created.push({ id: voucherId, username, password });
      }

      return { batchId, count: created.length, vouchers: created };
    });

    return { ok: true, ...result };
  }

  @Post('vouchers/:id/revoke')
  async revokeVoucher(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { tenantId?: string; reason?: string },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Cashier']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    const reason = body?.reason?.trim() || 'Revoked by operator';

    const voucher = await withPgTransaction(async (tx) => {
      const res = await tx.query<{ id: string; username: string }>(
        `UPDATE vouchers
         SET status = 'Revoked', revoked_at = NOW(), revoke_reason = $3, updated_at = NOW()
         WHERE id = $1 AND tenant_id = $2
         RETURNING id, username`,
        [id, tenantId, reason],
      );
      if (res.rows.length === 0) throw new NotFoundException('Voucher not found.');
      const v = res.rows[0];
      await tx.query('DELETE FROM radcheck WHERE username = $1', [v.username]);
      await tx.query('DELETE FROM radreply WHERE username = $1', [v.username]);
      await tx.query('DELETE FROM radusergroup WHERE username = $1', [v.username]);
      await this.jobQueue.enqueue(
        'radius-disconnect',
        'disconnect-revoked-voucher',
        { username: v.username, reason },
        { tenantId, idempotencyKey: `revoke_${v.id}_${Date.now()}`, executor: tx },
      );
      return v;
    });

    return { ok: true, voucherId: voucher.id, status: 'Revoked' };
  }

  // ---- REPORTS ----
  @Get('reports')
  async getReports(@Req() req: Request, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const pool = getPool();
    if (!pool) return { ok: true, revenueByMethod: [], packagePerformance: [], payoutsSummary: {} };

    const [revRes, pkgRes, wdrRes] = await Promise.all([
      pool.query(
        `SELECT method, status, COUNT(*)::int AS count, COALESCE(SUM(amount_ugx), 0)::bigint AS total_ugx
         FROM payments WHERE tenant_id = $1 GROUP BY method, status`,
        [tenantId],
      ),
      pool.query(
        `SELECT p.id, p.name, COUNT(v.id)::int AS vouchers_issued,
                COALESCE(SUM(CASE WHEN v.status = 'Active' THEN 1 ELSE 0 END), 0)::int AS active_count,
                COALESCE(SUM(v.used_bytes), 0)::bigint AS total_bytes
         FROM packages p
         LEFT JOIN vouchers v ON v.package_id = p.id
         WHERE p.tenant_id = $1
         GROUP BY p.id, p.name`,
        [tenantId],
      ),
      pool.query(
        `SELECT status, COUNT(*)::int AS count, COALESCE(SUM(amount_ugx), 0)::bigint AS total_ugx
         FROM withdrawals WHERE tenant_id = $1 GROUP BY status`,
        [tenantId],
      ),
    ]);

    return {
      ok: true,
      revenueByMethod: revRes.rows,
      packagePerformance: pkgRes.rows,
      payoutsSummary: wdrRes.rows,
    };
  }

  // ---- SETTINGS ----
  @Get('settings')
  async getSettings(@Req() req: Request, @Query('tenantId') requestedTenantId?: string) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, requestedTenantId);
    const pool = getPool();
    if (!pool) return { ok: true, tenant: null, payoutSettings: null };

    const [tRes, psRes] = await Promise.all([
      pool.query(`SELECT * FROM tenants WHERE id = $1 LIMIT 1`, [tenantId]),
      pool.query(`SELECT * FROM payout_settings WHERE tenant_id = $1 LIMIT 1`, [tenantId]),
    ]);
    return { ok: true, tenant: tRes.rows[0] || null, payoutSettings: psRes.rows[0] || null };
  }

  @Put('settings')
  async updateSettings(
    @Req() req: Request,
    @Body()
    body: {
      tenantId?: string;
      primaryPhone?: string;
      primaryName?: string;
      backupPhone?: string;
      backupName?: string;
      bankName?: string;
      bankAccountNumber?: string;
      bankAccountName?: string;
      extendGatewayFee?: boolean;
      allowOnlinePurchases?: boolean;
      voucherLength?: number;
      portalDomainSlug?: string;
    },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    const pool = getPool();
    if (!pool) throw new BadRequestException('PostgreSQL not configured.');

    await pool.query(
      `INSERT INTO payout_settings (
         tenant_id, primary_phone, primary_name, backup_phone, backup_name,
         bank_name, bank_account_number, bank_account_name, extend_gateway_fee,
         allow_online_purchases, voucher_length, portal_domain_slug, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
       ON CONFLICT (tenant_id) DO UPDATE SET
         primary_phone = EXCLUDED.primary_phone,
         primary_name = EXCLUDED.primary_name,
         backup_phone = EXCLUDED.backup_phone,
         backup_name = EXCLUDED.backup_name,
         bank_name = EXCLUDED.bank_name,
         bank_account_number = EXCLUDED.bank_account_number,
         bank_account_name = EXCLUDED.bank_account_name,
         extend_gateway_fee = EXCLUDED.extend_gateway_fee,
         allow_online_purchases = EXCLUDED.allow_online_purchases,
         voucher_length = EXCLUDED.voucher_length,
         portal_domain_slug = EXCLUDED.portal_domain_slug,
         updated_at = NOW()`,
      [
        tenantId,
        body.primaryPhone || '',
        body.primaryName || '',
        body.backupPhone || '',
        body.backupName || '',
        body.bankName || '',
        body.bankAccountNumber || '',
        body.bankAccountName || '',
        Boolean(body.extendGatewayFee),
        body.allowOnlinePurchases !== false,
        Math.min(12, Math.max(6, Number(body.voucherLength || 8))),
        body.portalDomainSlug || '',
      ],
    );
    return { ok: true };
  }

  // ---- NOTIFICATIONS ----
  @Get('notifications')
  async listNotifications(@Req() req: Request, @Query() query: Record<string, unknown>) {
    const ctx = await this.authService.requireAuth(req);
    const tenantId = this.authService.resolveTenantId(ctx, query.tenantId as string | undefined);
    const { page, limit, offset } = parsePagination(query);
    const pool = getPool();
    if (!pool) return { ok: true, items: [], page, limit, total: 0 };

    const res = await pool.query(
      `SELECT * FROM notifications WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [tenantId, limit, offset],
    );
    return { ok: true, items: res.rows, page, limit };
  }

  @Post('notifications')
  async queueNotification(
    @Req() req: Request,
    @Body() body: { tenantId?: string; customerId?: string; channel?: 'sms' | 'email' | 'system'; recipient: string; subject?: string; body: string },
  ) {
    const ctx = await this.authService.requireAuth(req, ['SuperAdmin', 'Owner', 'Manager', 'Cashier']);
    const tenantId = this.authService.resolveTenantId(ctx, body?.tenantId);
    if (!body?.recipient?.trim() || !body?.body?.trim()) {
      throw new BadRequestException('Recipient and body are required.');
    }
    const pool = getPool();
    if (!pool) throw new BadRequestException('PostgreSQL not configured.');

    const id = `ntf_${generateOpaqueToken(8)}`;
    await pool.query(
      `INSERT INTO notifications (id, tenant_id, customer_id, channel, recipient, subject, body, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'Pending')`,
      [id, tenantId, body.customerId || null, body.channel || 'sms', body.recipient.trim(), body.subject || null, body.body.trim()],
    );
    await this.jobQueue.enqueue('customer-notifications', 'send-notification', { notificationId: id }, { tenantId });
    return { ok: true, id, status: 'Pending' };
  }
}
