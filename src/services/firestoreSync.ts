import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { isBootstrapSuperAdminEmail } from '../config/superAdmin';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActiveSession,
  AdminRegistryRecord,
  AuditLog,
  Customer,
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  MukleinifiStore,
  PaymentRecord,
  PayoutSettingsRecord,
  RadiusAccountingLog,
  RouterEvent,
  StaffMember,
  Tenant,
  TenantSettings,
  Voucher,
  VoucherBatch,
  WithdrawalRecord,
} from '../types/mukleinifi';

export type SubcollectionName =
  | 'sites'
  | 'routers'
  | 'packages'
  | 'vouchers'
  | 'batches'
  | 'customers'
  | 'sessions'
  | 'payments'
  | 'withdrawals'
  | 'payoutSettings'
  | 'events'
  | 'radiusLogs'
  | 'staff'
  | 'auditLogs';

type RecordTypeMap = {
  sites: 'site';
  routers: 'router';
  packages: 'package';
  vouchers: 'voucher';
  batches: 'batch';
  customers: 'customer';
  sessions: 'session';
  payments: 'payment';
  withdrawals: 'withdrawal';
  payoutSettings: 'payoutSettings';
  events: 'event';
  radiusLogs: 'radius';
  staff: 'staff';
  auditLogs: 'audit';
};

const RECORD_TYPES: RecordTypeMap = {
  sites: 'site',
  routers: 'router',
  packages: 'package',
  vouchers: 'voucher',
  batches: 'batch',
  customers: 'customer',
  sessions: 'session',
  payments: 'payment',
  withdrawals: 'withdrawal',
  payoutSettings: 'payoutSettings',
  events: 'event',
  radiusLogs: 'radius',
  staff: 'staff',
  auditLogs: 'audit',
};

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    });
    return clean as T;
  }
  return value;
}

export function extractPayoutSettingsRecord(settings: TenantSettings): PayoutSettingsRecord {
  return {
    id: 'default',
    primaryWithdrawalPhone: settings.primaryWithdrawalPhone || '',
    primaryWithdrawalName: settings.primaryWithdrawalName || '',
    backupWithdrawalPhone: settings.backupWithdrawalPhone || '',
    backupWithdrawalName: settings.backupWithdrawalName || '',
    bankAccountConfigured: Boolean(settings.bankAccountConfigured),
    bankAccountLabel: settings.bankAccountLabel || '',
    bankName: settings.bankName || '',
    bankAccountNumber: settings.bankAccountNumber || '',
    bankAccountName: settings.bankAccountName || '',
    extendGatewayFeeToCustomers: Boolean(settings.extendGatewayFeeToCustomers),
    allowOnlinePurchases: settings.allowOnlinePurchases !== false,
    mobileMoneyVoucherLength: Number(settings.mobileMoneyVoucherLength) || 8,
    portalDomainSlug: settings.portalDomainSlug || '',
  };
}

export async function checkIsSuperAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrapSuperAdminEmail(user.email, user.emailVerified)) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(
  user: User,
  defaultTenantId: string,
  isSuperAdmin = false,
): Promise<void> {
  const userPath = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email || '',
        displayName: (user.displayName || user.email || 'Operator').slice(0, 120),
        activeTenantId: defaultTenantId,
        role: isSuperAdmin ? 'SuperAdmin' : 'Owner',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      const patch: Record<string, unknown> = {
        displayName: (user.displayName || user.email || 'Operator').slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      if (defaultTenantId && defaultTenantId !== 'pending_setup' && existingData?.activeTenantId !== defaultTenantId) {
        patch.activeTenantId = defaultTenantId;
      }
      if (isSuperAdmin && existingData?.role !== 'SuperAdmin') {
        patch.role = 'SuperAdmin';
      }
      await updateDoc(ref, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchOperatorTenants(user: User, isSuperAdmin = false): Promise<Tenant[]> {
  const path = 'tenants';
  try {
    const q = isSuperAdmin
      ? query(collection(db, 'tenants'), limit(50))
      : query(collection(db, 'tenants'), where('ownerUid', '==', user.uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id,
        ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : undefined,
        name: data.name,
        slug: data.slug,
        ownerName: data.ownerName,
        email: data.email,
        phone: data.phone,
        city: data.city,
        country: data.country,
        currency: data.currency,
        plan: data.plan,
        subscriptionStatus: data.subscriptionStatus,
        monthlyFeeUgx: data.monthlyFeeUgx,
        routerQuota: data.routerQuota,
        createdAt:
          typeof data.createdAt === 'string'
            ? data.createdAt
            : data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
      } as Tenant;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function fetchTenantSubcollection<T>(
  tenantId: string,
  ownerUid: string,
  isSuperAdmin: boolean,
  sub: SubcollectionName,
  maxDocs = 120,
): Promise<T[]> {
  const path = `tenants/${tenantId}/${sub}`;
  try {
    const q = isSuperAdmin
      ? query(collection(db, 'tenants', tenantId, sub), limit(maxDocs))
      : query(
          collection(db, 'tenants', tenantId, sub),
          where('ownerUid', '==', ownerUid),
          limit(maxDocs),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data().payload as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadTenantWorkspaceFromCloud(
  user: User,
  tenant: Tenant,
  ownerUid: string,
  isSuperAdminOverride?: boolean,
): Promise<Partial<MukleinifiStore> & { payoutSettings?: PayoutSettingsRecord | null }> {
  const isSuperAdmin =
    typeof isSuperAdminOverride === 'boolean' ? isSuperAdminOverride : await checkIsSuperAdmin(user);
  const [
    sites,
    routers,
    packages,
    vouchers,
    voucherBatches,
    customers,
    sessions,
    payments,
    withdrawals,
    payoutSettingsList,
    routerEvents,
    radiusLogs,
    staff,
    auditLogs,
  ] = await Promise.all([
    fetchTenantSubcollection<HotspotSite>(tenant.id, ownerUid, isSuperAdmin, 'sites', 30),
    fetchTenantSubcollection<MikroTikRouter>(tenant.id, ownerUid, isSuperAdmin, 'routers', 40),
    fetchTenantSubcollection<InternetPackage>(tenant.id, ownerUid, isSuperAdmin, 'packages', 40),
    fetchTenantSubcollection<Voucher>(tenant.id, ownerUid, isSuperAdmin, 'vouchers', 150),
    fetchTenantSubcollection<VoucherBatch>(tenant.id, ownerUid, isSuperAdmin, 'batches', 30),
    fetchTenantSubcollection<Customer>(tenant.id, ownerUid, isSuperAdmin, 'customers', 80),
    fetchTenantSubcollection<ActiveSession>(tenant.id, ownerUid, isSuperAdmin, 'sessions', 60),
    fetchTenantSubcollection<PaymentRecord>(tenant.id, ownerUid, isSuperAdmin, 'payments', 80),
    fetchTenantSubcollection<WithdrawalRecord>(tenant.id, ownerUid, isSuperAdmin, 'withdrawals', 80),
    fetchTenantSubcollection<PayoutSettingsRecord>(tenant.id, ownerUid, isSuperAdmin, 'payoutSettings', 5),
    fetchTenantSubcollection<RouterEvent>(tenant.id, ownerUid, isSuperAdmin, 'events', 40),
    fetchTenantSubcollection<RadiusAccountingLog>(tenant.id, ownerUid, isSuperAdmin, 'radiusLogs', 40),
    fetchTenantSubcollection<StaffMember>(tenant.id, ownerUid, isSuperAdmin, 'staff', 30),
    fetchTenantSubcollection<AuditLog>(tenant.id, ownerUid, isSuperAdmin, 'auditLogs', 40),
  ]);

  return {
    sites,
    routers,
    packages,
    vouchers,
    voucherBatches,
    customers,
    sessions,
    payments,
    withdrawals,
    payoutSettings: payoutSettingsList[0] || null,
    routerEvents,
    radiusLogs,
    staff,
    auditLogs,
  };
}

export async function saveTenantToCloud(user: User, tenant: Tenant): Promise<void> {
  const path = `tenants/${tenant.id}`;
  try {
    const ref = doc(db, 'tenants', tenant.id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: tenant.name.slice(0, 120),
        slug: tenant.slug.slice(0, 120),
        ownerName: tenant.ownerName.slice(0, 120),
        email: tenant.email.slice(0, 254),
        phone: tenant.phone.slice(0, 40),
        city: tenant.city.slice(0, 80),
        country: tenant.country.slice(0, 80),
        currency: tenant.currency,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: tenant.id,
        ownerUid: tenant.ownerUid || user.uid,
        name: tenant.name.slice(0, 120),
        slug: tenant.slug.slice(0, 120),
        ownerName: tenant.ownerName.slice(0, 120),
        email: tenant.email.slice(0, 254),
        phone: tenant.phone.slice(0, 40),
        city: tenant.city.slice(0, 80),
        country: tenant.country.slice(0, 80),
        currency: tenant.currency,
        plan: tenant.plan,
        subscriptionStatus: tenant.subscriptionStatus,
        monthlyFeeUgx: tenant.monthlyFeeUgx,
        routerQuota: tenant.routerQuota,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTenantSubscriptionInCloud(tenant: Pick<Tenant, 'id' | 'plan' | 'subscriptionStatus' | 'monthlyFeeUgx' | 'routerQuota'>): Promise<void> {
  const path = `tenants/${tenant.id}`;
  try {
    await updateDoc(doc(db, 'tenants', tenant.id), {
      plan: tenant.plan,
      subscriptionStatus: tenant.subscriptionStatus,
      monthlyFeeUgx: tenant.monthlyFeeUgx,
      routerQuota: tenant.routerQuota,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminRegistry(): Promise<AdminRegistryRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        email: typeof data.email === 'string' ? data.email : '',
        label: typeof data.label === 'string' ? data.label : 'SuperAdmin',
        grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : '',
        createdAt:
          typeof data.createdAt === 'string'
            ? data.createdAt
            : data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminRegistryEntry(
  adminUid: string,
  email: string,
  label: string,
  grantedBy: string,
): Promise<void> {
  const cleanUid = adminUid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: email.trim().slice(0, 254),
      label: (label.trim() || 'SuperAdmin').slice(0, 120),
      grantedBy: grantedBy.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminRegistryEntry(adminUid: string): Promise<void> {
  const cleanUid = adminUid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertTenantScopedRecord<T extends { id: string }>(
  user: User,
  tenantId: string,
  sub: SubcollectionName,
  record: T,
  isUpdate = false,
  ownerUid = user.uid,
): Promise<void> {
  const path = `tenants/${tenantId}/${sub}/${record.id}`;
  const cleanRecord = stripUndefinedDeep(record);
  try {
    const ref = doc(db, 'tenants', tenantId, sub, record.id);
    if (isUpdate) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, {
          payload: cleanRecord,
          updatedAt: serverTimestamp(),
        });
        return;
      }
    }
    await setDoc(ref, {
      id: record.id,
      tenantId,
      ownerUid,
      recordType: RECORD_TYPES[sub],
      payload: cleanRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function syncTenantSnapshotToCloud(
  user: User,
  tenant: Tenant,
  store: MukleinifiStore,
): Promise<void> {
  await saveTenantToCloud(user, tenant);
  const path = `tenants/${tenant.id}`;
  try {
    const batch = writeBatch(db);
    const addItems = <T extends { id: string }>(sub: SubcollectionName, items: T[], max = 10) => {
      items
        .filter((item: unknown) => (item as { tenantId?: string }).tenantId === tenant.id)
        .slice(0, max)
        .forEach((item) => {
          const ref = doc(db, 'tenants', tenant.id, sub, item.id);
          batch.set(ref, {
            id: item.id,
            tenantId: tenant.id,
            ownerUid: user.uid,
            recordType: RECORD_TYPES[sub],
            payload: stripUndefinedDeep(item),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
    };

    addItems('sites', store.sites, 5);
    addItems('routers', store.routers, 5);
    addItems('packages', store.packages, 6);
    addItems('vouchers', store.vouchers, 10);
    addItems('customers', store.customers, 5);
    addItems('payments', store.payments, 10);
    addItems('withdrawals', store.withdrawals, 10);
    addItems('staff', store.staff, 5);

    const tenantSetting = store.tenantSettings[tenant.id];
    if (tenantSetting) {
      const payoutPayload = extractPayoutSettingsRecord(tenantSetting);
      const payoutRef = doc(db, 'tenants', tenant.id, 'payoutSettings', payoutPayload.id);
      batch.set(payoutRef, {
        id: payoutPayload.id,
        tenantId: tenant.id,
        ownerUid: user.uid,
        recordType: RECORD_TYPES.payoutSettings,
        payload: stripUndefinedDeep(payoutPayload),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

