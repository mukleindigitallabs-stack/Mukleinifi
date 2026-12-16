import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import 'reflect-metadata';
import express from 'express';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { AppModule } from '../src/backend/app.module.ts';
import { createPostgresTestHarness } from './helpers/pg-test-harness.ts';
import { validateRouterTargetHost } from '../src/backend/routers/routers.service.ts';

describe('API Authorization, Auth Sessions, Packages, Vouchers & Router Connectivity', () => {
  let cleanup: () => void;
  let server: ReturnType<express.Express['listen']>;
  let baseUrl: string;
  let nestApp: Awaited<ReturnType<typeof NestFactory.create>>;

  beforeEach(async () => {
    const harness = await createPostgresTestHarness();
    cleanup = harness.cleanup;

    const app = express();
    app.use(
      express.json({
        verify: (req, _res, buf) => {
          (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
        },
      }),
    );
    nestApp = await NestFactory.create(AppModule, new ExpressAdapter(app), {
      bodyParser: false,
      logger: false,
    });
    await nestApp.init();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await nestApp.close();
    cleanup();
  });

  it('registers operator, authenticates with HttpOnly cookie & Bearer, enforces RBAC and tenant isolation', async () => {
    const regResp = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'operator1@mukleinifi.ug',
        password: 'StrongPassword#2026',
        displayName: 'Grace Nabirye',
        businessName: 'Kampala Central WiFi',
        phone: '+256772111222',
      }),
    });
    expect(regResp.status).toBe(201);
    const setCookie = regResp.headers.get('set-cookie') || '';
    expect(setCookie).toContain('mukleinifi_session=');
    expect(setCookie).toContain('HttpOnly');
    const regData = (await regResp.json()) as { sessionToken: string; user: { tenantId: string; role: string } };
    expect(regData.user.role).toBe('Owner');
    expect(regData.user.tenantId).toBeTruthy();

    // Unauthenticated access rejected with 401
    const unauthDash = await fetch(`${baseUrl}/api/v1/dashboard`);
    expect(unauthDash.status).toBe(401);

    // Wrong password rejected with 401
    const badLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'operator1@mukleinifi.ug', password: 'WrongPassword' }),
    });
    expect(badLogin.status).toBe(401);

    // Cross-tenant query rejected with 403
    const crossTenant = await fetch(`${baseUrl}/api/v1/dashboard?tenantId=other_tenant`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    expect(crossTenant.status).toBe(403);

    // Fetch and update My Profile (/api/v1/auth/me)
    const meResp = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    expect(meResp.status).toBe(200);
    const meJson = (await meResp.json()) as {
      ok: boolean;
      user: { email: string; displayName: string; role: string };
    };
    expect(meJson.user.email).toBe('operator1@mukleinifi.ug');
    expect(meJson.user.displayName).toBe('Grace Nabirye');

    const patchMeResp = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.sessionToken}`,
      },
      body: JSON.stringify({ displayName: 'Grace N. Namukasa' }),
    });
    expect(patchMeResp.status).toBe(200);
    const patchMeJson = (await patchMeResp.json()) as {
      ok: boolean;
      user: { displayName: string };
    };
    expect(patchMeJson.user.displayName).toBe('Grace N. Namukasa');

    // Create package and generate voucher batch
    const pkgResp = await fetch(`${baseUrl}/api/v1/packages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.sessionToken}`,
      },
      body: JSON.stringify({
        name: '24-Hour Unlimited',
        category: 'daily',
        priceUgx: 2000,
        validityHours: 24,
        downloadMbps: 5,
        uploadMbps: 2,
        simultaneousUse: 2,
      }),
    });
    expect(pkgResp.status).toBe(201);
    const pkgData = (await pkgResp.json()) as { package: { id: string } };

    const batchResp = await fetch(`${baseUrl}/api/v1/vouchers/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.sessionToken}`,
      },
      body: JSON.stringify({
        packageId: pkgData.package.id,
        quantity: 3,
        prefix: 'KLA',
      }),
    });
    expect(batchResp.status).toBe(201);
    const batchData = (await batchResp.json()) as { count: number; vouchers: Array<{ id: string; username: string }> };
    expect(batchData.count).toBe(3);

    // Register MikroTik router with encrypted secret & verify secret is omitted from GET /routers
    const routerResp = await fetch(`${baseUrl}/api/v1/routers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.sessionToken}`,
      },
      body: JSON.stringify({
        name: 'KLA-Core-RB5009',
        host: '10.24.0.15',
        wgIp: '10.24.0.15',
        radiusSecret: 'RadiusSharedSecret#99',
        radiusCoaPort: 3799,
      }),
    });
    expect(routerResp.status).toBe(201);

    const listRoutersResp = await fetch(`${baseUrl}/api/v1/routers`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    const routersJson = (await listRoutersResp.json()) as { items: Array<Record<string, unknown>> };
    expect(routersJson.items.length).toBe(1);
    expect(routersJson.items[0].radius_secret_encrypted).toBeUndefined();

    // Verify dashboard metrics & authenticated jobs endpoint
    const dashResp = await fetch(`${baseUrl}/api/v1/dashboard`, {
      headers: { Authorization: `Bearer ${regData.sessionToken}` },
    });
    expect(dashResp.status).toBe(200);
    const dashJson = (await dashResp.json()) as {
      ok: boolean;
      metrics: { activeVouchers: number; routersTotal: number };
    };
    expect(dashJson.ok).toBe(true);
    expect(dashJson.metrics.activeVouchers).toBe(3);
    expect(dashJson.metrics.routersTotal).toBe(1);

    const unauthJobs = await fetch(`${baseUrl}/api/v1/jobs`);
    expect(unauthJobs.status).toBe(401);

    // Verify SSRF protection on router host validation
    expect(() => validateRouterTargetHost('169.254.169.254')).toThrow();
    expect(() => validateRouterTargetHost('127.0.0.1')).toThrow();
  });
});
