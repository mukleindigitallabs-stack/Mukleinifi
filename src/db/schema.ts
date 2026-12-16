import {
  bigint,
  boolean,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const tenants = pgTable(
  'tenants',
  {
    id: text('id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    ownerName: text('owner_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    city: text('city').notNull().default('Kampala'),
    country: text('country').notNull().default('Uganda'),
    currency: text('currency').notNull().default('UGX'),
    plan: text('plan').notNull().default('Starter'),
    subscriptionStatus: text('subscription_status').notNull().default('Active'),
    monthlyFeeUgx: integer('monthly_fee_ugx').notNull().default(0),
    routerQuota: integer('router_quota').notNull().default(3),
    settingsJson: jsonb('settings_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_tenants_owner_uid').on(table.ownerUid)],
);

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    firebaseUid: text('firebase_uid').unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    displayName: text('display_name').notNull(),
    role: text('role').notNull().default('Owner'),
    activeTenantId: text('active_tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    emailVerified: boolean('email_verified').notNull().default(false),
    status: text('status').notNull().default('Active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_users_active_tenant').on(table.activeTenantId)],
);

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_auth_sessions_user_id').on(table.userId),
    index('idx_auth_sessions_expires_at').on(table.expiresAt),
  ],
);

export const staffMembers = pgTable(
  'staff_members',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull().default(''),
    role: text('role').notNull().default('Cashier'),
    status: text('status').notNull().default('Active'),
    permissionsJson: jsonb('permissions_json').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_staff_tenant').on(table.tenantId)],
);

export const sites = pgTable(
  'sites',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    location: text('location').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_sites_tenant').on(table.tenantId)],
);

export const routers = pgTable(
  'routers',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: text('site_id').references(() => sites.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    host: text('host').notNull(),
    wgIp: text('wg_ip'),
    apiPort: integer('api_port').notNull().default(8729),
    restPort: integer('rest_port').notNull().default(443),
    connectionMode: text('connection_mode').notNull().default('rest-ssl'),
    apiUsername: text('api_username'),
    encryptedApiSecret: text('encrypted_api_secret'),
    radiusSecretEncrypted: text('radius_secret_encrypted').notNull(),
    radiusCoaPort: integer('radius_coa_port').notNull().default(3799),
    nasShortName: text('nas_short_name').notNull().default('mikrotik'),
    heartbeatTokenHash: text('heartbeat_token_hash'),
    status: text('status').notNull().default('Pending'),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    rosVersion: text('ros_version'),
    boardName: text('board_name'),
    cpuLoad: integer('cpu_load').notNull().default(0),
    memoryPct: integer('memory_pct').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_routers_tenant').on(table.tenantId),
    index('idx_routers_host').on(table.host),
  ],
);

export const packages = pgTable(
  'packages',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    category: text('category').notNull().default('time'),
    priceUgx: integer('price_ugx').notNull(),
    validitySeconds: integer('validity_seconds').notNull(),
    durationLimitSeconds: integer('duration_limit_seconds').notNull(),
    dataLimitBytes: bigint('data_limit_bytes', { mode: 'number' }),
    downloadKbps: integer('download_kbps').notNull().default(2048),
    uploadKbps: integer('upload_kbps').notNull().default(1024),
    simultaneousUse: integer('simultaneous_use').notNull().default(1),
    radiusGroupName: text('radius_group_name').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_packages_tenant').on(table.tenantId),
    uniqueIndex('idx_packages_radius_group').on(table.radiusGroupName),
  ],
);

export const customers = pgTable(
  'customers',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    macAddress: text('mac_address'),
    usernameCode: text('username_code'),
    status: text('status').notNull().default('Active'),
    loyaltyPoints: integer('loyalty_points').notNull().default(0),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_customers_tenant_phone').on(table.tenantId, table.phone)],
);

export const voucherBatches = pgTable(
  'voucher_batches',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    packageId: text('package_id')
      .notNull()
      .references(() => packages.id, { onDelete: 'restrict' }),
    siteId: text('site_id').references(() => sites.id, { onDelete: 'set null' }),
    routerId: text('router_id').references(() => routers.id, { onDelete: 'set null' }),
    prefix: text('prefix').notNull().default('MK'),
    quantity: integer('quantity').notNull(),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_voucher_batches_tenant').on(table.tenantId)],
);

export const vouchers = pgTable(
  'vouchers',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    batchId: text('batch_id').references(() => voucherBatches.id, { onDelete: 'set null' }),
    packageId: text('package_id')
      .notNull()
      .references(() => packages.id, { onDelete: 'restrict' }),
    customerId: text('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    siteId: text('site_id').references(() => sites.id, { onDelete: 'set null' }),
    routerId: text('router_id').references(() => routers.id, { onDelete: 'set null' }),
    username: text('username').notNull().unique(),
    password: text('password').notNull(),
    purchasePriceUgx: integer('purchase_price_ugx').notNull(),
    status: text('status').notNull().default('Unused'),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    durationLimitSeconds: integer('duration_limit_seconds').notNull(),
    dataLimitBytes: bigint('data_limit_bytes', { mode: 'number' }),
    usedSeconds: integer('used_seconds').notNull().default(0),
    usedBytes: bigint('used_bytes', { mode: 'number' }).notNull().default(0),
    downloadKbps: integer('download_kbps').notNull().default(2048),
    uploadKbps: integer('upload_kbps').notNull().default(1024),
    simultaneousUse: integer('simultaneous_use').notNull().default(1),
    paymentId: text('payment_id'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokeReason: text('revoke_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_vouchers_tenant_status').on(table.tenantId, table.status),
    index('idx_vouchers_expires_at').on(table.expiresAt),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    packageId: text('package_id')
      .notNull()
      .references(() => packages.id, { onDelete: 'restrict' }),
    voucherId: text('voucher_id').references(() => vouchers.id, { onDelete: 'set null' }),
    customerId: text('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    routerId: text('router_id').references(() => routers.id, { onDelete: 'set null' }),
    reference: text('reference').notNull().unique(),
    provider: text('provider').notNull().default('marzpay'),
    providerTxId: text('provider_tx_id'),
    method: text('method').notNull().default('MarzPay'),
    phone: text('phone').notNull(),
    customerName: text('customer_name'),
    amountUgx: integer('amount_ugx').notNull(),
    feeUgx: integer('fee_ugx').notNull().default(0),
    status: text('status').notNull().default('Pending'),
    idempotencyKey: text('idempotency_key').unique(),
    providerPayload: jsonb('provider_payload').$type<Record<string, unknown>>().notNull().default({}),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_payments_tenant_status').on(table.tenantId, table.status, table.createdAt),
    index('idx_payments_provider_tx_id').on(table.providerTxId),
  ],
);

export const withdrawals = pgTable(
  'withdrawals',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    requestedByUserId: text('requested_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reference: text('reference').notNull().unique(),
    provider: text('provider').notNull().default('marzpay'),
    providerTxId: text('provider_tx_id'),
    channel: text('channel').notNull().default('MarzPay'),
    destination: text('destination').notNull(),
    beneficiaryName: text('beneficiary_name'),
    amountUgx: integer('amount_ugx').notNull(),
    feeUgx: integer('fee_ugx').notNull().default(0),
    status: text('status').notNull().default('Pending'),
    idempotencyKey: text('idempotency_key').unique(),
    failureReason: text('failure_reason'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_withdrawals_tenant_status').on(table.tenantId, table.status, table.createdAt)],
);

export const payoutSettings = pgTable('payout_settings', {
  tenantId: text('tenant_id')
    .primaryKey()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  primaryPhone: text('primary_phone').notNull().default(''),
  primaryName: text('primary_name').notNull().default(''),
  backupPhone: text('backup_phone').notNull().default(''),
  backupName: text('backup_name').notNull().default(''),
  bankName: text('bank_name').notNull().default(''),
  bankAccountNumber: text('bank_account_number').notNull().default(''),
  bankAccountName: text('bank_account_name').notNull().default(''),
  extendGatewayFee: boolean('extend_gateway_fee').notNull().default(false),
  allowOnlinePurchases: boolean('allow_online_purchases').notNull().default(true),
  voucherLength: integer('voucher_length').notNull().default(8),
  portalDomainSlug: text('portal_domain_slug').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const paymentAuditLogs = pgTable(
  'payment_audit_logs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    paymentId: text('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    withdrawalId: text('withdrawal_id').references(() => withdrawals.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    provider: text('provider').notNull().default('marzpay'),
    reference: text('reference'),
    signatureValid: boolean('signature_valid'),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_payment_audit_tenant').on(table.tenantId, table.createdAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    ipAddress: text('ip_address'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_audit_logs_tenant_created').on(table.tenantId, table.createdAt)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    customerId: text('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    channel: text('channel').notNull().default('sms'),
    recipient: text('recipient').notNull(),
    subject: text('subject'),
    body: text('body').notNull(),
    status: text('status').notNull().default('Pending'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_notifications_tenant_status').on(table.tenantId, table.status)],
);

export const backgroundJobs = pgTable(
  'background_jobs',
  {
    id: serial('id').primaryKey(),
    queue: text('queue').notNull(),
    jobName: text('job_name').notNull(),
    tenantId: text('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    idempotencyKey: text('idempotency_key').unique(),
    runAt: timestamp('run_at', { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lockedBy: text('locked_by'),
    lastError: text('last_error'),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_background_jobs_claim').on(table.status, table.runAt, table.id)],
);

// Official FreeRADIUS 3.x PostgreSQL Tables
export const radcheck = pgTable(
  'radcheck',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull().default(''),
    attribute: text('attribute').notNull().default(''),
    op: varchar('op', { length: 2 }).notNull().default('=='),
    value: text('value').notNull().default(''),
  },
  (table) => [index('radcheck_username').on(table.username, table.attribute)],
);

export const radreply = pgTable(
  'radreply',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull().default(''),
    attribute: text('attribute').notNull().default(''),
    op: varchar('op', { length: 2 }).notNull().default('='),
    value: text('value').notNull().default(''),
  },
  (table) => [index('radreply_username').on(table.username, table.attribute)],
);

export const radgroupcheck = pgTable(
  'radgroupcheck',
  {
    id: serial('id').primaryKey(),
    groupname: text('groupname').notNull().default(''),
    attribute: text('attribute').notNull().default(''),
    op: varchar('op', { length: 2 }).notNull().default('=='),
    value: text('value').notNull().default(''),
  },
  (table) => [index('radgroupcheck_groupname').on(table.groupname, table.attribute)],
);

export const radgroupreply = pgTable(
  'radgroupreply',
  {
    id: serial('id').primaryKey(),
    groupname: text('groupname').notNull().default(''),
    attribute: text('attribute').notNull().default(''),
    op: varchar('op', { length: 2 }).notNull().default('='),
    value: text('value').notNull().default(''),
  },
  (table) => [index('radgroupreply_groupname').on(table.groupname, table.attribute)],
);

export const radusergroup = pgTable(
  'radusergroup',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull().default(''),
    groupname: text('groupname').notNull().default(''),
    priority: integer('priority').notNull().default(0),
  },
  (table) => [index('radusergroup_username').on(table.username)],
);

export const radacct = pgTable('radacct', {
  radacctid: serial('radacctid').primaryKey(),
  acctsessionid: text('acctsessionid').notNull(),
  acctuniqueid: text('acctuniqueid').notNull().unique(),
  username: text('username'),
  realm: text('realm'),
  nasipaddress: inet('nasipaddress').notNull(),
  nasportid: text('nasportid'),
  nasporttype: text('nasporttype'),
  acctstarttime: timestamp('acctstarttime', { withTimezone: true }),
  acctupdatetime: timestamp('acctupdatetime', { withTimezone: true }),
  acctstoptime: timestamp('acctstoptime', { withTimezone: true }),
  acctinterval: bigint('acctinterval', { mode: 'number' }),
  acctsessiontime: bigint('acctsessiontime', { mode: 'number' }),
  acctauthentic: text('acctauthentic'),
  connectinfoStart: text('connectinfo_start'),
  connectinfoStop: text('connectinfo_stop'),
  acctinputoctets: bigint('acctinputoctets', { mode: 'number' }),
  acctoutputoctets: bigint('acctoutputoctets', { mode: 'number' }),
  calledstationid: text('calledstationid'),
  callingstationid: text('callingstationid'),
  acctterminatecause: text('acctterminatecause'),
  servicetype: text('servicetype'),
  framedprotocol: text('framedprotocol'),
  framedipaddress: inet('framedipaddress'),
  framedipv6address: inet('framedipv6address'),
  framedipv6prefix: inet('framedipv6prefix'),
  framedinterfaceid: text('framedinterfaceid'),
  delegatedipv6prefix: inet('delegatedipv6prefix'),
  class: text('class'),
});

export const radpostauth = pgTable(
  'radpostauth',
  {
    id: serial('id').primaryKey(),
    username: text('username').notNull(),
    pass: text('pass'),
    reply: text('reply'),
    calledstationid: text('calledstationid'),
    callingstationid: text('callingstationid'),
    authdate: timestamp('authdate', { withTimezone: true }).notNull().defaultNow(),
    class: text('class'),
  },
  (table) => [index('radpostauth_username_idx').on(table.username, table.authdate)],
);

export const nas = pgTable(
  'nas',
  {
    id: serial('id').primaryKey(),
    nasname: text('nasname').notNull().unique(),
    shortname: text('shortname').notNull(),
    type: text('type').notNull().default('mikrotik'),
    ports: integer('ports'),
    secret: text('secret').notNull(),
    server: text('server'),
    community: text('community'),
    description: text('description'),
  },
  (table) => [index('nas_nasname').on(table.nasname)],
);
