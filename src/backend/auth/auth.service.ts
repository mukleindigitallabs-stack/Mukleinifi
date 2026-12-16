import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getPool, isPostgresConfigured, withPgTransaction, type SqlExecutor } from '../../db/index.ts';
import {
  generateOpaqueToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../../db/crypto.ts';
import { verifyFirebaseBearerToken } from '../payments/firebase-auth.util.ts';

export type UserRole = 'SuperAdmin' | 'Owner' | 'Manager' | 'Cashier' | 'Network Technician';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  tenantId: string | null;
  emailVerified: boolean;
  authSource: 'postgres-cookie' | 'postgres-bearer' | 'firebase-bearer';
}

export const SESSION_COOKIE_NAME = 'mukleinifi_session';
const BOOTSTRAP_SUPERADMIN_EMAIL = 'mukleindigitallabs@gmail.com';
const SESSION_TTL_DAYS = 14;

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function setSessionCookie(res: Response, rawToken: string): void {
  const maxAge = SESSION_TTL_DAYS * 24 * 60 * 60;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

@Injectable()
export class AuthService {
  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private slugify(input: string): string {
    const clean = input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `${clean || 'hotspot'}-${generateOpaqueToken(3)}`;
  }

  private async issueSession(
    tx: SqlExecutor,
    userId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<string> {
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashSessionToken(rawToken);
    const sessionId = `ses_${generateOpaqueToken(12)}`;
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
    await tx.query(
      `INSERT INTO auth_sessions (id, user_id, token_hash, ip_address, user_agent, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [sessionId, userId, tokenHash, ipAddress || null, userAgent || null, expiresAt],
    );
    return rawToken;
  }

  async registerOperator(
    input: {
      email: string;
      password: string;
      displayName: string;
      businessName?: string;
      phone?: string;
      city?: string;
    },
    meta?: { ip?: string; userAgent?: string },
  ) {
    if (!isPostgresConfigured()) {
      throw new BadRequestException('PostgreSQL database is not configured.');
    }
    const email = this.normalizeEmail(input.email || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new BadRequestException('Enter a valid email address.');
    }
    if (!input.password || input.password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters.');
    }
    const displayName = (input.displayName || '').trim() || email.split('@')[0];
    const businessName = (input.businessName || '').trim() || `${displayName} Hotspot`;
    const phone = (input.phone || '').trim() || '+256700000000';
    const city = (input.city || '').trim() || 'Kampala';

    return withPgTransaction(async (tx) => {
      const existing = await tx.query<{ id: string }>(`SELECT id FROM users WHERE email = $1 LIMIT 1`, [email]);
      if (existing.rows.length > 0) {
        throw new ConflictException('An operator account with this email already exists.');
      }

      const userId = `usr_${generateOpaqueToken(10)}`;
      const tenantId = `ten_${generateOpaqueToken(8)}`;
      const role: UserRole = 'Owner';
      const pwdHash = hashPassword(input.password);

      await tx.query(
        `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, status)
         VALUES ($1,$2,$3,$4,$5,FALSE,'Active')`,
        [userId, email, pwdHash, displayName, role],
      );

      await tx.query(
        `INSERT INTO tenants (
           id, owner_uid, name, slug, owner_name, email, phone, city, country, currency, plan, subscription_status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Uganda','UGX','Starter','Trial')`,
        [tenantId, userId, businessName, this.slugify(businessName), displayName, email, phone, city],
      );

      await tx.query(`UPDATE users SET active_tenant_id = $2 WHERE id = $1`, [userId, tenantId]);
      await tx.query(`INSERT INTO payout_settings (tenant_id) VALUES ($1) ON CONFLICT DO NOTHING`, [tenantId]);
      await tx.query(
        `INSERT INTO audit_logs (id, tenant_id, actor_user_id, actor_email, action, resource_type, resource_id, ip_address)
         VALUES ($1,$2,$3,$4,'auth.register','user',$3,$5)`,
        [`aud_${generateOpaqueToken(8)}`, tenantId, userId, email, meta?.ip || null],
      );

      const sessionToken = await this.issueSession(tx, userId, meta?.ip, meta?.userAgent);
      return {
        ok: true,
        sessionToken,
        user: {
          id: userId,
          email,
          displayName,
          role,
          tenantId,
          emailVerified: false,
        },
      };
    });
  }

  async login(
    input: { email: string; password: string },
    meta?: { ip?: string; userAgent?: string },
  ) {
    if (!isPostgresConfigured()) {
      throw new BadRequestException('PostgreSQL database is not configured.');
    }
    const email = this.normalizeEmail(input.email || '');
    if (!email || !input.password) {
      throw new BadRequestException('Email and password are required.');
    }

    return withPgTransaction(async (tx) => {
      const res = await tx.query<{
        id: string;
        email: string;
        password_hash: string | null;
        display_name: string;
        role: UserRole;
        active_tenant_id: string | null;
        email_verified: boolean;
        status: string;
      }>(
        `SELECT id, email, password_hash, display_name, role, active_tenant_id, email_verified, status
         FROM users WHERE email = $1 LIMIT 1`,
        [email],
      );

      const user = res.rows[0];
      if (!user || !user.password_hash || !verifyPassword(input.password, user.password_hash)) {
        throw new UnauthorizedException('Invalid email or password.');
      }
      if (user.status !== 'Active') {
        throw new ForbiddenException('Your operator account is suspended.');
      }

      const sessionToken = await this.issueSession(tx, user.id, meta?.ip, meta?.userAgent);
      await tx.query(
        `INSERT INTO audit_logs (id, tenant_id, actor_user_id, actor_email, action, resource_type, resource_id, ip_address)
         VALUES ($1,$2,$3,$4,'auth.login','user',$3,$5)`,
        [`aud_${generateOpaqueToken(8)}`, user.active_tenant_id, user.id, user.email, meta?.ip || null],
      );

      return {
        ok: true,
        sessionToken,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.display_name,
          role: user.role,
          tenantId: user.active_tenant_id,
          emailVerified: user.email_verified,
        },
      };
    });
  }

  async exchangeFirebaseToken(
    authorizationHeader?: string,
    meta?: { ip?: string; userAgent?: string },
  ) {
    const caller = await verifyFirebaseBearerToken(authorizationHeader);
    if (!isPostgresConfigured()) {
      const role: UserRole =
        caller.emailVerified && this.normalizeEmail(caller.email) === BOOTSTRAP_SUPERADMIN_EMAIL
          ? 'SuperAdmin'
          : 'Owner';
      return {
        ok: true,
        sessionToken: null,
        user: {
          id: caller.uid,
          email: caller.email,
          displayName: caller.name || caller.email,
          role,
          tenantId: null,
          emailVerified: caller.emailVerified,
        },
      };
    }

    const email = this.normalizeEmail(caller.email);
    const isBootstrapAdmin = caller.emailVerified && email === BOOTSTRAP_SUPERADMIN_EMAIL;

    return withPgTransaction(async (tx) => {
      const existing = await tx.query<{
        id: string;
        role: UserRole;
        active_tenant_id: string | null;
        display_name: string;
      }>(
        `SELECT id, role, active_tenant_id, display_name FROM users WHERE firebase_uid = $1 OR email = $2 LIMIT 1`,
        [caller.uid, email],
      );

      let userId: string;
      let role: UserRole;
      let tenantId: string | null;
      const displayName = caller.name || existing.rows[0]?.display_name || email;

      if (existing.rows.length > 0) {
        userId = existing.rows[0].id;
        role = isBootstrapAdmin ? 'SuperAdmin' : existing.rows[0].role;
        tenantId = existing.rows[0].active_tenant_id;
        await tx.query(
          `UPDATE users
           SET firebase_uid = COALESCE(firebase_uid, $2),
               email_verified = ($3 OR email_verified),
               role = $4,
               display_name = $5,
               updated_at = NOW()
           WHERE id = $1`,
          [userId, caller.uid, caller.emailVerified, role, displayName],
        );
      } else {
        userId = caller.uid;
        role = isBootstrapAdmin ? 'SuperAdmin' : 'Owner';
        tenantId = isBootstrapAdmin ? null : `ten_${generateOpaqueToken(8)}`;

        await tx.query(
          `INSERT INTO users (id, firebase_uid, email, display_name, role, email_verified, status)
           VALUES ($1,$2,$3,$4,$5,$6,'Active')`,
          [userId, caller.uid, email, displayName, role, caller.emailVerified],
        );

        if (tenantId) {
          const bizName = `${displayName} Hotspot`;
          await tx.query(
            `INSERT INTO tenants (
               id, owner_uid, name, slug, owner_name, email, phone, city, country, currency, plan, subscription_status
             ) VALUES ($1,$2,$3,$4,$5,$6,'+256700000000','Kampala','Uganda','UGX','Starter','Trial')`,
            [tenantId, userId, bizName, this.slugify(bizName), displayName, email],
          );
          await tx.query(`UPDATE users SET active_tenant_id = $2 WHERE id = $1`, [userId, tenantId]);
          await tx.query(`INSERT INTO payout_settings (tenant_id) VALUES ($1) ON CONFLICT DO NOTHING`, [tenantId]);
        }
      }

      const sessionToken = await this.issueSession(tx, userId, meta?.ip, meta?.userAgent);
      return {
        ok: true,
        sessionToken,
        user: {
          id: userId,
          email,
          displayName,
          role,
          tenantId,
          emailVerified: caller.emailVerified,
        },
      };
    });
  }

  async revokeSession(rawToken?: string): Promise<void> {
    if (!rawToken || !isPostgresConfigured()) return;
    const pool = getPool();
    if (!pool) return;
    await pool.query(
      `UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [hashSessionToken(rawToken)],
    );
  }

  async resolveAuthContext(req: Request): Promise<AuthenticatedContext> {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const cookies = parseCookieHeader(typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

    // 1. Check PostgreSQL opaque session token (cookie or Bearer)
    const candidateToken = bearerToken && !bearerToken.includes('.') ? bearerToken : cookieToken;
    if (candidateToken && isPostgresConfigured()) {
      const pool = getPool();
      if (pool) {
        const res = await pool.query<{
          user_id: string;
          email: string;
          display_name: string;
          role: UserRole;
          active_tenant_id: string | null;
          email_verified: boolean;
          status: string;
        }>(
          `SELECT u.id AS user_id, u.email, u.display_name, u.role, u.active_tenant_id, u.email_verified, u.status
           FROM auth_sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = $1
             AND s.revoked_at IS NULL
             AND s.expires_at > NOW()
           LIMIT 1`,
          [hashSessionToken(candidateToken)],
        );
        if (res.rows.length > 0) {
          const row = res.rows[0];
          if (row.status !== 'Active') {
            throw new ForbiddenException('Account suspended.');
          }
          return {
            userId: row.user_id,
            email: row.email,
            displayName: row.display_name,
            role: row.role,
            tenantId: row.active_tenant_id,
            emailVerified: row.email_verified,
            authSource: bearerToken && !bearerToken.includes('.') ? 'postgres-bearer' : 'postgres-cookie',
          };
        }
      }
    }

    // 2. Fallback: Firebase RS256 Bearer ID Token
    if (bearerToken && bearerToken.includes('.')) {
      const caller = await verifyFirebaseBearerToken(authHeader);
      const email = this.normalizeEmail(caller.email);
      const isBootstrapAdmin = caller.emailVerified && email === BOOTSTRAP_SUPERADMIN_EMAIL;
      let role: UserRole = isBootstrapAdmin ? 'SuperAdmin' : 'Owner';
      let tenantId: string | null = null;
      let userId = caller.uid;

      if (isPostgresConfigured()) {
        const pool = getPool();
        if (pool) {
          const res = await pool.query<{ id: string; role: UserRole; active_tenant_id: string | null }>(
            `SELECT id, role, active_tenant_id FROM users WHERE firebase_uid = $1 OR email = $2 LIMIT 1`,
            [caller.uid, email],
          );
          if (res.rows[0]) {
            userId = res.rows[0].id;
            role = isBootstrapAdmin ? 'SuperAdmin' : res.rows[0].role;
            tenantId = res.rows[0].active_tenant_id;
          }
        }
      }

      return {
        userId,
        email,
        displayName: caller.name || email,
        role,
        tenantId,
        emailVerified: caller.emailVerified,
        authSource: 'firebase-bearer',
      };
    }

    throw new UnauthorizedException('Authentication required.');
  }

  async requireAuth(req: Request, allowedRoles?: UserRole[]): Promise<AuthenticatedContext> {
    // CSRF origin check for cookie-authenticated state-changing requests
    const method = (req.method || 'GET').toUpperCase();
    const ctx = await this.resolveAuthContext(req);
    if (
      ctx.authSource === 'postgres-cookie' &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
    ) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const hasCustomHeader = Boolean(req.headers['x-requested-with']);
      const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (origin && typeof host === 'string') {
        const originHost = new URL(origin).host;
        const allowed = originHost === host || allowedOrigins.includes(origin) || hasCustomHeader;
        if (!allowed) {
          throw new ForbiddenException('Cross-origin cookie mutation blocked.');
        }
      } else if (!hasCustomHeader && !origin) {
        throw new ForbiddenException('Missing Origin or X-Requested-With header for cookie request.');
      }
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(ctx.role)) {
      throw new ForbiddenException(`Role "${ctx.role}" does not have permission for this action.`);
    }
    return ctx;
  }

  resolveTenantId(ctx: AuthenticatedContext, requestedTenantId?: string): string {
    if (ctx.role === 'SuperAdmin' && requestedTenantId?.trim()) {
      return requestedTenantId.trim();
    }
    if (requestedTenantId?.trim() && ctx.tenantId && requestedTenantId.trim() !== ctx.tenantId) {
      throw new ForbiddenException('Cross-tenant access denied.');
    }
    if (ctx.tenantId) {
      return ctx.tenantId;
    }
    if (requestedTenantId?.trim()) {
      return requestedTenantId.trim();
    }
    throw new BadRequestException('Workspace tenantId is required.');
  }

  async updateDisplayName(ctx: AuthenticatedContext, displayName: string): Promise<AuthenticatedContext> {
    const clean = (displayName || '').trim().slice(0, 120);
    if (clean.length < 2) {
      throw new BadRequestException('Display name must be at least 2 characters.');
    }
    if (!isPostgresConfigured()) {
      return { ...ctx, displayName: clean };
    }
    const pool = getPool();
    if (!pool) {
      return { ...ctx, displayName: clean };
    }
    await pool.query(
      `UPDATE users SET display_name = $2, updated_at = NOW() WHERE id = $1 OR firebase_uid = $1`,
      [ctx.userId, clean],
    );
    return { ...ctx, displayName: clean };
  }
}
