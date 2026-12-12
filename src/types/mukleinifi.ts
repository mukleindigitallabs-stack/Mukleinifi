export type StaffRole = 'Owner' | 'Manager' | 'Cashier' | 'Network Technician';

export type RouterIntegrationMode = 'RouterOS API' | 'FreeRADIUS' | 'Hybrid';
export type RouterStatus = 'Online' | 'Offline' | 'Syncing';
export type VoucherStatus = 'Unused' | 'Active' | 'Disabled' | 'Expired' | 'Revoked';
export type PaymentMethod = 'MTN Mobile Money' | 'Airtel Money' | 'Manual Cash';
export type PaymentStatus = 'Confirmed' | 'Pending' | 'Failed';
export type SubscriptionStatus = 'Active' | 'Trial' | 'Suspended';
export type SubscriptionPlan = 'Starter' | 'Growth' | 'Enterprise';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  ownerName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  currency: 'UGX' | 'KES' | 'USD';
  plan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  monthlyFeeUgx: number;
  routerQuota: number;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: StaffRole;
  status: 'Active' | 'Invited' | 'Suspended';
  lastLoginAt: string;
}

export interface HotspotSite {
  id: string;
  tenantId: string;
  name: string;
  location: string;
  portalTitle: string;
  supportPhone: string;
}

export interface MikroTikRouter {
  id: string;
  tenantId: string;
  siteId: string;
  name: string;
  host: string;
  apiPort: number;
  apiUsername: string;
  credentialEncrypted: boolean;
  integrationMode: RouterIntegrationMode;
  nasIdentifier: string;
  radiusEnabled: boolean;
  identity: string;
  boardName: string;
  rosVersion: string;
  status: RouterStatus;
  cpuLoad: number;
  memoryPct: number;
  uptime: string;
  lastTestedAt: string;
  lastSyncedAt: string;
  syncError: string | null;
  isTestSimulator: boolean;
}

export interface RouterEvent {
  id: string;
  tenantId: string;
  routerId: string;
  routerName: string;
  type: 'Connectivity Test' | 'Voucher Sync' | 'Session Disconnect' | 'RADIUS Accounting' | 'Error';
  message: string;
  latencyMs?: number;
  status: 'Success' | 'Warning' | 'Failed';
  timestamp: string;
}

export interface InternetPackage {
  id: string;
  tenantId: string;
  name: string;
  priceUgx: number;
  downloadMbps: number;
  uploadMbps: number;
  validityHours: number;
  dataLimitMb: number | null; // null = Unlimited
  deviceLimit: number;
  routerProfile: string;
  active: boolean;
}

export interface VoucherBatch {
  id: string;
  tenantId: string;
  name: string;
  packageId: string;
  siteId: string;
  routerId: string;
  count: number;
  prefix: string;
  createdAt: string;
  createdBy: string;
}

export interface Voucher {
  id: string;
  tenantId: string;
  batchId: string;
  code: string;
  password: string;
  packageId: string;
  siteId: string;
  routerId: string;
  status: VoucherStatus;
  syncedToMikrotik: boolean;
  syncedAt: string | null;
  createdAt: string;
  activatedAt: string | null;
  expiresAt: string | null;
  dataUsedMb: number;
  customerPhone: string | null;
  paymentId: string | null;
}

export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  email: string;
  siteId: string;
  macAddresses: string[];
  totalSpentUgx: number;
  totalDataMb: number;
  vouchersCount: number;
  createdAt: string;
  lastSeenAt: string;
}

export interface ActiveSession {
  id: string;
  tenantId: string;
  routerId: string;
  siteId: string;
  voucherCode: string;
  packageId: string;
  customerName: string;
  customerPhone: string;
  ipAddress: string;
  macAddress: string;
  startedAt: string;
  expiresAt: string;
  rxMb: number;
  txMb: number;
  downloadMbps: number;
  uploadMbps: number;
  authMethod: 'RouterOS API' | 'FreeRADIUS';
}

export interface PaymentRecord {
  id: string;
  tenantId: string;
  reference: string;
  method: PaymentMethod;
  amountUgx: number;
  phone: string;
  customerName: string;
  customerId: string | null;
  packageId: string;
  voucherCode: string | null;
  status: PaymentStatus;
  recordedBy: string;
  createdAt: string;
  verifiedAt: string | null;
}

export interface RadiusAccountingLog {
  id: string;
  tenantId: string;
  acctSessionId: string;
  username: string;
  nasIpAddress: string;
  routerName: string;
  statusType: 'Start' | 'Interim-Update' | 'Stop' | 'Access-Accept' | 'Access-Reject';
  sessionTimeSec: number;
  inputOctetsMb: number;
  outputOctetsMb: number;
  terminateCause: string | null;
  timestamp: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface OperatorSessionUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole | 'SuperAdmin';
  tenantId: string;
}

export interface MukleinifiStore {
  tenants: Tenant[];
  staff: StaffMember[];
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  routerEvents: RouterEvent[];
  packages: InternetPackage[];
  voucherBatches: VoucherBatch[];
  vouchers: Voucher[];
  customers: Customer[];
  sessions: ActiveSession[];
  payments: PaymentRecord[];
  radiusLogs: RadiusAccountingLog[];
  auditLogs: AuditLog[];
}
