import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { createDefaultTenantSettings, INITIAL_MUKLEINIFI_STORE } from '../data/seedData';
import { auth, db, googleProvider } from '../firebase';
import { createRouterSetupCommand as createRouterSetupCommandForUser, getRouterLinkStatus as readRouterLinkStatus, revokeRouterSetupLink as revokeRouterSetupLinkForUser } from '../services/routerLink';
import {
  ensureUserProfile,
  fetchOperatorTenants,
  loadTenantWorkspaceFromCloud,
  saveTenantToCloud,
  seedTenantSnapshotToCloud,
  upsertTenantScopedRecord,
} from '../services/firestoreSync';
import type {
  AccessPointDevice,
  AccessRoleDefinition,
  ActiveSession,
  AuditLog,
  BillingDocument,
  BlockedDevice,
  BroadcastCampaign,
  Customer,
  CustomerFeedback,
  CustomerStatus,
  EquipmentAsset,
  ExpenseRecord,
  HotspotSite,
  InternetPackage,
  IpBinding,
  LeadRecord,
  LoadBalancingRule,
  LoyaltyTransaction,
  MikroTikRouter,
  MukleinifiStore,
  OperatorSessionUser,
  OutboundMessage,
  PaymentMethod,
  PaymentRecord,
  PortalAdvertisement,
  PppoeUser,
  RadiusAccountingLog,
  ReferralWithdrawal,
  ReportDownloadRecord,
  RouterEvent,
  RouterIntegrationMode,
  SaccoDestination,
  SaccoInstruction,
  StaffMember,
  StaffRole,
  SubscriptionPayment,
  SubscriptionPlan,
  SubscriptionStatus,
  SupportTicket,
  Tenant,
  TenantSettings,
  Voucher,
  VoucherAgent,
  VoucherBatch,
  VoucherStatus,
  WithdrawalRecord,
} from '../types/mukleinifi';
import { generatePin, generateRandomCode } from '../utils/formatters';

const STORAGE_KEY = 'mukleinifi_platform_store_v1';
const AUTH_KEY = 'mukleinifi_operator_session_v1';

function mergeWithDefaults(parsed: Partial<MukleinifiStore>): MukleinifiStore {
  const mergedTenants = Array.isArray(parsed.tenants) && parsed.tenants.length > 0
    ? parsed.tenants
    : INITIAL_MUKLEINIFI_STORE.tenants;
  const mergedSettings: Record<string, TenantSettings> = {
    ...INITIAL_MUKLEINIFI_STORE.tenantSettings,
    ...(parsed.tenantSettings || {}),
  };
  mergedTenants.forEach((t) => {
    mergedSettings[t.id] = {
      ...createDefaultTenantSettings(t),
      ...(mergedSettings[t.id] || {}),
    };
  });

  return {
    ...INITIAL_MUKLEINIFI_STORE,
    ...parsed,
    tenants: mergedTenants,
    staff: Array.isArray(parsed.staff) ? parsed.staff : INITIAL_MUKLEINIFI_STORE.staff,
    accessRoles: Array.isArray(parsed.accessRoles) ? parsed.accessRoles : INITIAL_MUKLEINIFI_STORE.accessRoles,
    sites: Array.isArray(parsed.sites) ? parsed.sites : INITIAL_MUKLEINIFI_STORE.sites,
    routers: Array.isArray(parsed.routers) ? parsed.routers : INITIAL_MUKLEINIFI_STORE.routers,
    routerEvents: Array.isArray(parsed.routerEvents) ? parsed.routerEvents : INITIAL_MUKLEINIFI_STORE.routerEvents,
    packages: Array.isArray(parsed.packages) ? parsed.packages : INITIAL_MUKLEINIFI_STORE.packages,
    voucherBatches: Array.isArray(parsed.voucherBatches) ? parsed.voucherBatches : INITIAL_MUKLEINIFI_STORE.voucherBatches,
    vouchers: Array.isArray(parsed.vouchers) ? parsed.vouchers : INITIAL_MUKLEINIFI_STORE.vouchers,
    customers: Array.isArray(parsed.customers) ? parsed.customers : INITIAL_MUKLEINIFI_STORE.customers,
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : INITIAL_MUKLEINIFI_STORE.sessions,
    payments: Array.isArray(parsed.payments) ? parsed.payments : INITIAL_MUKLEINIFI_STORE.payments,
    radiusLogs: Array.isArray(parsed.radiusLogs) ? parsed.radiusLogs : INITIAL_MUKLEINIFI_STORE.radiusLogs,
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : INITIAL_MUKLEINIFI_STORE.auditLogs,
    ipBindings: Array.isArray(parsed.ipBindings) ? parsed.ipBindings : INITIAL_MUKLEINIFI_STORE.ipBindings,
    pppoeUsers: Array.isArray(parsed.pppoeUsers)
      ? parsed.pppoeUsers.map((user) => {
          const safeUser = { ...user } as PppoeUser & { password?: string };
          delete safeUser.password;
          return safeUser;
        })
      : INITIAL_MUKLEINIFI_STORE.pppoeUsers,
    blockedDevices: Array.isArray(parsed.blockedDevices) ? parsed.blockedDevices : INITIAL_MUKLEINIFI_STORE.blockedDevices,
    loyaltyTransactions: Array.isArray(parsed.loyaltyTransactions) ? parsed.loyaltyTransactions : INITIAL_MUKLEINIFI_STORE.loyaltyTransactions,
    feedbacks: Array.isArray(parsed.feedbacks) ? parsed.feedbacks : INITIAL_MUKLEINIFI_STORE.feedbacks,
    leads: Array.isArray(parsed.leads) ? parsed.leads : INITIAL_MUKLEINIFI_STORE.leads,
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : INITIAL_MUKLEINIFI_STORE.expenses,
    voucherAgents: Array.isArray(parsed.voucherAgents) ? parsed.voucherAgents : INITIAL_MUKLEINIFI_STORE.voucherAgents,
    withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : INITIAL_MUKLEINIFI_STORE.withdrawals,
    saccoState: parsed.saccoState || INITIAL_MUKLEINIFI_STORE.saccoState,
    referrals: Array.isArray(parsed.referrals) ? parsed.referrals : INITIAL_MUKLEINIFI_STORE.referrals,
    referralWithdrawals: Array.isArray(parsed.referralWithdrawals) ? parsed.referralWithdrawals : INITIAL_MUKLEINIFI_STORE.referralWithdrawals,
    accessPoints: Array.isArray(parsed.accessPoints) ? parsed.accessPoints : INITIAL_MUKLEINIFI_STORE.accessPoints,
    equipment: Array.isArray(parsed.equipment) ? parsed.equipment : INITIAL_MUKLEINIFI_STORE.equipment,
    loadBalancingRules: Array.isArray(parsed.loadBalancingRules) ? parsed.loadBalancingRules : INITIAL_MUKLEINIFI_STORE.loadBalancingRules,
    advertisements: Array.isArray(parsed.advertisements) ? parsed.advertisements : INITIAL_MUKLEINIFI_STORE.advertisements,
    messages: Array.isArray(parsed.messages) ? parsed.messages : INITIAL_MUKLEINIFI_STORE.messages,
    campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : INITIAL_MUKLEINIFI_STORE.campaigns,
    tickets: Array.isArray(parsed.tickets) ? parsed.tickets : INITIAL_MUKLEINIFI_STORE.tickets,
    subscriptionPayments: Array.isArray(parsed.subscriptionPayments) ? parsed.subscriptionPayments : INITIAL_MUKLEINIFI_STORE.subscriptionPayments,
    billingDocuments: Array.isArray(parsed.billingDocuments) ? parsed.billingDocuments : INITIAL_MUKLEINIFI_STORE.billingDocuments,
    reportDownloads: Array.isArray(parsed.reportDownloads) ? parsed.reportDownloads : INITIAL_MUKLEINIFI_STORE.reportDownloads,
    tenantSettings: mergedSettings,
  };
}

function loadStore(): MukleinifiStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_MUKLEINIFI_STORE;
    const parsed = JSON.parse(raw) as Partial<MukleinifiStore>;
    if (!parsed || !Array.isArray(parsed.tenants)) return INITIAL_MUKLEINIFI_STORE;
    return mergeWithDefaults(parsed);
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
          setStore((prev) =>
            mergeWithDefaults({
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
            }),
          );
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

  const appendAudit = useCallback(
    (prev: MukleinifiStore, actor: string, action: string, target: string, tenantId: string): AuditLog[] => {
      const entry: AuditLog = {
        id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tenantId,
        actor,
        action,
        target,
        timestamp: new Date().toISOString(),
      };
      return [entry, ...prev.auditLogs].slice(0, 100);
    },
    [],
  );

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
        trialEndsAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        referralCode: Math.random().toString(36).slice(2, 6).toUpperCase(),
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
        phone: input.phone.trim(),
        role: 'Owner',
        accessRoleId: 'role_admin',
        twoFactorEnabled: false,
        status: 'Active',
        lastLoginAt: nowIso,
      };

      const starterPkg: InternetPackage = {
        id: pkgId,
        tenantId,
        name: '24 hours',
        priceUgx: 1000,
        downloadMbps: 6,
        uploadMbps: 5,
        validityHours: 24,
        dataLimitMb: null,
        deviceLimit: 1,
        routerProfile: 'mk-6m-24h',
        active: true,
        visibility: 'Active',
      };

      setStore((prev) => ({
        ...prev,
        tenants: [newTenant, ...prev.tenants],
        sites: [newSite, ...prev.sites],
        staff: [newStaff, ...prev.staff],
        packages: [starterPkg, ...prev.packages],
        tenantSettings: {
          ...prev.tenantSettings,
          [tenantId]: createDefaultTenantSettings(newTenant),
        },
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
                ? data.simulated
                  ? `RouterOS lab simulator responded in ${data.latencyMs}ms (${data.identity}, ${data.rosVersion})`
                  : `TCP port ${target.apiPort} reachable in ${data.latencyMs}ms; RouterOS authentication was not tested.`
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
        body: JSON.stringify({ voucherCodes: codes, host: target.host, isTestSimulator: target.isTestSimulator }),
      });
      const data = await resp.json().catch(() => ({}));
      const nowIso = new Date().toISOString();

      if (!resp.ok || data.ok !== true) {
        const error = data.message || 'Voucher sync failed.';
        setStore((prev) => ({
          ...prev,
          routers: prev.routers.map((r) => r.id === routerId ? { ...r, syncError: error } : r),
          routerEvents: [{
            id: `evt_${Date.now()}`,
            tenantId: target.tenantId,
            routerId: target.id,
            routerName: target.name,
            type: 'Error' as const,
            message: error,
            status: 'Failed' as const,
            timestamp: nowIso,
          }, ...prev.routerEvents].slice(0, 60),
          auditLogs: appendAudit(prev, currentUser.name, 'Failed voucher sync', `${target.name} · ${error}`, target.tenantId),
        }));
        return { ok: false, syncedCount: 0, error };
      }

      const syncedCodes = new Set(codes);

      setStore((prev) => ({
        ...prev,
        routers: prev.routers.map((r) =>
          r.id === routerId ? { ...r, lastSyncedAt: nowIso, syncError: null } : r,
        ),
        vouchers: prev.vouchers.map((v) =>
          v.routerId === routerId && syncedCodes.has(v.code) && v.status !== 'Revoked'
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

      return { ...data, ok: true, syncedCount: Number(data.syncedCount) || 0 };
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
        visibility: input.visibility || (input.active ? 'Active' : 'Disabled'),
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
      agentId?: string | null;
      saleChannel?: Voucher['saleChannel'];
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
          saleChannel: input.saleChannel || (input.agentId ? 'Walk-in Sales' : 'Available'),
          agentId: input.agentId || null,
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
        agentId: input.agentId || null,
      };

      const router = store.routers.find((r) => r.id === input.routerId);

      setStore((prev) => ({
        ...prev,
        voucherBatches: [batch, ...prev.voucherBatches],
        vouchers: [...newVouchers, ...prev.vouchers],
        voucherAgents: input.agentId
          ? prev.voucherAgents.map((a) =>
              a.id === input.agentId ? { ...a, vouchersAssigned: a.vouchersAssigned + qty } : a,
            )
          : prev.voucherAgents,
        routers: input.syncImmediately
          ? prev.routers.map((r) => (r.id === input.routerId ? { ...r, lastSyncedAt: nowIso } : r))
          : prev.routers,
        routerEvents:
          input.syncImmediately && router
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

  const assignVouchersToAgent = useCallback(
    (voucherIds: string[], agentId: string) => {
      const agent = store.voucherAgents.find((a) => a.id === agentId);
      if (!agent || voucherIds.length === 0) return;
      const idSet = new Set(voucherIds);
      setStore((prev) => ({
        ...prev,
        vouchers: prev.vouchers.map((v) =>
          idSet.has(v.id) ? { ...v, agentId, saleChannel: 'Walk-in Sales' } : v,
        ),
        voucherAgents: prev.voucherAgents.map((a) =>
          a.id === agentId ? { ...a, vouchersAssigned: a.vouchersAssigned + voucherIds.length } : a,
        ),
        auditLogs: appendAudit(
          prev,
          currentUser.name,
          'Bulk-assigned vouchers to agent',
          `${voucherIds.length} vouchers → ${agent.name}`,
          agent.tenantId,
        ),
      }));
    },
    [appendAudit, currentUser.name, store.voucherAgents],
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
              expiresAt: v.expiresAt || new Date(Date.now() + pkg.validityHours * 3_600_000).toISOString(),
            };
          }
          return { ...v, status: nextStatus };
        }),
        sessions:
          nextStatus === 'Disabled' || nextStatus === 'Revoked' || nextStatus === 'Archived'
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
      const settings = store.tenantSettings[input.tenantId];
      const prefix = settings?.customerIdPrefix || 'MK';
      const nextNum = String(store.customers.filter((c) => c.tenantId === input.tenantId).length + 1).padStart(3, '0');
      const customer: Customer = {
        id: `cus_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        usernameCode: `${prefix}${nextNum}`,
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email.trim(),
        siteId: input.siteId,
        status: 'Active',
        macAddresses: [],
        totalSpentUgx: 0,
        totalDataMb: 0,
        vouchersCount: 0,
        loyaltyPoints: 0,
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
    [appendAudit, currentUser.name, store.customers, store.tenantSettings],
  );

  const updateCustomerStatus = useCallback((customerId: string, status: CustomerStatus) => {
    setStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === customerId ? { ...c, status } : c)),
    }));
  }, []);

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
      let paymentStatus: PaymentRecord['status'] = 'Confirmed';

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
        const resData = await resp.json().catch(() => ({}));
        if (!resp.ok || resData.ok !== true) {
          throw new Error(resData.message || 'Unable to initiate mobile-money verification.');
        }
        if (resData.reference) reference = resData.reference;
        paymentStatus = resData.status === 'Confirmed' ? 'Confirmed' : 'Pending';
      }

      const existingCodes = new Set(store.vouchers.map((v) => v.code));
      let voucherCode = input.existingVoucherCode?.trim().toUpperCase() || '';
      let createdVoucher: Voucher | null = null;
      const paymentId = `pay_${Date.now().toString(36)}`;
      const saleChannel: Voucher['saleChannel'] =
        input.method === 'Manual Cash' ? 'Walk-in Sales' : 'Online Sales';

      if (paymentStatus === 'Confirmed' && !voucherCode) {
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
          saleChannel,
          syncedToMikrotik: true,
          syncedAt: nowIso,
          createdAt: nowIso,
          activatedAt: null,
          expiresAt: pkg.billingStartsOn === 'Upon Payment'
            ? new Date(Date.now() + pkg.validityHours * 3_600_000).toISOString()
            : null,
          dataUsedMb: 0,
          customerPhone: input.phone.trim(),
          paymentId,
        };
      }

      const existingCustomer = store.customers.find(
        (c) => c.tenantId === input.tenantId && c.phone.replace(/\s+/g, '') === input.phone.replace(/\s+/g, ''),
      );
      const earnedPoints = Math.max(5, Math.round(pkg.priceUgx / 100));

      const payment: PaymentRecord = {
        id: paymentId,
        tenantId: input.tenantId,
        paymentNumber: `PAY-${Math.random().toString(16).slice(2, 14).toUpperCase()}`,
        userCode: existingCustomer?.usernameCode || 'GUEST',
        reference,
        method: input.method,
        amountUgx: pkg.priceUgx,
        phone: input.phone.trim(),
        customerName: input.customerName.trim() || existingCustomer?.name || 'Hotspot Customer',
        customerId: existingCustomer?.id || null,
        packageId: pkg.id,
        siteId: input.siteId,
        routerId: input.routerId,
        voucherCode: voucherCode || null,
        paymentType: 'Voucher',
        checked: paymentStatus === 'Confirmed',
        status: paymentStatus,
        recordedBy: input.method === 'Manual Cash' ? currentUser.name : 'Pending mobile-money verification',
        createdAt: nowIso,
        verifiedAt: paymentStatus === 'Confirmed' ? nowIso : null,
      };

      setStore((prev) => {
        const updatedCustomers = paymentStatus !== 'Confirmed'
          ? prev.customers
          : existingCustomer
          ? prev.customers.map((c) =>
              c.id === existingCustomer.id
                ? {
                    ...c,
                    status: 'Active' as const,
                    totalSpentUgx: c.totalSpentUgx + pkg.priceUgx,
                    vouchersCount: c.vouchersCount + 1,
                    loyaltyPoints: (c.loyaltyPoints || 0) + earnedPoints,
                    lastSeenAt: nowIso,
                  }
                : c,
            )
          : [
              {
                id: `cus_${Date.now().toString(36)}`,
                tenantId: input.tenantId,
                usernameCode: `MK${String(prev.customers.length + 1).padStart(3, '0')}`,
                name: input.customerName.trim() || 'Hotspot Customer',
                phone: input.phone.trim(),
                email: '',
                siteId: input.siteId,
                status: 'Active' as const,
                macAddresses: [],
                totalSpentUgx: pkg.priceUgx,
                totalDataMb: 0,
                vouchersCount: 1,
                loyaltyPoints: earnedPoints,
                createdAt: nowIso,
                lastSeenAt: nowIso,
              },
              ...prev.customers,
            ];

        const updatedVouchers = paymentStatus !== 'Confirmed'
          ? prev.vouchers
          : createdVoucher
          ? [createdVoucher, ...prev.vouchers]
          : prev.vouchers.map((v) =>
              v.code === voucherCode && v.tenantId === input.tenantId
                ? { ...v, paymentId, customerPhone: input.phone.trim(), saleChannel }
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
            paymentStatus === 'Confirmed' ? `Confirmed ${input.method} payment` : `Started ${input.method} payment verification`,
            `${reference} · UGX ${pkg.priceUgx.toLocaleString()}${voucherCode ? ` · ${voucherCode}` : ''}`,
            input.tenantId,
          ),
        };
      });

      return { payment, voucher: createdVoucher, voucherCode: voucherCode || null };
    },
    [appendAudit, currentUser.name, store.customers, store.packages, store.vouchers],
  );

  const verifyPendingPayment = useCallback(
    (paymentId: string) => {
      const target = store.payments.find((p) => p.id === paymentId);
      if (!target || target.status === 'Confirmed') return;
      const nowIso = new Date().toISOString();
      const pkg = store.packages.find((item) => item.id === target.packageId);
      const existingCodes = new Set(store.vouchers.map((v) => v.code));
      const linkedVoucher = target.voucherCode
        ? store.vouchers.find((v) => v.tenantId === target.tenantId && v.code === target.voucherCode && v.status === 'Unused')
        : undefined;
      const site = store.sites.find((s) => s.id === (linkedVoucher?.siteId || target.siteId))
        || store.sites.find((s) => s.tenantId === target.tenantId);
      const router = store.routers.find((r) => r.id === (linkedVoucher?.routerId || target.routerId))
        || store.routers.find((r) => r.tenantId === target.tenantId);

      let voucherCode = linkedVoucher?.code || '';
      let newVoucher: Voucher | null = null;

      if (!voucherCode) {
        if (!site || !router) return;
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
          saleChannel: 'Online Sales',
          syncedToMikrotik: true,
          syncedAt: nowIso,
          createdAt: nowIso,
          activatedAt: null,
          expiresAt: pkg?.billingStartsOn === 'Upon Payment'
            ? new Date(Date.now() + pkg.validityHours * 3_600_000).toISOString()
            : null,
          dataUsedMb: 0,
          customerPhone: target.phone,
          paymentId: target.id,
        };
      }

      const existingCustomer = store.customers.find(
        (customer) => customer.tenantId === target.tenantId
          && customer.phone.replace(/\s+/g, '') === target.phone.replace(/\s+/g, ''),
      );
      const earnedPoints = pkg ? Math.max(5, Math.round(pkg.priceUgx / 100)) : 0;
      const newCustomerId = !existingCustomer && pkg ? `cus_${Date.now().toString(36)}` : null;
      const customerCode = existingCustomer?.usernameCode
        || (pkg ? `MK${String(store.customers.length + 1).padStart(3, '0')}` : undefined);

      setStore((prev) => ({
        ...prev,
        payments: prev.payments.map((p) =>
          p.id === paymentId
            ? {
                ...p,
                status: 'Confirmed',
                checked: true,
                verifiedAt: nowIso,
                recordedBy: currentUser.name,
                voucherCode,
                customerId: existingCustomer?.id || newCustomerId || p.customerId,
                userCode: customerCode || p.userCode,
              }
            : p,
        ),
        vouchers: newVoucher
          ? [newVoucher, ...prev.vouchers]
          : prev.vouchers.map((voucher) => voucher.id === linkedVoucher?.id
            ? { ...voucher, paymentId: target.id, customerPhone: target.phone, saleChannel: 'Online Sales' }
            : voucher),
        customers: existingCustomer && pkg
          ? prev.customers.map((customer) => customer.id === existingCustomer.id
            ? {
                ...customer,
                status: 'Active',
                totalSpentUgx: customer.totalSpentUgx + target.amountUgx,
                vouchersCount: customer.vouchersCount + 1,
                loyaltyPoints: (customer.loyaltyPoints || 0) + earnedPoints,
                lastSeenAt: nowIso,
              }
            : customer)
          : !existingCustomer && pkg
            ? [{
                id: newCustomerId || `cus_${Date.now().toString(36)}`,
                tenantId: target.tenantId,
                usernameCode: customerCode || `MK${String(prev.customers.length + 1).padStart(3, '0')}`,
                name: target.customerName || 'Hotspot Customer',
                phone: target.phone,
                email: '',
                siteId: site?.id || '',
                status: 'Active' as const,
                macAddresses: [],
                totalSpentUgx: target.amountUgx,
                totalDataMb: 0,
                vouchersCount: 1,
                loyaltyPoints: earnedPoints,
                createdAt: nowIso,
                lastSeenAt: nowIso,
              }, ...prev.customers]
            : prev.customers,
        auditLogs: appendAudit(
          prev,
          currentUser.name,
          'Verified pending payment and issued access',
          `${target.reference} · ${voucherCode}`,
          target.tenantId,
        ),
      }));
    },
    [appendAudit, currentUser.name, store.customers, store.packages, store.payments, store.routers, store.sites, store.vouchers],
  );

  const failPendingPayment = useCallback((paymentId: string) => {
    const target = store.payments.find((payment) => payment.id === paymentId);
    if (!target || target.status !== 'Pending') return;
    setStore((prev) => ({
      ...prev,
      payments: prev.payments.map((payment) => payment.id === paymentId
        ? { ...payment, status: 'Failed', checked: true, recordedBy: currentUser.name }
        : payment),
      auditLogs: appendAudit(prev, currentUser.name, 'Marked pending payment as failed', target.reference, target.tenantId),
    }));
  }, [appendAudit, currentUser.name, store.payments]);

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
      if (voucher.status === 'Revoked' || voucher.status === 'Disabled' || voucher.status === 'Archived') {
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
      const expiresAt = voucher.expiresAt || new Date(nowMs + pkg.validityHours * 3_600_000).toISOString();

      const router = store.routers.find((r) => r.id === voucher.routerId);
      const mac =
        input.macAddress ||
        `6C:4B:90:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}`;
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

  // --- New Domain Module Actions ---
  const createIpBinding = useCallback(
    (input: Omit<IpBinding, 'id' | 'createdAt'>) => {
      const rec: IpBinding = { ...input, id: `ipb_${Date.now().toString(36)}`, createdAt: new Date().toISOString() };
      setStore((prev) => ({
        ...prev,
        ipBindings: [rec, ...prev.ipBindings],
        auditLogs: appendAudit(prev, currentUser.name, 'Created IP binding', `${rec.macAddress} (${rec.type})`, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const deleteIpBinding = useCallback((id: string) => {
    setStore((prev) => ({ ...prev, ipBindings: prev.ipBindings.filter((b) => b.id !== id) }));
  }, []);

  const createPppoeUser = useCallback(
    (input: Omit<PppoeUser, 'id' | 'createdAt' | 'rxMb' | 'txMb' | 'online'>) => {
      const rec: PppoeUser = {
        ...input,
        id: `ppp_${Date.now().toString(36)}`,
        online: false,
        rxMb: 0,
        txMb: 0,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({
        ...prev,
        pppoeUsers: [rec, ...prev.pppoeUsers],
        auditLogs: appendAudit(prev, currentUser.name, 'Created PPPoE user', rec.username, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const updatePppoeUser = useCallback((id: string, patch: Partial<PppoeUser>) => {
    setStore((prev) => ({
      ...prev,
      pppoeUsers: prev.pppoeUsers.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    }));
  }, []);

  const refreshPppoeStatuses = useCallback((tenantId: string) => {
    const nowMs = Date.now();
    setStore((prev) => ({
      ...prev,
      pppoeUsers: prev.pppoeUsers.map((user) => {
        if (user.tenantId !== tenantId || user.status === 'Suspended') return user;
        const recentLog = prev.radiusLogs
          .filter((log) => log.tenantId === tenantId && log.username.toLowerCase() === user.username.toLowerCase())
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];

        if (recentLog) {
          const logAgeMs = nowMs - new Date(recentLog.timestamp).getTime();
          const logShowsOnline = recentLog.statusType === 'Start' || recentLog.statusType === 'Interim-Update';
          return {
            ...user,
            online: logShowsOnline && logAgeMs <= 15 * 60_000 && user.status === 'Active',
            rxMb: recentLog.inputOctetsMb,
            txMb: recentLog.outputOctetsMb,
          };
        }

        if (user.status === 'Active' && user.expiresAt && new Date(user.expiresAt).getTime() <= nowMs) {
          return { ...user, status: 'Expired', online: false };
        }
        return user;
      }),
    }));
  }, []);

  const blockDevice = useCallback(
    (input: Omit<BlockedDevice, 'id' | 'blockedAt' | 'blockedBy'>) => {
      const rec: BlockedDevice = {
        ...input,
        id: `blk_${Date.now().toString(36)}`,
        blockedAt: new Date().toISOString(),
        blockedBy: currentUser.name,
      };
      setStore((prev) => ({
        ...prev,
        blockedDevices: [rec, ...prev.blockedDevices],
        sessions: prev.sessions.filter((s) => s.macAddress.toLowerCase() !== rec.macAddress.toLowerCase()),
        auditLogs: appendAudit(prev, currentUser.name, 'Blocked MAC device', rec.macAddress, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const unblockDevice = useCallback((id: string) => {
    setStore((prev) => ({ ...prev, blockedDevices: prev.blockedDevices.filter((b) => b.id !== id) }));
  }, []);

  const adjustLoyaltyPoints = useCallback(
    (input: { tenantId: string; customerId: string; delta: number; reason: string }) => {
      const cust = store.customers.find((c) => c.id === input.customerId);
      if (!cust) return;
      const nextBalance = Math.max(0, (cust.loyaltyPoints || 0) + input.delta);
      const tx: LoyaltyTransaction = {
        id: `loy_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        customerId: cust.id,
        customerName: cust.name,
        phone: cust.phone,
        pointsDelta: input.delta,
        balanceAfter: nextBalance,
        reason: input.reason,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === cust.id ? { ...c, loyaltyPoints: nextBalance } : c)),
        loyaltyTransactions: [tx, ...prev.loyaltyTransactions],
      }));
    },
    [store.customers],
  );

  const submitFeedback = useCallback((input: Omit<CustomerFeedback, 'id' | 'createdAt' | 'reviewed'>) => {
    const fb: CustomerFeedback = {
      ...input,
      id: `fbk_${Date.now().toString(36)}`,
      reviewed: false,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, feedbacks: [fb, ...prev.feedbacks] }));
  }, []);

  const toggleFeedbackReviewed = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      feedbacks: prev.feedbacks.map((f) => (f.id === id ? { ...f, reviewed: !f.reviewed } : f)),
    }));
  }, []);

  const addLead = useCallback((input: Omit<LeadRecord, 'id' | 'createdAt'>) => {
    const rec: LeadRecord = { ...input, id: `lead_${Date.now().toString(36)}`, createdAt: new Date().toISOString() };
    setStore((prev) => ({ ...prev, leads: [rec, ...prev.leads] }));
  }, []);

  const updateLeadStatus = useCallback((id: string, status: LeadRecord['status']) => {
    setStore((prev) => ({
      ...prev,
      leads: prev.leads.map((l) => (l.id === id ? { ...l, status } : l)),
    }));
  }, []);

  const addExpense = useCallback(
    (input: Omit<ExpenseRecord, 'id' | 'recordedBy'>) => {
      const rec: ExpenseRecord = {
        ...input,
        id: `exp_${Date.now().toString(36)}`,
        recordedBy: currentUser.name,
      };
      setStore((prev) => ({
        ...prev,
        expenses: [rec, ...prev.expenses],
        auditLogs: appendAudit(prev, currentUser.name, 'Recorded expense', `${rec.title} · UGX ${rec.amountUgx}`, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const deleteExpense = useCallback((id: string) => {
    setStore((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }));
  }, []);

  const createVoucherAgent = useCallback(
    (input: { tenantId: string; name: string; phone: string; location: string; commissionPct: number }) => {
      const rec: VoucherAgent = {
        id: `agt_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        location: input.location.trim(),
        pin: generatePin(4),
        commissionPct: input.commissionPct,
        vouchersAssigned: 0,
        vouchersSold: 0,
        amountExpectedUgx: 0,
        amountPaidUgx: 0,
        status: 'Active',
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({ ...prev, voucherAgents: [rec, ...prev.voucherAgents] }));
    },
    [],
  );

  const recordAgentSettlement = useCallback((agentId: string, amountUgx: number) => {
    setStore((prev) => ({
      ...prev,
      voucherAgents: prev.voucherAgents.map((a) =>
        a.id === agentId ? { ...a, amountPaidUgx: a.amountPaidUgx + amountUgx } : a,
      ),
    }));
  }, []);

  const requestWithdrawal = useCallback(
    (input: { tenantId: string; destination: string; channel: WithdrawalRecord['channel']; amountUgx: number }) => {
      const nowIso = new Date().toISOString();
      const rec: WithdrawalRecord = {
        id: `wdr_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        reference: `WDR-${Math.floor(100000 + Math.random() * 900000)}`,
        destination: input.destination,
        channel: input.channel,
        amountUgx: input.amountUgx,
        status: 'Completed',
        requestedAt: nowIso,
        processedAt: nowIso,
      };
      setStore((prev) => ({
        ...prev,
        withdrawals: [rec, ...prev.withdrawals],
        auditLogs: appendAudit(prev, currentUser.name, 'Requested payout withdrawal', `${rec.reference} · UGX ${rec.amountUgx}`, input.tenantId),
      }));
    },
    [appendAudit, currentUser.name],
  );

  const connectSacco = useCallback((saccoName: string, memberNumber: string) => {
    setStore((prev) => ({
      ...prev,
      saccoState: {
        ...prev.saccoState,
        connected: true,
        saccoName,
        memberNumber,
        destinations:
          prev.saccoState.destinations.length > 0
            ? prev.saccoState.destinations
            : [
                {
                  id: 'dest_ord',
                  tenantId: currentUser.tenantId,
                  name: 'Ordinary Savings Account',
                  type: 'Ordinary Savings',
                  targetUgx: 500000,
                  savedUgx: 0,
                },
              ],
      },
    }));
  }, [currentUser.tenantId]);

  const addSaccoInstruction = useCallback((inst: Omit<SaccoInstruction, 'id' | 'createdAt'>) => {
    const rec: SaccoInstruction = { ...inst, id: `sinst_${Date.now().toString(36)}`, createdAt: new Date().toISOString() };
    setStore((prev) => ({
      ...prev,
      saccoState: { ...prev.saccoState, instructions: [rec, ...prev.saccoState.instructions] },
    }));
  }, []);

  const addSaccoDestination = useCallback((dest: Omit<SaccoDestination, 'id' | 'savedUgx'>) => {
    const rec: SaccoDestination = { ...dest, id: `sdest_${Date.now().toString(36)}`, savedUgx: 0 };
    setStore((prev) => ({
      ...prev,
      saccoState: { ...prev.saccoState, destinations: [rec, ...prev.saccoState.destinations] },
    }));
  }, []);

  const transferToSacco = useCallback((destinationId: string, amountUgx: number) => {
    setStore((prev) => {
      const dest = prev.saccoState.destinations.find((d) => d.id === destinationId);
      if (!dest) return prev;
      return {
        ...prev,
        saccoState: {
          ...prev.saccoState,
          destinations: prev.saccoState.destinations.map((d) =>
            d.id === destinationId ? { ...d, savedUgx: d.savedUgx + amountUgx } : d,
          ),
          transfers: [
            {
              id: `stf_${Date.now().toString(36)}`,
              tenantId: dest.tenantId,
              destinationName: dest.name,
              amountUgx,
              status: 'Confirmed',
              createdAt: new Date().toISOString(),
            },
            ...prev.saccoState.transfers,
          ],
        },
      };
    });
  }, []);

  const withdrawReferralEarnings = useCallback((tenantId: string, phone: string, amountUgx: number) => {
    const rec: ReferralWithdrawal = {
      id: `refw_${Date.now().toString(36)}`,
      tenantId,
      reference: `REFW-${Math.floor(10000 + Math.random() * 90000)}`,
      phone,
      amountUgx,
      status: 'Completed',
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, referralWithdrawals: [rec, ...prev.referralWithdrawals] }));
  }, []);

  const addAccessPoint = useCallback((ap: Omit<AccessPointDevice, 'id' | 'lastSeenAt'>) => {
    const rec: AccessPointDevice = { ...ap, id: `ap_${Date.now().toString(36)}`, lastSeenAt: new Date().toISOString() };
    setStore((prev) => ({ ...prev, accessPoints: [rec, ...prev.accessPoints] }));
  }, []);

  const deleteAccessPoint = useCallback((id: string) => {
    setStore((prev) => ({ ...prev, accessPoints: prev.accessPoints.filter((a) => a.id !== id) }));
  }, []);

  const addEquipment = useCallback((item: Omit<EquipmentAsset, 'id'>) => {
    const rec: EquipmentAsset = { ...item, id: `eq_${Date.now().toString(36)}` };
    setStore((prev) => ({ ...prev, equipment: [rec, ...prev.equipment] }));
  }, []);

  const deleteEquipment = useCallback((id: string) => {
    setStore((prev) => ({ ...prev, equipment: prev.equipment.filter((e) => e.id !== id) }));
  }, []);

  const addLoadBalancingRule = useCallback((rule: Omit<LoadBalancingRule, 'id'>) => {
    const rec: LoadBalancingRule = { ...rule, id: `lb_${Date.now().toString(36)}` };
    setStore((prev) => ({ ...prev, loadBalancingRules: [rec, ...prev.loadBalancingRules] }));
  }, []);

  const toggleLoadBalancingRule = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      loadBalancingRules: prev.loadBalancingRules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    }));
  }, []);

  const addAdvertisement = useCallback((ad: Omit<PortalAdvertisement, 'id' | 'impressions' | 'createdAt'>) => {
    const rec: PortalAdvertisement = {
      ...ad,
      id: `ad_${Date.now().toString(36)}`,
      impressions: 0,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, advertisements: [rec, ...prev.advertisements] }));
  }, []);

  const toggleAdvertisement = useCallback((id: string) => {
    setStore((prev) => ({
      ...prev,
      advertisements: prev.advertisements.map((a) => (a.id === id ? { ...a, active: !a.active } : a)),
    }));
  }, []);

  const sendMessage = useCallback((msg: Omit<OutboundMessage, 'id' | 'status' | 'sentAt'>) => {
    const rec: OutboundMessage = {
      ...msg,
      id: `msg_${Date.now().toString(36)}`,
      status: 'Delivered',
      sentAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, messages: [rec, ...prev.messages] }));
  }, []);

  const createCampaign = useCallback((camp: Omit<BroadcastCampaign, 'id' | 'createdAt'>) => {
    const rec: BroadcastCampaign = {
      ...camp,
      id: `cmp_${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, campaigns: [rec, ...prev.campaigns] }));
  }, []);

  const createTicket = useCallback((t: Omit<SupportTicket, 'id' | 'ticketNo' | 'createdAt' | 'status'>) => {
    const rec: SupportTicket = {
      ...t,
      id: `tkt_${Date.now().toString(36)}`,
      ticketNo: `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'Open',
      createdAt: new Date().toISOString(),
    };
    setStore((prev) => ({ ...prev, tickets: [rec, ...prev.tickets] }));
  }, []);

  const updateTicketStatus = useCallback((id: string, status: SupportTicket['status']) => {
    setStore((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) => (t.id === id ? { ...t, status } : t)),
    }));
  }, []);

  const paySubscription = useCallback(
    (input: { tenantId: string; method: PaymentMethod; amountUgx: number; plan: SubscriptionPlan }) => {
      const nowIso = new Date().toISOString();
      const ref = `SUB-${Math.floor(100000 + Math.random() * 900000)}`;
      const payment: SubscriptionPayment = {
        id: `subp_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        reference: ref,
        method: input.method,
        amountUgx: input.amountUgx,
        plan: input.plan,
        status: 'Confirmed',
        paidAt: nowIso,
      };
      const doc: BillingDocument = {
        id: `doc_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        docNumber: `INV-${Math.floor(10000 + Math.random() * 90000)}`,
        type: 'Receipt',
        description: `Mukleinifi ${input.plan} Monthly Subscription (${ref})`,
        amountUgx: input.amountUgx,
        status: 'Paid',
        issuedAt: nowIso,
      };
      setStore((prev) => ({
        ...prev,
        subscriptionPayments: [payment, ...prev.subscriptionPayments],
        billingDocuments: [doc, ...prev.billingDocuments],
        tenants: prev.tenants.map((t) =>
          t.id === input.tenantId ? { ...t, plan: input.plan, subscriptionStatus: 'Active' } : t,
        ),
      }));
    },
    [],
  );

  const logReportDownload = useCallback(
    (input: { tenantId: string; reportTitle: string; format: 'CSV' | 'Excel'; periodLabel: string }) => {
      const rec: ReportDownloadRecord = {
        id: `rep_${Date.now().toString(36)}`,
        ...input,
        downloadedBy: currentUser.name,
        downloadedAt: new Date().toISOString(),
      };
      setStore((prev) => ({ ...prev, reportDownloads: [rec, ...prev.reportDownloads].slice(0, 50) }));
    },
    [currentUser.name],
  );

  const updateTenantSettings = useCallback((tenantId: string, patch: Partial<TenantSettings>) => {
    setStore((prev) => {
      const tenant = prev.tenants.find((t) => t.id === tenantId);
      const existing = prev.tenantSettings[tenantId] || (tenant ? createDefaultTenantSettings(tenant) : undefined);
      if (!existing) return prev;
      return {
        ...prev,
        tenants:
          patch.businessName || patch.portalDomainSlug
            ? prev.tenants.map((t) =>
                t.id === tenantId
                  ? {
                      ...t,
                      name: patch.businessName ? patch.businessName : t.name,
                      slug: patch.portalDomainSlug ? patch.portalDomainSlug : t.slug,
                    }
                  : t,
              )
            : prev.tenants,
        tenantSettings: {
          ...prev.tenantSettings,
          [tenantId]: { ...existing, ...patch },
        },
      };
    });
  }, []);

  const updateAccessRolePermissions = useCallback((roleId: string, permissions: string[]) => {
    setStore((prev) => ({
      ...prev,
      accessRoles: prev.accessRoles.map((r) => (r.id === roleId && !r.isSystem ? { ...r, permissions } : r)),
    }));
  }, []);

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
    (input: { tenantId: string; name: string; email: string; phone?: string; role: StaffRole; accessRoleId?: string }) => {
      const member: StaffMember = {
        id: `stf_${Date.now().toString(36)}`,
        tenantId: input.tenantId,
        name: input.name.trim(),
        email: input.email.trim(),
        phone: input.phone?.trim() || '',
        role: input.role,
        accessRoleId: input.accessRoleId || 'role_support',
        twoFactorEnabled: false,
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

  const updateStaffMember = useCallback(
    (staffId: string, patch: Partial<StaffMember>) => {
      setStore((prev) => {
        const target = prev.staff.find((s) => s.id === staffId);
        return {
          ...prev,
          staff: prev.staff.map((s) => (s.id === staffId ? { ...s, ...patch } : s)),
          auditLogs: target
            ? appendAudit(prev, currentUser.name, 'Updated staff member', target.name, target.tenantId)
            : prev.auditLogs,
        };
      });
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
    const activeTenant = store.tenants.find((t) => t.id === currentUser.tenantId) || store.tenants[0];
    if (!activeTenant) return;
    setCloudSyncing(true);
    try {
      await seedTenantSnapshotToCloud(firebaseUser, activeTenant, store);
      setCloudStatus(`Synced "${activeTenant.name}" to Cloud Firestore`);
    } finally {
      setCloudSyncing(false);
    }
  }, [currentUser.tenantId, firebaseUser, store]);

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
    async (input: Parameters<typeof registerRouter>[0]) => {
      const created = registerRouter(input);
      if (firebaseUser) {
        const tenantSnapshot = await getDoc(doc(db, 'tenants', input.tenantId));
        const tenantOwnerUid = tenantSnapshot.data()?.ownerUid;
        if (!tenantSnapshot.exists() || typeof tenantOwnerUid !== 'string') {
          throw new Error('The router tenant is not available in Firestore. Sync the tenant workspace and try again.');
        }
        await upsertTenantScopedRecord(firebaseUser, input.tenantId, 'routers', created, false, tenantOwnerUid);
      }
      return created;
    },
    [firebaseUser, registerRouter],
  );

  const createRouterSetupLink = useCallback(
    (router: MikroTikRouter) => createRouterSetupCommandForUser(firebaseUser, router),
    [firebaseUser],
  );

  const getRouterSetupStatus = useCallback(
    (tenantId: string, routerId: string) => readRouterLinkStatus(firebaseUser, tenantId, routerId),
    [firebaseUser],
  );

  const revokeRouterSetupLink = useCallback(
    (tenantId: string, routerId: string) => revokeRouterSetupLinkForUser(firebaseUser, tenantId, routerId),
    [firebaseUser],
  );

  const markRouterLinked = useCallback((routerId: string, linkedAt: string | null) => {
    const target = store.routers.find((router) => router.id === routerId);
    if (!target || (target.linkedAt || null) === linkedAt) return;
    const updatedRouter: MikroTikRouter = { ...target };
    if (linkedAt) updatedRouter.linkedAt = linkedAt;
    else delete updatedRouter.linkedAt;
    setStore((prev) => ({
      ...prev,
      routers: prev.routers.map((router) => router.id === routerId ? updatedRouter : router),
    }));
    if (firebaseUser) {
      void upsertTenantScopedRecord(firebaseUser, target.tenantId, 'routers', updatedRouter, true).catch(() => undefined);
    }
  }, [firebaseUser, store.routers]);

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
    createRouterSetupLink,
    getRouterSetupStatus,
    revokeRouterSetupLink,
    markRouterLinked,
    testRouterConnectivity,
    syncRouterVouchers,
    disconnectSession,
    createPackage: createPackageWithCloud,
    updatePackage,
    deletePackage,
    generateVoucherBatch,
    assignVouchersToAgent,
    updateVoucherStatus,
    registerCustomer,
    updateCustomerStatus,
    recordPaymentAndLinkVoucher,
    verifyPendingPayment,
    failPendingPayment,
    captivePortalLogin,
    createIpBinding,
    deleteIpBinding,
    createPppoeUser,
    updatePppoeUser,
    refreshPppoeStatuses,
    blockDevice,
    unblockDevice,
    adjustLoyaltyPoints,
    submitFeedback,
    toggleFeedbackReviewed,
    addLead,
    updateLeadStatus,
    addExpense,
    deleteExpense,
    createVoucherAgent,
    recordAgentSettlement,
    requestWithdrawal,
    connectSacco,
    addSaccoInstruction,
    addSaccoDestination,
    transferToSacco,
    withdrawReferralEarnings,
    addAccessPoint,
    deleteAccessPoint,
    addEquipment,
    deleteEquipment,
    addLoadBalancingRule,
    toggleLoadBalancingRule,
    addAdvertisement,
    toggleAdvertisement,
    sendMessage,
    createCampaign,
    createTicket,
    updateTicketStatus,
    paySubscription,
    logReportDownload,
    updateTenantSettings,
    updateAccessRolePermissions,
    addHotspotSite,
    addStaffMember,
    updateStaffMember,
    updateTenantSubscription,
    resetDemoData,
  };
}
