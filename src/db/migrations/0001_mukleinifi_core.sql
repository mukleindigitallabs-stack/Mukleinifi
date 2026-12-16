-- Muklein Digital Labs — Authoritative PostgreSQL Schema (Migration 0001)
-- Redis-free, transactional multi-tenant hotspot billing & job queue tables.

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  owner_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Kampala',
  country TEXT NOT NULL DEFAULT 'Uganda',
  currency TEXT NOT NULL DEFAULT 'UGX',
  plan TEXT NOT NULL DEFAULT 'Starter',
  subscription_status TEXT NOT NULL DEFAULT 'Active',
  monthly_fee_ugx INTEGER NOT NULL DEFAULT 0,
  router_quota INTEGER NOT NULL DEFAULT 3,
  settings_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_owner_uid ON tenants (owner_uid);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Owner',
  active_tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_active_tenant ON users (active_tenant_id);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS staff_members (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Cashier',
  status TEXT NOT NULL DEFAULT 'Active',
  permissions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_tenant ON staff_members (tenant_id);

CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sites_tenant ON sites (tenant_id);

CREATE TABLE IF NOT EXISTS routers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  host TEXT NOT NULL,
  wg_ip TEXT,
  api_port INTEGER NOT NULL DEFAULT 8729,
  rest_port INTEGER NOT NULL DEFAULT 443,
  connection_mode TEXT NOT NULL DEFAULT 'rest-ssl',
  api_username TEXT,
  encrypted_api_secret TEXT,
  radius_secret_encrypted TEXT NOT NULL,
  radius_coa_port INTEGER NOT NULL DEFAULT 3799,
  nas_short_name TEXT NOT NULL DEFAULT 'mikrotik',
  heartbeat_token_hash TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  last_seen_at TIMESTAMPTZ,
  ros_version TEXT,
  board_name TEXT,
  cpu_load INTEGER NOT NULL DEFAULT 0,
  memory_pct INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routers_tenant ON routers (tenant_id);
CREATE INDEX IF NOT EXISTS idx_routers_host ON routers (host);

CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'time',
  price_ugx INTEGER NOT NULL,
  validity_seconds INTEGER NOT NULL,
  duration_limit_seconds INTEGER NOT NULL,
  data_limit_bytes BIGINT,
  download_kbps INTEGER NOT NULL DEFAULT 2048,
  upload_kbps INTEGER NOT NULL DEFAULT 1024,
  simultaneous_use INTEGER NOT NULL DEFAULT 1,
  radius_group_name TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_packages_tenant ON packages (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_packages_radius_group ON packages (radius_group_name);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  mac_address TEXT,
  username_code TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_tenant_phone ON customers (tenant_id, phone);

CREATE TABLE IF NOT EXISTS voucher_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE RESTRICT,
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  router_id TEXT REFERENCES routers(id) ON DELETE SET NULL,
  prefix TEXT NOT NULL DEFAULT 'MK',
  quantity INTEGER NOT NULL,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voucher_batches_tenant ON voucher_batches (tenant_id);

CREATE TABLE IF NOT EXISTS vouchers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  batch_id TEXT REFERENCES voucher_batches(id) ON DELETE SET NULL,
  package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE RESTRICT,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  router_id TEXT REFERENCES routers(id) ON DELETE SET NULL,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  purchase_price_ugx INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Unused',
  activated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  duration_limit_seconds INTEGER NOT NULL,
  data_limit_bytes BIGINT,
  used_seconds INTEGER NOT NULL DEFAULT 0,
  used_bytes BIGINT NOT NULL DEFAULT 0,
  download_kbps INTEGER NOT NULL DEFAULT 2048,
  upload_kbps INTEGER NOT NULL DEFAULT 1024,
  simultaneous_use INTEGER NOT NULL DEFAULT 1,
  payment_id TEXT,
  revoked_at TIMESTAMPTZ,
  revoke_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vouchers_tenant_status ON vouchers (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_vouchers_expires_at ON vouchers (expires_at);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES packages(id) ON DELETE RESTRICT,
  voucher_id TEXT REFERENCES vouchers(id) ON DELETE SET NULL,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  router_id TEXT REFERENCES routers(id) ON DELETE SET NULL,
  reference TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'marzpay',
  provider_tx_id TEXT,
  method TEXT NOT NULL DEFAULT 'MarzPay',
  phone TEXT NOT NULL,
  customer_name TEXT,
  amount_ugx INTEGER NOT NULL,
  fee_ugx INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  idempotency_key TEXT UNIQUE,
  provider_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant_status ON payments (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_provider_tx_id ON payments (provider_tx_id);

CREATE TABLE IF NOT EXISTS withdrawals (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  requested_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reference TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'marzpay',
  provider_tx_id TEXT,
  channel TEXT NOT NULL DEFAULT 'MarzPay',
  destination TEXT NOT NULL,
  beneficiary_name TEXT,
  amount_ugx INTEGER NOT NULL,
  fee_ugx INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  idempotency_key TEXT UNIQUE,
  failure_reason TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_tenant_status ON withdrawals (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS payout_settings (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  primary_phone TEXT NOT NULL DEFAULT '',
  primary_name TEXT NOT NULL DEFAULT '',
  backup_phone TEXT NOT NULL DEFAULT '',
  backup_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  bank_account_number TEXT NOT NULL DEFAULT '',
  bank_account_name TEXT NOT NULL DEFAULT '',
  extend_gateway_fee BOOLEAN NOT NULL DEFAULT FALSE,
  allow_online_purchases BOOLEAN NOT NULL DEFAULT TRUE,
  voucher_length INTEGER NOT NULL DEFAULT 8,
  portal_domain_slug TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  payment_id TEXT REFERENCES payments(id) ON DELETE SET NULL,
  withdrawal_id TEXT REFERENCES withdrawals(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'marzpay',
  reference TEXT,
  signature_valid BOOLEAN,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_audit_tenant ON payment_audit_logs (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created ON audit_logs (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  channel TEXT NOT NULL DEFAULT 'sms',
  recipient TEXT NOT NULL,
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  sent_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_status ON notifications (tenant_id, status);

CREATE TABLE IF NOT EXISTS background_jobs (
  id SERIAL PRIMARY KEY,
  queue TEXT NOT NULL,
  job_name TEXT NOT NULL,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  idempotency_key TEXT UNIQUE,
  run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  last_error TEXT,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_background_jobs_claim
  ON background_jobs (status, run_at, id);
