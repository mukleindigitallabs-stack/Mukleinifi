import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPostgresTestHarness } from './helpers/pg-test-harness.ts';
import { buildRadiusDisconnectPacket, RadiusService } from '../src/backend/radius/radius.service.ts';
import type { SqlExecutor } from '../src/db/index.ts';

describe('FreeRADIUS Authentication, Accounting, Simultaneous-Use & CoA Disconnect', () => {
  let executor: SqlExecutor;
  let cleanup: () => void;
  let radius: RadiusService;

  beforeEach(async () => {
    const harness = await createPostgresTestHarness();
    executor = harness.executor;
    cleanup = harness.cleanup;
    radius = new RadiusService();

    await executor.query(
      `INSERT INTO tenants (id, owner_uid, name, slug, owner_name, email, phone)
       VALUES ('ten_1', 'usr_1', 'Test Hotspot', 'test-hotspot', 'Owner', 'owner@test.ug', '+256772000000')`,
    );
    await executor.query(
      `INSERT INTO packages (
         id, tenant_id, name, category, price_ugx, validity_seconds, duration_limit_seconds,
         data_limit_bytes, download_kbps, upload_kbps, simultaneous_use, radius_group_name
       ) VALUES ('pkg_1', 'ten_1', 'Daily 1GB', 'data', 1500, 86400, 3600, 1073741824, 4096, 2048, 1, 'pkg_pkg_1')`,
    );
    await radius.syncPackageGroup(executor, {
      radiusGroupName: 'pkg_pkg_1',
      downloadKbps: 4096,
      uploadKbps: 2048,
      durationLimitSeconds: 3600,
      dataLimitBytes: 1073741824,
      simultaneousUse: 1,
    });
    await executor.query(
      `INSERT INTO vouchers (
         id, tenant_id, package_id, username, password, purchase_price_ugx, status,
         duration_limit_seconds, data_limit_bytes, download_kbps, upload_kbps, simultaneous_use
       ) VALUES ('vch_1', 'ten_1', 'pkg_1', 'MK-TEST0001', 'secret123', 1500, 'Unused', 3600, 1073741824, 4096, 2048, 1)`,
    );
    await radius.syncVoucherToRadius(executor, {
      username: 'MK-TEST0001',
      password: 'secret123',
      status: 'Unused',
      expiresAt: null,
      durationLimitSeconds: 3600,
      usedSeconds: 0,
      dataLimitBytes: 1073741824,
      usedBytes: 0,
      downloadKbps: 4096,
      uploadKbps: 2048,
      simultaneousUse: 1,
      radiusGroupName: 'pkg_pkg_1',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('returns Access-Accept on valid voucher, rejects wrong password, and enforces Simultaneous-Use + Accounting lifecycle', async () => {
    // 1. Access-Reject on wrong password
    const badAuth = await radius.authorizeRequest(
      { username: 'MK-TEST0001', password: 'wrong', nasIpAddress: '10.24.0.10' },
      executor,
    );
    expect(badAuth.accepted).toBe(false);
    expect(badAuth.reply).toBe('Access-Reject');

    // 2. Access-Accept on valid voucher & activates voucher
    const okAuth = await radius.authorizeRequest(
      { username: 'MK-TEST0001', password: 'secret123', nasIpAddress: '10.24.0.10', callingStationId: 'AA:BB:CC:11:22:33' },
      executor,
    );
    expect(okAuth.accepted).toBe(true);
    expect(okAuth.reply).toBe('Access-Accept');
    expect(okAuth.attributes['Mikrotik-Rate-Limit']).toBe('2048k/4096k');
    expect(okAuth.attributes['Mikrotik-Total-Limit']).toBe(1073741824);

    // 3. Accounting Start opens radacct row
    await radius.processAccountingPacket(
      {
        acctStatusType: 'Start',
        acctSessionId: 'sess-100',
        acctUniqueId: 'uniq-100',
        username: 'MK-TEST0001',
        nasIpAddress: '10.24.0.10',
        framedIpAddress: '10.5.50.10',
      },
      executor,
    );

    // 4. Second device login rejected due to Simultaneous-Use = 1
    const secondDevice = await radius.authorizeRequest(
      { username: 'MK-TEST0001', password: 'secret123', nasIpAddress: '10.24.0.10', callingStationId: 'AA:BB:CC:44:55:66' },
      executor,
    );
    expect(secondDevice.accepted).toBe(false);
    expect(secondDevice.reason).toContain('Simultaneous login limit');

    // 5. Interim-Update exceeding data cap flags disconnect & marks voucher Expired
    const interim = await radius.processAccountingPacket(
      {
        acctStatusType: 'Interim-Update',
        acctSessionId: 'sess-100',
        acctUniqueId: 'uniq-100',
        username: 'MK-TEST0001',
        nasIpAddress: '10.24.0.10',
        acctSessionTime: 1200,
        acctInputOctets: 500_000_000,
        acctOutputOctets: 600_000_000,
      },
      executor,
    );
    expect(interim.shouldDisconnect).toBe(true);
    expect(interim.reason).toBe('Data cap reached');

    // 6. Accounting Stop closes session and subsequent login is rejected as Expired
    await radius.processAccountingPacket(
      {
        acctStatusType: 'Stop',
        acctSessionId: 'sess-100',
        acctUniqueId: 'uniq-100',
        username: 'MK-TEST0001',
        nasIpAddress: '10.24.0.10',
        acctSessionTime: 1200,
        acctInputOctets: 500_000_000,
        acctOutputOctets: 600_000_000,
        acctTerminateCause: 'Session-Timeout',
      },
      executor,
    );

    const expiredAuth = await radius.authorizeRequest(
      { username: 'MK-TEST0001', password: 'secret123', nasIpAddress: '10.24.0.10' },
      executor,
    );
    expect(expiredAuth.accepted).toBe(false);
    expect(expiredAuth.reply).toBe('Access-Reject');
  });

  it('builds valid RFC 5176 UDP 3799 Disconnect-Request packets', async () => {
    const packet = buildRadiusDisconnectPacket({
      identifier: 42,
      secret: 'SuperSecretKey',
      username: 'MK-TEST0001',
      acctSessionId: 'sess-100',
      framedIpAddress: '10.5.50.10',
    });
    expect(packet[0]).toBe(40); // Disconnect-Request
    expect(packet[1]).toBe(42);
    expect(packet.readUInt16BE(2)).toBe(packet.length);

    const dryRun = await radius.sendDisconnectRequest({
      targetHost: '10.24.0.10',
      coaPort: 3799,
      radiusSecret: 'SuperSecretKey',
      username: 'MK-TEST0001',
      acctSessionId: 'sess-100',
      framedIpAddress: '10.5.50.10',
      dryRun: true,
    });
    expect(dryRun.ok).toBe(true);
    expect(dryRun.code).toBe('Disconnect-ACK');
  });
});
