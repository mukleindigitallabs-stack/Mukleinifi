export type StaffRole = 'Owner' | 'Manager' | 'Cashier' | 'Network Technician' | 'Customer Support' | 'Finance & Sales';

export type RouterIntegrationMode = 'RouterOS API' | 'FreeRADIUS' | 'Hybrid';
export type RouterStatus = 'Online' | 'Offline' | 'Syncing';
export type VoucherStatus = 'Unused' | 'Active' | 'Disabled' | 'Expired' | 'Revoked' | 'Archived';
export type VoucherChannel = 'Available' | 'Online Sales' | 'Walk-in Sales' | 'Free Trial';
export type PaymentMethod = 'MTN Mobile Money' | 'Airtel Money' | 'Manual Cash';
export type PaymentStatus = 'Confirmed' | 'Pending' | 'Failed';
export type SubscriptionStatus = 'Active' | 'Trial' | 'Suspended';
export type SubscriptionPlan = 'Starter' | 'Growth' | 'Enterprise';
export type CustomerStatus = 'Active' | 'Expired' | 'Suspended';
export type PackageVisibility = 'Active' | 'Hidden' | 'Disabled' | 'Free Trial';
export type PortalTemplateId =
  | 'default'
  | 'dark'
  | 'midnight-gold'
  | 'ocean-blue'
  | 'sunset'
  | 'forest'
  | 'royal-purple'
  | 'ruby-rose';

export interface Tenant {
  id: string;
  ownerUid?: string;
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
  trialEndsAt?: string;
  referralCode?: string;
}

export interface AdminRegistryRecord {
  uid: string;
  email: string;
  label: string;
  grantedBy: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRole;
  accessRoleId?: string;
  twoFactorEnabled?: boolean;
  status: 'Active' | 'Invited' | 'Suspended';
  lastLoginAt: string;
}

export interface AccessRoleDefinition {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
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
  linkedAt?: string;
  syncError: string | null;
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
  billingStartsOn?: 'Upon Payment' | 'Upon First Use';
  agentCommission?: number;
  agentCommissionType?: 'Fixed Amount' | 'Percentage';
  routerProfile: string;
  active: boolean;
  visibility?: PackageVisibility;
  isFreeTrial?: boolean;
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
  agentId?: string | null;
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
  saleChannel?: VoucherChannel;
  agentId?: string | null;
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
  usernameCode?: string;
  name: string;
  phone: string;
  email: string;
  siteId: string;
  status?: CustomerStatus;
  macAddresses: string[];
  totalSpentUgx: number;
  totalDataMb: number;
  vouchersCount: number;
  loyaltyPoints?: number;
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
  paymentNumber?: string;
  userCode?: string;
  reference: string;
  method: PaymentMethod;
  amountUgx: number;
  phone: string;
  customerName: string;
  customerId: string | null;
  packageId: string;
  siteId?: string;
  routerId?: string;
  voucherCode: string | null;
  paymentType?: 'Voucher' | 'PPPoE' | 'Agent Batch';
  checked?: boolean;
  status: PaymentStatus;
  provider?: string | null;
  externalTransactionId?: string | null;
  statusMessage?: string | null;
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

export interface IpBinding {
  id: string;
  tenantId: string;
  routerId: string;
  macAddress: string;
  address: string;
  toAddress: string;
  type: 'bypassed' | 'blocked' | 'regular';
  comment: string;
  status: 'Active' | 'Expired';
  expiresAt: string | null;
  createdAt: string;
}

export interface PppoeUser {
  id: string;
  tenantId: string;
  username: string;
  fullName: string;
  phone: string;
  packageId: string;
  routerId: string;
  staticIp: string;
  status: 'Active' | 'Pending Registration' | 'Expired' | 'Suspended';
  online: boolean;
  rxMb: number;
  txMb: number;
  expiresAt: string;
  createdAt: string;
}

export interface BlockedDevice {
  id: string;
  tenantId: string;
  macAddress: string;
  deviceLabel: string;
  customerPhone: string;
  routerId: string;
  reason: string;
  blockedAt: string;
  blockedBy: string;
}

export interface LoyaltyTransaction {
  id: string;
  tenantId: string;
  customerId: string;
  customerName: string;
  phone: string;
  pointsDelta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface CustomerFeedback {
  id: string;
  tenantId: string;
  siteId: string;
  customerName: string;
  phone: string;
  rating: number; // 1..5
  comment: string;
  reviewed: boolean;
  createdAt: string;
}

export interface LeadRecord {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  siteId: string;
  source: 'Captive Portal' | 'Free Trial' | 'Walk-in' | 'WhatsApp';
  status: 'New' | 'Free Trial' | 'Contacted' | 'Converted' | 'Lost';
  notes: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  tenantId: string;
  title: string;
  category: 'Upstream Bandwidth' | 'Site Rent' | 'Power & Solar' | 'Equipment & Maintenance' | 'Staff & Operations';
  amountUgx: number;
  paidAt: string;
  recordedBy: string;
  notes: string;
}

export interface VoucherAgent {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  location: string;
  pin: string;
  commissionPct: number;
  vouchersAssigned: number;
  vouchersSold: number;
  amountExpectedUgx: number;
  amountPaidUgx: number;
  status: 'Active' | 'Paused';
  createdAt: string;
}

export interface WithdrawalRecord {
  id: string;
  tenantId: string;
  reference: string;
  destination: string;
  channel: 'MTN Mobile Money' | 'Airtel Money' | 'Bank Transfer';
  amountUgx: number;
  status: 'Completed' | 'Pending' | 'Failed';
  provider?: string | null;
  externalTransactionId?: string | null;
  statusMessage?: string | null;
  feeUgx?: number;
  requestedAt: string;
  processedAt: string | null;
}

export interface PayoutSettingsRecord {
  id: string;
  primaryWithdrawalPhone: string;
  primaryWithdrawalName?: string;
  backupWithdrawalPhone: string;
  backupWithdrawalName?: string;
  bankAccountConfigured: boolean;
  bankAccountLabel: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  extendGatewayFeeToCustomers: boolean;
  allowOnlinePurchases: boolean;
  mobileMoneyVoucherLength: number;
  portalDomainSlug: string;
}

export interface SaccoInstruction {
  id: string;
  tenantId: string;
  destinationName: string;
  frequency: 'Daily' | 'Weekly' | 'Monthly';
  percentageOrAmount: string;
  active: boolean;
  createdAt: string;
}

export interface SaccoDestination {
  id: string;
  tenantId: string;
  name: string;
  type: 'Ordinary Savings' | 'Custom Goal' | 'Annual Goal';
  targetUgx: number;
  savedUgx: number;
}

export interface SaccoTransfer {
  id: string;
  tenantId: string;
  destinationName: string;
  amountUgx: number;
  status: 'Confirmed' | 'Pending';
  createdAt: string;
}

export interface SaccoAccountState {
  connected: boolean;
  saccoName: string;
  memberNumber: string;
  instructions: SaccoInstruction[];
  destinations: SaccoDestination[];
  transfers: SaccoTransfer[];
}

export interface ReferralEntry {
  id: string;
  tenantId: string;
  referredBusinessName: string;
  status: 'Active' | 'Trial';
  commissionEarnedUgx: number;
  joinedAt: string;
}

export interface ReferralWithdrawal {
  id: string;
  tenantId: string;
  reference: string;
  phone: string;
  amountUgx: number;
  status: 'Completed' | 'Pending';
  createdAt: string;
}

export interface AccessPointDevice {
  id: string;
  tenantId: string;
  routerId: string;
  siteId: string;
  name: string;
  macAddress: string;
  ipAddress: string;
  vendorModel: string;
  clientsCount: number;
  status: 'Online' | 'Offline';
  lastSeenAt: string;
}

export interface EquipmentAsset {
  id: string;
  tenantId: string;
  siteId: string;
  name: string;
  category: 'Router' | 'Access Point' | 'PoE Switch' | 'Antenna / Mast' | 'Solar & Battery' | 'Fiber ONT';
  serialNumber: string;
  costUgx: number;
  condition: 'Operational' | 'Maintenance' | 'Spare';
  purchasedAt: string;
}

export interface LoadBalancingRule {
  id: string;
  tenantId: string;
  routerId: string;
  name: string;
  method: 'PCC (Per Connection Classifier)' | 'NTH' | 'Active/Backup Failover';
  wan1Interface: string;
  wan1Weight: number;
  wan2Interface: string;
  wan2Weight: number;
  checkIp: string;
  enabled: boolean;
}

export interface PortalAdvertisement {
  id: string;
  tenantId: string;
  title: string;
  mediaType: 'Image' | 'Video';
  headline: string;
  targetUrl: string;
  durationSec: number;
  impressions: number;
  active: boolean;
  createdAt: string;
}

export interface OutboundMessage {
  id: string;
  tenantId: string;
  recipient: string;
  phone: string;
  channel: 'SMS' | 'WhatsApp';
  body: string;
  status: 'Delivered' | 'Queued' | 'Failed';
  sentAt: string;
}

export interface BroadcastCampaign {
  id: string;
  tenantId: string;
  name: string;
  channel: 'SMS' | 'WhatsApp';
  audience: 'All Customers' | 'Active Users' | 'Expired Users' | 'Leads';
  message: string;
  recipientsCount: number;
  status: 'Sent' | 'Scheduled' | 'Draft';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  tenantId: string;
  ticketNo: string;
  subject: string;
  customerName: string;
  phone: string;
  category: 'Voucher & Login' | 'Mobile Money' | 'Slow Speed' | 'Router / Link Down';
  priority: 'Low' | 'Normal' | 'High';
  status: 'Open' | 'In Progress' | 'Resolved';
  createdAt: string;
}

export interface SubscriptionPayment {
  id: string;
  tenantId: string;
  reference: string;
  method: PaymentMethod;
  amountUgx: number;
  plan: SubscriptionPlan;
  status: 'Confirmed' | 'Pending';
  paidAt: string;
}

export interface BillingDocument {
  id: string;
  tenantId: string;
  docNumber: string;
  type: 'Invoice' | 'Receipt';
  description: string;
  amountUgx: number;
  status: 'Paid' | 'Due';
  issuedAt: string;
}

export interface ReportDownloadRecord {
  id: string;
  tenantId: string;
  reportTitle: string;
  format: 'CSV' | 'Excel';
  periodLabel: string;
  downloadedBy: string;
  downloadedAt: string;
}

export interface TenantSettings {
  tenantId: string;
  // General
  logoDataUrl?: string | null;
  businessName: string;
  brandColor: string;
  supportPhonePrimary: string;
  supportPhoneSecondary: string;
  whatsappSupportPhone: string;
  supportEmail: string;
  // Hotspot
  customerIdPrefix: string;
  mobileMoneyVoucherLength: number;
  printedVoucherLength: number;
  printedVoucherFormat: 'Alphanumeric (A-Z, 0-9)' | 'Numeric (0-9)' | 'Readable Uppercase';
  voucherGenerationStyle: 'Voucher Studio (new) — pick a print design' | 'Classic Thermal Roll';
  voucherCodePrefix: string;
  pruneInactiveDays: number;
  autoReconnectMethod: 'MAC-Cookie (Recommended)' | 'IP Binding';
  deviceRememberDays: number;
  extendGatewayFeeToCustomers: boolean;
  enableAgentPortal: boolean;
  enableAgentReselling: boolean;
  sellVouchersBySms: boolean;
  smsVoucherKeyword?: string;
  enablePppoeSelfRegistration: boolean;
  blockTethering: boolean;
  tetheringAction: 'Block Connection' | 'Log Only' | 'Throttle Speed';
  // Captive Portal
  portalTemplate: PortalTemplateId;
  portalPrimaryColor: string;
  portalSecondaryColor: string;
  portalLogoSizePx?: number | null;
  portalFont: 'Plus Jakarta Sans' | 'DM Sans' | 'Work Sans' | 'Inter';
  portalLanguage: 'English' | 'Luganda' | 'Swahili' | 'Runyankole';
  portalBackgroundDataUrl?: string | null;
  ispVerificationStatus?: 'Unverified' | 'Pending' | 'Verified';
  showVerifiedAttribution?: boolean;
  showCheckUsageButton: boolean;
  showPackages: boolean;
  allowOnlinePurchases: boolean;
  showFindVoucherButton: boolean;
  showDeviceLimits: boolean;
  showPackageTime: boolean;
  showDeviceMac: boolean;
  buyForOtherDevice: boolean;
  showFeedbackButton: boolean;
  redirectUrlAfterLogin: string;
  phoneCollectionMode: 'Off' | 'Optional' | 'Required';
  physicalVoucherLocations: string;
  enableAdvertisements: boolean;
  autoplayVideos: boolean;
  loopAdvertisements: boolean;
  adImageDurationSec: number;
  adMaxImageMb: number;
  adMaxVideoMb: number;
  enableFreeTrial: boolean;
  showTrialWhenPackagesHidden: boolean;
  freeTrialButtonText: string;
  trialsPerDevice: number;
  freeTrialMode: 'One click' | 'OTP SMS';
  freeTrialPosition: 'Bottom' | 'Top' | 'Both';
  allowTrialCooldown: boolean;
  permanentBlockMessage: string;
  // Domain
  portalDomainSlug: string;
  // Loyalty
  enableLoyaltyProgramme: boolean;
  requirePinCheckPoints: boolean;
  requirePinRedeemRewards: boolean;
  // SMS
  smsEnabled: boolean;
  smsGateway: 'Mambo SMS (Uganda)' | 'UgaText' | "Africa's Talking" | 'JulySMS';
  ugatextAccount: string;
  ugatextClientId?: string;
  ugatextClientSecret?: string;
  ugatextSenderId: string;
  ugatextWebhookSecret?: string;
  ugatextCredentialsSaved?: boolean;
  mamboApiKey?: string;
  mamboSenderId: string;
  julysmsApiKey?: string;
  julysmsSenderId?: string;
  atUsername?: string;
  atApiKey?: string;
  atSenderId?: string;
  // WhatsApp
  whatsappEnabled: boolean;
  // Notifications
  notifyMikrotikStatus: boolean;
  enableBusinessPulse: boolean;
  sendVoucherBySms: boolean;
  sendCredentialsMessage: boolean;
  credentialsTemplate: string;
  sendSeparateReceiptSms: boolean;
  sendExpiryNotifications: boolean;
  expiryTemplate: string;
  sendExpiryReminder: boolean;
  expiryReminderLead: '15 minutes before' | '30 minutes before' | '1 hour before' | '3 hours before';
  expiryReminderTemplate: string;
  sendPppoeReminder: boolean;
  pppoeReminderLead: '12 hours before' | '24 hours before' | '48 hours before' | '3 days before';
  pppoeReminderTemplate?: string;
  sendPppoeExpiry: boolean;
  pppoeExpiryTemplate?: string;
  otpSmsTemplate?: string;
  // Security & Billing
  enable2FA: boolean;
  require2FAForAll: boolean;
  trustDeviceDays: number;
  personal2FAEnabled?: boolean;
  primaryWithdrawalPhone: string;
  primaryWithdrawalName?: string;
  backupWithdrawalPhone: string;
  backupWithdrawalName?: string;
  bankAccountConfigured: boolean;
  bankAccountLabel: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  autoSubscriptionPayment: boolean;
  linkedSiteIds?: string[];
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
  accessRoles: AccessRoleDefinition[];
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
  ipBindings: IpBinding[];
  pppoeUsers: PppoeUser[];
  blockedDevices: BlockedDevice[];
  loyaltyTransactions: LoyaltyTransaction[];
  feedbacks: CustomerFeedback[];
  leads: LeadRecord[];
  expenses: ExpenseRecord[];
  voucherAgents: VoucherAgent[];
  withdrawals: WithdrawalRecord[];
  saccoState: SaccoAccountState;
  referrals: ReferralEntry[];
  referralWithdrawals: ReferralWithdrawal[];
  accessPoints: AccessPointDevice[];
  equipment: EquipmentAsset[];
  loadBalancingRules: LoadBalancingRule[];
  advertisements: PortalAdvertisement[];
  messages: OutboundMessage[];
  campaigns: BroadcastCampaign[];
  tickets: SupportTicket[];
  subscriptionPayments: SubscriptionPayment[];
  billingDocuments: BillingDocument[];
  reportDownloads: ReportDownloadRecord[];
  tenantSettings: Record<string, TenantSettings>;
}
