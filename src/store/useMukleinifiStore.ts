import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { INITIAL_MUKLEINIFI_STORE } from '../data/seedData';
import { auth, googleProvider } from '../firebase';
import {
  ensureUserProfile,
  fetchOperatorTenants,
  loadTenantWorkspaceFromCloud,
  saveTenantToCloud,
  seedTenantSnapshotToCloud,
  upsertTenantScopedRecord,
} from '../services/firestoreSync';
import type {
  ActiveSession,
  AuditLog,
  Customer,
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  MukleinifiStore,
  OperatorSessionUser,
  PaymentMethod,
  PaymentRecord,
  RadiusAccountingLog,
  RouterEvent,
  RouterIntegrationMode,
  StaffMember,
  StaffRole,
  SubscriptionPlan,
  SubscriptionStatus,
  Tenant,
  Voucher,
  VoucherBatch,
  VoucherStatus,
} from '../types/mukleinifi';
import { generatePin, generateRandomCode } from '../utils/formatters';

const STORAGE_KEY = 'mukleinifi_platform_store_v1';
const AUTH_KEY = 'mukleinifi_operator_session_v1';

function loadStore(): MukleinifiStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_MUKLEINIFI_STORE;
    const parsed = JSON.parse(raw) as MukleinifiStore;
    if (!parsed || !Array.isArray(parsed.tenants)) return INITIAL_MUKLEINIFI_STORE;
    return parsed;
  } catch {
    return INITIAL_MUKLEINIFI_STORE;
  }
}

function loadAuthUser(): OperatorSessionUser {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OperatorSessionUser;
      if (parsed && parsed.tenantId) return parsed;
    }
  } catch {
    // ignore
  }
  return {
    id: 'stf_1',
    name: 'Samuel Mukasa',
    email: 'ops@kampalametro.ug',
    role: 'Owner',
    tenantId: 'ten_kampala_metro',
  };
}

export function useMukleinifiStore() {
  const [store, setStore] = useState<MukleinifiStore>(() => loadStore());
  const [currentUser, setCurrentUser] = useState<OperatorSessionUser>(() => loadAuthUser());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;
    (async () => {
      try {
        setCloudSyncing(true);
        await ensureUserProfile(firebaseUser, currentUser.tenantId);
        const cloudTenants = await fetchOperatorTenants(firebaseUser);
        if (cancelled) return;
        if (cloudTenants.length > 0) {
          const primaryTenant = cloudTenants[0];
          const cloudWorkspace = await loadTenantWorkspaceFromCloud(
            firebaseUser,
            primaryTenant,
            firebaseUser.uid,
          );
          if (cancelled) return;
          setStore((prev) => ({
            ...prev,
            tenants: cloudTenants,
            sites: cloudWorkspace.sites?.length ? cloudWorkspace.sites : prev.sites,
            routers: cloudWorkspace.routers?.length ? cloudWorkspace.routers : prev.routers,
            packages: cloudWorkspace.packages?.length ? cloudWorkspace.packages : prev.packages,
            vouchers: cloudWorkspace.vouchers?.length ? cloudWorkspace.vouchers : prev.vouchers,
            voucherBatches: cloudWorkspace.voucherBatches?.length
              ? cloudWorkspace.voucherBatches
              : prev.voucherBatches,
            customers: cloudWorkspace.customers?.length ? cloudWorkspace.customers : prev.customers,
            sessions: cloudWorkspace.sessions?.length ? cloudWorkspace.sessions : prev.sessions,
            payments: cloudWorkspace.payments?.length ? cloudWorkspace.payments : prev.payments,
            routerEvents: cloudWorkspace.routerEvents?.length
              ? cloudWorkspace.routerEvents
              : prev.routerEvents,
            radiusLogs: cloudWorkspace.radiusLogs?.length ? cloudWorkspace.radiusLogs : prev.radiusLogs,
            staff: cloudWorkspace.staff?.length ? cloudWorkspace.staff : prev.staff,
            auditLogs: cloudWorkspace.auditLogs?.length ? cloudWorkspace.auditLogs : prev.auditLogs,
          }));
          setCurrentUser({
            id: firebaseUser.uid,
            name: firebaseUser.displayName || primaryTenant.ownerName,
            email: firebaseUser.email || primaryTenant.email,
            role:
              firebaseUser.email === 'mukleindigitallabs@gmail.com' && firebaseUser.emailVerified
                ? 'SuperAdmin'
                : 'Owner',
            tenantId: primaryTenant.id,
          });
          setCloudStatus(`Synced ${cloudTenants.length} cloud tenant(s)`);
        } else {
          setCloudStatus('Signed in · ready to sync workspace to Firestore');
        }
      } catch (err) {
        if (!cancelled) {
          setCloudStatus(err instanceof Error ? err.message : 'Cloud sync failed');
        }
      } finally {
        if (!cancelled) setCloudSyncing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota edge cases
    }
  }, [store]);

  useEffect(() => {
    try {
      localStorage.setItem(AUTH_KEY, JSON.stringify(currentUser));
    } catch {
      // ignore
    }
  }, [currentUser]);

  const appendAudit = useCallback((prev: MukleinifiStore, actor: string, action: string, target: string, tenantId: string): AuditLog[] => {
    const entry: AuditLog = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tenantId,
      actor,
      action,
      target,
      timestamp: new Date().toISOString(),
    };
    return [entry, ...prev.auditLogs].slice(0, 100);
  }, []);

  const switchTenant = useCallback((tenantId: string, asSuperAdmin = false) => {
    setStore((prev) => {
      const staffOwner = prev.staff.find((s) => s.tenantId === tenantId) || prev.staff[0];
      const tenant = prev.tenants.find((t) => t.id === tenantId);
      setCurrentUser({
        id: asSuperAdmin ? 'super_admin' : staffOwner?.id || 'op_user',
        name: asSuperAdmin ? 'Muklein Super Admin' : tenant?.ownerName || staffOwner?.name || 'Operator Admin',
        email: asSuperAdmin ? 'mukleindigitallabs@gmail.com' : tenant?.email || 'admin@mukleinifi.ug',
        role: asSuperAdmin ? 'SuperAdmin' : 'Owner',
        tenantId,
      });
      return prev;
    });
  }, []);

  const registerOperatorTenant = useCallback(
    (input: {
      businessName: string;
      ownerName: string;
      email: string;
      phone: string;
      city: string;
      siteName: string;
      plan: SubscriptionPlan;
    }) => {
      const tenantId = `ten_${Date.now().toString(36)}`;
      const siteId = `site_${Date.now().toString(36)}`;
      const staffId = `stf_${Date.now().toString(36)}`;
      const pkgId = `pkg_${Date.now().toString(36)}`;
      const nowIso = new Date().toISOString();

      const planPrices: Record<SubscriptionPlan, { fee: number; quota: number }> = {
        Starter: { fee: 75000, quota: 3 },
        Growth: { fee: 180000, quota: 10 },
        Enterprise: { fee: 350000, quota: 30 },
      };

      const newTenant: Tenant = {
        id: tenantId,
        name: input.businessName.trim(),
        slug: input.businessName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        ownerName: input.ownerName.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        city: input.city.trim() || 'Kampala',
        country: 'Uganda',
        currency: 'UGX',
        plan: input.plan,
        subscriptionStatus: 'Trial',
        monthlyFeeUgx: planPrices[input.plan].fee,
        routerQuota: planPrices[input.plan].quota,
        createdAt: nowIso,
      };

      const newSite: HotspotSite = {
        id: siteId,
        tenantId,
        name: input.siteName.trim() || `${input.city || 'Main'} Hotspot Zone`,
        location: `${input.city || 'Kampala'}, Uganda`,
        portalTitle: `${input.businessName.trim()} Wi-Fi`,
        supportPhone: input.phone.trim(),
      };

      const newStaff: StaffMember = {
        id: staffId,
        tenantId,
        name: input.ownerName.trim(),
        email: input.email.trim(),
        role: 'Owner',
        status: 'Active',
        lastLoginAt: nowIso,
      };

      const starterPkg: InternetPackage = {
        id: pkgId,
        tenantId,
        name: 'Daily Hotspot Pass (24 Hours)',
        priceUgx: 1500,
        downloadMbps: 8,
        uploadMbps: 4,
        validityHours: 24,
        dataLimitMb: null,
        deviceLimit: 1,
        routerProfile: 'mk-8m-24h',
        active: true,
      };

      setStore((prev) => ({
        ...prev,
        tenants: [newTenant, ...prev.tenants],
        sites: [newSite, ...prev.sites],
        staff: [newStaff, ...prev.staff],
        packages: [starterPkg, ...prev.packages],
        auditLogs: appendAudit(prev, input.ownerName, 'Registered new operator tenant', input.businessName, tenantId),
      }));

      setCurrentUser({
        id: staffId,
        name: input.ownerName.trim(),
        email: input.email.trim(),
        role: 'Owner',
        tenantId,
      });

      return newTenant;
    },
    [appendAudit],
  );

  const registerRouter = useCallback(
    (input: {
      tenantId: string;
      siteId: string;
      name: string;
      host: string;
      apiPort: number;
      apiUsername: string;
      integrationMode: RouterIntegrationMode;
      nasIdentifier: string;
      isTestSimulator: boolean;
    }) => {
      const router: MikroTikRouter = {
        id: `rtr_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        siteId: input.siteId,
        name: input.name.trim(),
        host: input.host.trim(),
        apiPort: Number(input.apiPort) || 8728,
        apiUsername: input.apiUsername.trim() || 'mukleinifi-api',
        credentialEncrypted: true,
        integrationMode: input.integrationMode,
        nasIdentifier: input.nasIdentifier.trim() || `nas-${Date.now().toString(36)}`,
        radiusEnabled: input.integrationMode !== 'RouterOS API',
        identity: input.name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-'),
        boardName: 'RB4011iGS+ (Pending Test)',
        rosVersion: 'Pending connectivity test',
        status: 'Offline',
        cpuLoad: 0,
        memoryPct: 0,
        uptime: '—',
        lastTestedAt: '',
        lastSyncedAt: '',
        syncError: null,
        isTestSimulator: input.isTestSimulator,
      };

      setStore((prev) => ({
        ...prev,
        routers: [router, ...prev.routers],
        auditLogs: appendAudit(prev, currentUser.name, 'Registered MikroTik router', `${router.name} (${router.host})`, input.tenantId),
      }));
      return router;
    },
    [appendAudit, currentUser.name],
  );

  const testRouterConnectivity = useCallback(
    async (routerId: string, forceOnline = false) => {
      const target = store.routers.find((r) => r.id === routerId);
      if (!target) return { ok: false, error: 'Router not found' };

      try {
        const resp = await fetch(`/v1/routers/${encodeURIComponent(routerId)}/test`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            host: target.host,
            apiPort: target.apiPort,
            isTestSimulator: target.isTestSimulator,
            identity: target.identity,
            boardName: target.boardName.includes('Pending') ? 'hEX RB750Gr3' : target.boardName,
            rosVersion: target.rosVersion.includes('Pending') ? '7.16.2 (stable)' : target.rosVersion,
            uptime: target.uptime === '—' ? '3d 14h 22m' : target.uptime,
            forceOnline,
          }),
        });
        const data = await resp.json();
        const nowIso = new Date().toISOString();

        setStore((prev) => ({
          ...prev,
          routers: prev.routers.map((r) =>
            r.id === routerId
              ? {
                  ...r,
                  status: data.ok ? 'Online' : 'Offline',
                  identity: data.identity || r.identity,
                  rosVersion: data.rosVersion || r.rosVersion,
                  boardName: data.boardName || r.boardName,
                  cpuLoad: typeof data.cpuLoad === 'number' ? data.cpuLoad : 0,
                  memoryPct: typeof data.memoryPct === 'number' ? data.memoryPct : 0,
                  uptime: data.uptime || (data.ok ? r.uptime : '0m'),
                  lastTestedAt: nowIso,
                  syncError: data.ok ? null : data.error || 'Connectivity test failed',
                }
              : r,
          ),
          routerEvents: [
            {
              id: `evt_${Date.now()}`,
              tenantId: target.tenantId,
              routerId: target.id,
              routerName: target.name,
              type: data.ok ? ('Connectivity Test' as const) : ('Error' as const),
              message: data.ok
                ? `RouterOS API responded in ${data.latencyMs}ms (${data.identity}, ${data.rosVersion})`
                : data.error || 'Connection refused',
              latencyMs: data.latencyMs,
              status: data.ok ? ('Success' as const) : ('Failed' as const),
              timestamp: nowIso,
            } satisfies RouterEvent,
            ...prev.routerEvents,
          ].slice(0, 60),
        }));

        return data;
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
      }
    },
    [store.routers],
  );

  const syncRouterVouchers = useCallback(
    async (routerId: string) => {
      const target = store.routers.find((r) => r.id === routerId);
      if (!target) return { ok: false, syncedCount: 0 };
      const pendingVouchers = store.vouchers.filter(
        (v) => v.routerId === routerId && !v.syncedToMikrotik && v.status !== 'Revoked',
      );
      const codes = pendingVouchers.map((v) => v.code);

      const resp = await fetch(`/v1/routers/${encodeURIComponent(routerId)}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voucherCodes: codes }),
      });
      const data = await resp.json();
      const nowIso = new Date().toISOString();

      setStore((prev) => ({
        ...prev,
        routers: prev.routers.map((r) =>
          r.id === routerId ? { ...r, lastSyncedAt: nowIso, syncError: null } : r,
        ),
        vouchers: prev.vouchers.map((v) =>
          v.routerId === routerId && v.status !== 'Revoked'
            ? { ...v, syncedToMikrotik: true, syncedAt: v.syncedAt || nowIso }
            : v,
        ),
        routerEvents: [
          {
            id: `evt_${Date.now()}`,
            tenantId: target.tenantId,
            routerId: target.id,
            routerName: target.name,
            type: 'Voucher Sync' as const,
            message:
              codes.length > 0
                ? `Synchronized ${codes.length} new vouchers to /ip/hotspot/user`
                : 'Router hotspot user table verified in sync (0 pending)',
            status: 'Success' as const,
            timestamp: nowIso,
          } satisfies RouterEvent,
          ...prev.routerEvents,
        ].slice(0, 60),
        auditLogs: appendAudit(
          prev,
          currentUser.name,
          'Synchronized vouchers to MikroTik',
          `${target.name} (${codes.length} new)`,
          target.tenantId,
        ),
      }));

      return data;
    },
    [appendAudit, currentUser.name, store.routers, store.vouchers],
  );

  const disconnectSession = useCallback(
    (sessionId: string) => {
      const session = store.sessions.find((s) => s.id === sessionId);
      if (!session) return;
      const nowIso = new Date().toISOString();
      const router = store.routers.find((r) => r.id === session.routerId);

      setStore((prev) => ({
        ...prev,
        sessions: prev.sessions.filter((s) => s.id !== sessionId),
        radiusLogs: [
          {
            id: `rad_${Date.now()}`,
            tenantId: session.tenantId,
            acctSessionId: session.id.replace('ses_', ''),
            username: session.voucherCode,
            nasIpAddress: router?.host || '192.168.88.1',
            routerName: router?.name || 'Router',
            statusType: 'Stop' as const,
            sessionTimeSec: Math.max(60, Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000)),
            inputOctetsMb: session.txMb,
            outputOctetsMb: session.rxMb,
            terminateCause: 'Admin-Reset',
            timestamp: nowIso,
          } satisfies RadiusAccountingLog,
          ...prev.radiusLogs,
        ].slice(0, 80),
        routerEvents: [
          {
            id: `evt_${Date.now()}`,
            tenantId: session.tenantId,
            routerId: session.routerId,
            routerName: router?.name || 'MikroTik',
            type: 'Session Disconnect' as const,
            message: `Disconnected ${session.voucherCode} (${session.ipAddress}) by ${currentUser.name}`,
            status: 'Warning' as const,
            timestamp: nowIso,
          } satisfies RouterEvent,
          ...prev.routerEvents,
        ].slice(0, 60),
        auditLogs: appendAudit(prev, currentUser.name, 'Disconnected active session', `${session.voucherCode} · ${session.ipAddress}`, session.tenantId),
      }));
    },
    [appendAudit, currentUser.name, store.routers, store.sessions],
  );

  const createPackage = useCallback(
    (input: Omit<InternetPackage, 'id'>) => {
      const pkg: InternetPackage = {
        ...input,
        id: `pkg_${Date.now().toString(36)}`,
      };
      setStore((prev) => ({
        ...prev,
        packages: [pkg, ...prev.packages],
        auditLogs: appendAudit(prev, currentUser.name, 'Created internet package', `${pkg.name} (UGX ${pkg.priceUgx})`, pkg.tenantId),
      }));
      return pkg;
    },
    [appendAudit, currentUser.name],
  );

  const updatePackage = useCallback(
    (pkgId: string, patch: Partial<InternetPackage>) => {
      setStore((prev) => ({
        ...prev,
        packages: prev.packages.map((p) => (p.id === pkgId ? { ...p, ...patch } : p)),
      }));
    },
    [],
  );

  const deletePackage = useCallback((pkgId: string) => {
    setStore((prev) => ({
      ...prev,
      packages: prev.packages.filter((p) => p.id !== pkgId),
    }));
  }, []);

  const generateVoucherBatch = useCallback(
    (input: {
      tenantId: string;
      batchName: string;
      packageId: string;
      siteId: string;
      routerId: string;
      count: number;
      prefix: string;
      syncImmediately: boolean;
    }) => {
      const qty = Math.min(500, Math.max(1, Math.round(input.count)));
      const nowIso = new Date().toISOString();
      const batchId = `bat_${Date.now().toString(36)}`;
      const existingCodes = new Set(store.vouchers.map((v) => v.code));

      const newVouchers: Voucher[] = [];
      for (let i = 0; i < qty; i += 1) {
        newVouchers.push({
          id: `vch_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`,
          tenantId: input.tenantId,
          batchId,
          code: generateRandomCode(input.prefix || 'MK', existingCodes),
          password: generatePin(4),
          packageId: input.packageId,
          siteId: input.siteId,
          routerId: input.routerId,
          status: 'Unused',
          syncedToMikrotik: input.syncImmediately,
          syncedAt: input.syncImmediately ? nowIso : null,
          createdAt: nowIso,
          activatedAt: null,
          expiresAt: null,
          dataUsedMb: 0,
          customerPhone: null,
          paymentId: null,
        });
      }

      const batch: VoucherBatch = {
        id: batchId,
        tenantId: input.tenantId,
        name: input.batchName.trim() || `${input.prefix.toUpperCase()} Batch (${qty})`,
        packageId: input.packageId,
        siteId: input.siteId,
        routerId: input.routerId,
        count: qty,
        prefix: input.prefix.toUpperCase(),
        createdAt: nowIso,
        createdBy: currentUser.name,
      };

      const router = store.routers.find((r) => r.id === input.routerId);

      setStore((prev) => ({
        ...prev,
        voucherBatches: [batch, ...prev.voucherBatches],
        vouchers: [...newVouchers, ...prev.vouchers],
        routers: input.syncImmediately
          ? prev.routers.map((r) => (r.id === input.routerId ? { ...r, lastSyncedAt: nowIso } : r))
          : prev.routers,
        routerEvents: input.syncImmediately && router
          ? [
              {
                id: `evt_${Date.now()}`,
                tenantId: input.tenantId,
                routerId: router.id,
                routerName: router.name,
                type: 'Voucher Sync' as const,
                message: `Generated & synchronized ${qty} vouchers (${batch.name})`,
                status: 'Success' as const,
                timestamp: nowIso,
              } satisfies RouterEvent,
              ...prev.routerEvents,
            ].slice(0, 60)
          : prev.routerEvents,
        auditLogs: appendAudit(prev, currentUser.name, 'Generated voucher batch', `${qty} vouchers · ${batch.name}`, input.tenantId),
      }));

      return { batch, vouchers: newVouchers };
    },
    [appendAudit, currentUser.name, store.routers, store.vouchers],
  );

  const updateVoucherStatus = useCallback(
    (voucherId: string, nextStatus: VoucherStatus) => {
      const target = store.vouchers.find((v) => v.id === voucherId);
      if (!target) return;
      const nowIso = new Date().toISOString();
      const pkg = store.packages.find((p) => p.id === target.packageId);

      setStore((prev) => ({
        ...prev,
        vouchers: prev.vouchers.map((v) => {
          if (v.id !== voucherId) return v;
          if (nextStatus === 'Active' && !v.activatedAt && pkg) {
            return {
              ...v,
              status: 'Active',
              activatedAt: nowIso,
              expiresAt: new Date(Date.now() + pkg.validityHours * 3_600_000).toISOString(),
            };
          }
          return { ...v, status: nextStatus };
        }),
        sessions:
          nextStatus === 'Disabled' || nextStatus === 'Revoked'
            ? prev.sessions.filter((s) => s.voucherCode !== target.code)
            : prev.sessions,
        auditLogs: appendAudit(prev, currentUser.name, `Updated voucher status to ${nextStatus}`, target.code, target.tenantId),
      }));
    },
    [appendAudit, currentUser.name, store.packages, store.vouchers],
  );

  const registerCustomer = useCallback(
    (input: { tenantId: string; name: string; phone: string; email: string; siteId: string }) => {
      const nowIso = new Date().toISOString();
      const customer: Customer = {
        id: `cus_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email.trim(),
        siteId: input.siteId,
        macAddresses: [],
        totalSpentUgx: 0,
        totalDataMb: 0,
        vouchersCount: 0,
        createdAt: nowIso,
        lastSeenAt: nowIso,
      };
      setStore((prev) => ({
        ...prev,
        customers: [customer, ...prev.customers],
        auditLogs: appendAudit(prev, currentUser.name, 'Registered customer', `${customer.name} (${customer.phone})`, input.tenantId),
      }));
      return customer;
    },
    [appendAudit, currentUser.name],
  );

  const recordPaymentAndLinkVoucher = useCallback(
    async (input: {
      tenantId: string;
      method: PaymentMethod;
      phone: string;
      customerName: string;
      packageId: string;
      siteId: string;
      routerId: string;
      existingVoucherCode?: string;
    }) => {
      const pkg = store.packages.find((p) => p.id === input.packageId);
      if (!pkg) throw new Error('Selected package not found.');

      const nowIso = new Date().toISOString();
      let reference = `CASH-${Math.floor(100000 + Math.random() * 900000)}`;

      if (input.method !== 'Manual Cash') {
        const resp = await fetch('/v1/payments/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            method: input.method,
            phone: input.phone,
            amountUgx: pkg.priceUgx,
            packageId: pkg.id,
          }),
        });
        const resData = await resp.json();
        if (resData.reference) reference = resData.reference;
      }

      const existingCodes = new Set(store.vouchers.map((v) => v.code));
      let voucherCode = input.existingVoucherCode?.trim().toUpperCase() || '';
      let createdVoucher: Voucher | null = null;
      const paymentId = `pay_${Date.now().toString(36)}`;

      if (!voucherCode) {
        voucherCode = generateRandomCode('MKP', existingCodes);
        createdVoucher = {
          id: `vch_${Date.now().toString(36)}`,
          tenantId: input.tenantId,
          batchId: 'bat_direct_sale',
          code: voucherCode,
          password: generatePin(4),
          packageId: pkg.id,
          siteId: input.siteId,
          routerId: input.routerId,
          status: 'Unused',
          syncedToMikrotik: true,
          syncedAt: nowIso,
          createdAt: nowIso,
          activatedAt: null,
          expiresAt: null,
          dataUsedMb: 0,
          customerPhone: input.phone.trim(),
          paymentId,
        };
      }

      const existingCustomer = store.customers.find(
        (c) => c.tenantId === input.tenantId && c.phone.replace(/\s+/g, '') === input.phone.replace(/\s+/g, ''),
      );

      const payment: PaymentRecord = {
        id: paymentId,
        tenantId: input.tenantId,
        reference,
        method: input.method,
        amountUgx: pkg.priceUgx,
        phone: input.phone.trim(),
        customerName: input.customerName.trim() || existingCustomer?.name || 'Hotspot Customer',
        customerId: existingCustomer?.id || null,
        packageId: pkg.id,
        voucherCode,
        status: 'Confirmed',
        recordedBy: input.method === 'Manual Cash' ? currentUser.name : 'Mobile Money Gateway',
        createdAt: nowIso,
        verifiedAt: nowIso,
      };

      setStore((prev) => {
        const updatedCustomers = existingCustomer
          ? prev.customers.map((c) =>
              c.id === existingCustomer.id
                ? {
                    ...c,
                    totalSpentUgx: c.totalSpentUgx + pkg.priceUgx,
                    vouchersCount: c.vouchersCount + 1,
                    lastSeenAt: nowIso,
                  }
                : c,
            )
          : [
              {
                id: `cus_${Date.now().toString(36)}`,
                tenantId: input.tenantId,
                name: input.customerName.trim() || 'Hotspot Customer',
                phone: input.phone.trim(),
                email: '',
                siteId: input.siteId,
                macAddresses: [],
                totalSpentUgx: pkg.priceUgx,
                totalDataMb: 0,
                vouchersCount: 1,
                createdAt: nowIso,
                lastSeenAt: nowIso,
              },
              ...prev.customers,
            ];

        const updatedVouchers = createdVoucher
          ? [createdVoucher, ...prev.vouchers]
          : prev.vouchers.map((v) =>
              v.code === voucherCode && v.tenantId === input.tenantId
                ? { ...v, paymentId, customerPhone: input.phone.trim() }
                : v,
            );

        return {
          ...prev,
          payments: [payment, ...prev.payments],
          vouchers: updatedVouchers,
          customers: updatedCustomers,
          auditLogs: appendAudit(
            prev,
            currentUser.name,
            `Confirmed ${input.method} payment`,
            `${reference} · UGX ${pkg.priceUgx.toLocaleString()} · ${voucherCode}`,
            input.tenantId,
          ),
        };
      });

      return { payment, voucher: createdVoucher, voucherCode };
    },
    [appendAudit, currentUser.name, store.customers, store.packages, store.vouchers],
  );

  const verifyPendingPayment = useCallback(
    (paymentId: string) => {
      const target = store.payments.find((p) => p.id === paymentId);
      if (!target || target.status === 'Confirmed') return;
      const nowIso = new Date().toISOString();
      const existingCodes = new Set(store.vouchers.map((v) => v.code));
      const site = store.sites.find((s) => s.tenantId === target.tenantId);
      const router = store.routers.find((r) => r.tenantId === target.tenantId);

      let voucherCode = target.voucherCode;
      let newVoucher: Voucher | null = null;

      if (!voucherCode && site && router) {
        voucherCode = generateRandomCode('MKM', existingCodes);
        newVoucher = {
          id: `vch_${Date.now().toString(36)}`,
          tenantId: target.tenantId,
          batchId: 'bat_momo_verify',
          code: voucherCode,
          password: generatePin(4),
          packageId: target.packageId,
          siteId: site.id,
          routerId: router.id,
          status: 'Unused',
          syncedToMikrotik: true,
          syncedAt: nowIso,
          createdAt: nowIso,
          activatedAt: null,
          expiresAt: null,
          dataUsedMb: 0,
          customerPhone: target.phone,
          paymentId: target.id,
        };
      }

      setStore((prev) => ({
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? { ...p, status: 'Confirmed', verifiedAt: nowIso, voucherCode: voucherCode || p.voucherCode }
            : p,
        ),
        vouchers: newVoucher ? [newVoucher, ...prev.vouchers] : prev.vouchers,
        auditLogs: appendAudit(prev, currentUser.name, 'Verified pending payment', target.reference, target.tenantId),
      }));
    },
    [appendAudit, currentUser.name, store.payments, store.routers, store.sites, store.vouchers],
  );

  const captivePortalLogin = useCallback(
    (input: { tenantId: string; code: string; password?: string; macAddress?: string }) => {
      const normalizedCode = input.code.trim().toUpperCase();
      const voucher = store.vouchers.find(
        (v) => v.tenantId === input.tenantId && v.code.toUpperCase() === normalizedCode,
      );

      if (!voucher) {
        return { ok: false as const, error: 'Voucher code not found for this hotspot network.' };
      }
      if (input.password && input.password.trim() !== '' && voucher.password !== input.password.trim()) {
        return { ok: false as const, error: 'Invalid voucher PIN / password.' };
      }
      if (voucher.status === 'Revoked' || voucher.status === 'Disabled') {
        return { ok: false as const, error: `This voucher has been ${voucher.status.toLowerCase()} by the operator.` };
      }
      if (!voucher.syncedToMikrotik) {
        return { ok: false as const, error: 'Voucher is not yet synchronized to the MikroTik router.' };
      }

      const pkg = store.packages.find((p) => p.id === voucher.packageId);
      if (!pkg) {
        return { ok: false as const, error: 'Assigned internet package no longer exists.' };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      if (voucher.expiresAt && new Date(voucher.expiresAt).getTime() <= nowMs) {
        setStore((prev) => ({
          ...prev,
          vouchers: prev.vouchers.map((v) => (v.id === voucher.id ? { ...v, status: 'Expired' } : v)),
        }));
        return { ok: false as const, error: 'This voucher validity window has expired.' };
      }

      const activeSessionsForVoucher = store.sessions.filter(
        (s) => s.tenantId === input.tenantId && s.voucherCode === voucher.code,
      );
      if (activeSessionsForVoucher.length >= pkg.deviceLimit) {
        return {
          ok: false as const,
          error: `Device limit reached (${pkg.deviceLimit} active ${pkg.deviceLimit === 1 ? 'device' : 'devices'} allowed).`,
        };
      }

      const activatedAt = voucher.activatedAt || nowIso;
      const expiresAt =
        voucher.expiresAt || new Date(nowMs + pkg.validityHours * 3_600_000).toISOString();

      const router = store.routers.find((r) => r.id === voucher.routerId);
      const mac = input.macAddress || `6C:4B:90:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}`;
      const ip = `172.16.40.${Math.floor(110 + Math.random() * 130)}`;
      const customer = store.customers.find((c) => c.phone === voucher.customerPhone);

      const newSession: ActiveSession = {
        id: `ses_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        routerId: voucher.routerId,
        siteId: voucher.siteId,
        voucherCode: voucher.code,
        packageId: pkg.id,
        customerName: customer?.name || 'Hotspot Guest',
        customerPhone: voucher.customerPhone || 'Voucher User',
        ipAddress: ip,
        macAddress: mac,
        startedAt: nowIso,
        expiresAt,
        rxMb: 12,
        txMb: 3,
        downloadMbps: pkg.downloadMbps,
        uploadMbps: pkg.uploadMbps,
        authMethod: router?.radiusEnabled ? 'FreeRADIUS' : 'RouterOS API',
      };

      const radiusEntry: RadiusAccountingLog = {
        id: `rad_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        acctSessionId: newSession.id.replace('ses_', ''),
        username: voucher.code,
        nasIpAddress: router?.host || '192.168.88.1',
        routerName: router?.name || 'MikroTik Hotspot',
        statusType: 'Access-Accept',
        sessionTimeSec: 0,
        inputOctetsMb: 0,
        outputOctetsMb: 0,
        terminateCause: null,
        timestamp: nowIso,
      };

      setStore((prev) => ({
        ...prev,
        vouchers: prev.vouchers.map((v) =>
          v.id === voucher.id ? { ...v, status: 'Active', activatedAt, expiresAt } : v,
        ),
        sessions: [newSession, ...prev.sessions],
        radiusLogs: [radiusEntry, ...prev.radiusLogs].slice(0, 80),
      }));

      return { ok: true as const, session: newSession, pkg, voucher: { ...voucher, status: 'Active' as const, activatedAt, expiresAt } };
    },
    [store.customers, store.packages, store.routers, store.sessions, store.vouchers],
  );

  const addHotspotSite = useCallback(
    (input: { tenantId: string; name: string; location: string; portalTitle: string; supportPhone: string }) => {
      const site: HotspotSite = {
        id: `site_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        name: input.name.trim(),
        location: input.location.trim(),
        portalTitle: input.portalTitle.trim(),
        supportPhone: input.supportPhone.trim(),
      };
      setStore((prev) => ({
        ...prev,
        sites: [site, ...prev.sites],
        auditLogs: appendAudit(prev, currentUser.name, 'Added hotspot site', site.name, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const addStaffMember = useCallback(
    (input: { tenantId: string; name: string; email: string; role: StaffRole }) => {
      const member: StaffMember = {
        id: `stf_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        name: input.name.trim(),
        email: input.email.trim(),
        role: input.role,
        status: 'Active',
        lastLoginAt: new Date().toISOString(),
      };
      setStore((prev) => ({
        ...prev,
        staff: [member, ...prev.staff],
        auditLogs: appendAudit(prev, currentUser.name, 'Added staff account', `${member.name} (${member.role})`, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const updateTenantSubscription = useCallback(
    (tenantId: string, plan: SubscriptionPlan, subscriptionStatus: SubscriptionStatus) => {
      const planPrices: Record<SubscriptionPlan, { fee: number; quota: number }> = {
        Starter: { fee: 75000, quota: 3 },
        Growth: { fee: 180000, quota: 10 },
        Enterprise: { fee: 350000, quota: 30 },
      };
      setStore((prev) => ({
        ...prev,
        tenants: prev.tenants.map((t) =>
          t.id === tenantId
            ? {
                ...t,
                plan,
                subscriptionStatus,
                monthlyFeeUgx: planPrices[plan].fee,
                routerQuota: planPrices[plan].quota,
              }
            : t,
        ),
        auditLogs: appendAudit(prev, currentUser.name, 'Updated tenant subscription', `${plan} · ${subscriptionStatus}`, tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const resetDemoData = useCallback(() => {
    setStore(INITIAL_MUKLEINIFI_STORE);
    setCurrentUser({
      id: 'stf_1',
      name: 'Samuel Mukasa',
      email: 'ops@kampalametro.ug',
      role: 'Owner',
      tenantId: 'ten_kampala_metro',
    });
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setCloudSyncing(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  const signOutGoogle = useCallback(async () => {
    await signOut(auth);
    setCloudStatus(null);
  }, []);

  const syncActiveTenantToCloud = useCallback(async () => {
    if (!firebaseUser) return;
    const activeTenant =
      store.tenants.find((t) => t.id === currentUser.tenantId) || store.tenants[0];
    if (!activeTenant) return;
    setCloudSyncing(true);
    try {
      await seedTenantSnapshotToCloud(firebaseUser, activeTenant, store);
      setCloudStatus(`Synced "${activeTenant.name}" to Cloud Firestore`);
    } finally {
      setCloudSyncing(false);
    }
  }, [currentUser.tenantId, firebaseUser, store]);

  // Persist individual mutations cleanly when authenticated
  const syncRecordIfSignedIn = useCallback(
    async <T extends { id: string }>(
      tenantId: string,
      sub:
        | 'sites'
        | 'routers'
        | 'packages'
        | 'vouchers'
        | 'batches'
        | 'customers'
        | 'sessions'
        | 'payments'
        | 'events'
        | 'radiusLogs'
        | 'staff'
        | 'auditLogs',
      record: T,
      isUpdate = false,
    ) => {
      if (!firebaseUser) return;
      try {
        await upsertTenantScopedRecord(firebaseUser, tenantId, sub, record, isUpdate);
      } catch {
        // Handled via structured handleFirestoreError logging
      }
    },
    [firebaseUser],
  );

  const registerOperatorTenantWithCloud = useCallback(
    (input: {
      businessName: string;
      ownerName: string;
      email: string;
      phone: string;
      city: string;
      siteName: string;
      plan: SubscriptionPlan;
    }) => {
      const created = registerOperatorTenant(input);
      if (firebaseUser) {
        void saveTenantToCloud(firebaseUser, created);
      }
      return created;
    },
    [firebaseUser, registerOperatorTenant],
  );

  const registerRouterWithCloud = useCallback(
    (input: Parameters<typeof registerRouter>[0]) => {
      const created = registerRouter(input);
      void syncRecordIfSignedIn(input.tenantId, 'routers', created, false);
      return created;
    },
    [registerRouter, syncRecordIfSignedIn],
  );

  const createPackageWithCloud = useCallback(
    (input: Parameters<typeof createPackage>[0]) => {
      const created = createPackage(input);
      void syncRecordIfSignedIn(input.tenantId, 'packages', created, false);
      return created;
    },
    [createPackage, syncRecordIfSignedIn],
  );

  return {
    store,
    currentUser,
    firebaseUser,
    authReady,
    cloudSyncing,
    cloudStatus,
    signInWithGoogle,
    signOutGoogle,
    syncActiveTenantToCloud,
    setCurrentUser,
    switchTenant,
    registerOperatorTenant: registerOperatorTenantWithCloud,
    registerRouter: registerRouterWithCloud,
    testRouterConnectivity,
    syncRouterVouchers,
    disconnectSession,
    createPackage: createPackageWithCloud,
    updatePackage,
    deletePackage,
    generateVoucherBatch,
    updateVoucherStatus,
    registerCustomer,
    recordPaymentAndLinkVoucher,
    verifyPendingPayment,
    captivePortalLogin,
    addHotspotSite,
    addStaffMember,
    updateTenantSubscription,
    resetDemoData,
  };
}
