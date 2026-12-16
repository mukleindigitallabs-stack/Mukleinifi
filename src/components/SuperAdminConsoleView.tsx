import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../services/apiClient';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  HardDrive,
  KeyRound,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { BOOTSTRAP_SUPERADMIN_EMAIL } from '../config/superAdmin';
import type {
  AdminRegistryRecord,
  AuditLog,
  MikroTikRouter,
  OperatorSessionUser,
  PaymentRecord,
  SubscriptionPlan,
  SubscriptionStatus,
  Tenant,
  WithdrawalRecord,
} from '../types/mukleinifi';
import { formatDateTime, formatRelativeTime, formatUgx } from '../utils/formatters';

interface GatewaySummary {
  primaryProvider: string | null;
  collections?: { marzpayConfigured?: boolean; anyConfigured?: boolean };
  disbursements?: { marzpayConfigured?: boolean; anyConfigured?: boolean };
}

interface SuperAdminConsoleViewProps {
  currentUser: OperatorSessionUser;
  activeTenantId?: string;
  allTenants: Tenant[];
  allRouters: MikroTikRouter[];
  allPayments: PaymentRecord[];
  allWithdrawals: WithdrawalRecord[];
  auditLogs: AuditLog[];
  adminRegistry: AdminRegistryRecord[];
  onUpdateSubscription: (tenantId: string, plan: SubscriptionPlan, status: SubscriptionStatus) => void;
  onSwitchTenant: (tenantId: string, asSuperAdmin?: boolean) => Promise<void> | void;
  onCreateOperatorTenant?: (input: {
    businessName: string;
    ownerName: string;
    email: string;
    phone: string;
    city: string;
    siteName: string;
    plan: SubscriptionPlan;
  }) => Tenant;
  onGrantAdmin?: (input: { uid: string; email: string; label: string }) => Promise<void>;
  onRevokeAdmin?: (uid: string) => Promise<void>;
  onNavigateToWorkspaceView?: (viewId: string) => void;
}

export const SuperAdminConsoleView: React.FC<SuperAdminConsoleViewProps> = ({
  currentUser,
  activeTenantId,
  allTenants,
  allRouters,
  allPayments,
  allWithdrawals,
  auditLogs,
  adminRegistry,
  onUpdateSubscription,
  onSwitchTenant,
  onCreateOperatorTenant,
  onGrantAdmin,
  onRevokeAdmin,
  onNavigateToWorkspaceView,
}) => {
  const [search, setSearch] = useState('');
  const [gatewayStatus, setGatewayStatus] = useState<GatewaySummary | null>(null);
  const [showCreateTenant, setShowCreateTenant] = useState(false);
  const [bizName, setBizName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [city, setCity] = useState('Kampala');
  const [siteName, setSiteName] = useState('');
  const [plan, setPlan] = useState<SubscriptionPlan>('Starter');

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('Platform SuperAdmin');
  const [adminActionMsg, setAdminActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [adminBusy, setAdminBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/v1/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok) setGatewayStatus(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTenants.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q),
    );
  }, [allTenants, search]);

  if (currentUser.role !== 'SuperAdmin') {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 flex items-center gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0" />
        <span>Super Admin access is restricted to verified platform administrator accounts.</span>
      </div>
    );
  }

  const totalMrr = allTenants
    .filter((t) => t.subscriptionStatus === 'Active')
    .reduce((sum, t) => sum + t.monthlyFeeUgx, 0);
  const activeCount = allTenants.filter((t) => t.subscriptionStatus === 'Active').length;
  const trialCount = allTenants.filter((t) => t.subscriptionStatus === 'Trial').length;
  const onlineRouters = allRouters.filter((r) => r.status === 'Online').length;
  const confirmedVolume = allPayments
    .filter((p) => p.status === 'Confirmed')
    .reduce((sum, p) => sum + p.amountUgx, 0);

  const handleProvisionTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateOperatorTenant || !bizName.trim() || !ownerPhone.trim()) return;
    const created = onCreateOperatorTenant({
      businessName: bizName.trim(),
      ownerName: ownerName.trim() || currentUser.name,
      email: ownerEmail.trim() || currentUser.email,
      phone: ownerPhone.trim(),
      city: city.trim() || 'Kampala',
      siteName: siteName.trim() || 'Main Hotspot Site',
      plan,
    });
    setBizName('');
    setOwnerName('');
    setOwnerEmail('');
    setOwnerPhone('');
    setSiteName('');
    setShowCreateTenant(false);
    void onSwitchTenant(created.id, true);
  };

  const handleGrantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onGrantAdmin || !newAdminUid.trim()) return;
    setAdminBusy(true);
    setAdminActionMsg(null);
    try {
      await onGrantAdmin({
        uid: newAdminUid.trim(),
        email: newAdminEmail.trim(),
        label: newAdminLabel.trim() || 'Platform SuperAdmin',
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setAdminActionMsg({ type: 'ok', text: 'SuperAdmin privilege granted and saved to Firestore.' });
    } catch (err) {
      setAdminActionMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to grant SuperAdmin access.',
      });
    } finally {
      setAdminBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-inset ring-teal-200 mb-1.5">
            <Shield className="h-3 w-3" />
            <span>Platform Super Admin</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Super Admin Console</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage all hotspot operators, subscriptions, MarzPay payout infrastructure, and platform administrators
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCreateOperatorTenant && (
            <button
              type="button"
              onClick={() => setShowCreateTenant((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showCreateTenant ? 'Close Form' : 'New Operator Tenant'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Registered Operators</span>
            <Building2 className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {allTenants.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {activeCount} active · {trialCount} trial
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Platform MRR</span>
            <CreditCard className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(totalMrr, 'UGX')}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">Active recurring subscriptions</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Managed Routers</span>
            <HardDrive className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {allRouters.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">{onlineRouters} online in loaded workspace</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Confirmed Volume</span>
            <Wallet className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(confirmedVolume, 'UGX')}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {allWithdrawals.filter((w) => w.status === 'Pending').length} pending payout(s)
          </div>
        </div>
      </div>

      {/* Provision Operator Drawer */}
      {showCreateTenant && onCreateOperatorTenant && (
        <form onSubmit={handleProvisionTenant} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Provision New Hotspot Operator Workspace</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Name</label>
              <input
                type="text"
                required
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                placeholder="e.g. Kampala Hotspot Express"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Owner Name</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Operator full name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Owner Email</label>
              <input
                type="email"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="operator@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                required
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder="+256 772 000 000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City &amp; First Site</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="Site name"
                  className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan</label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as SubscriptionPlan)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
              >
                <option value="Starter">Starter (UGX 75,000 / 3 routers)</option>
                <option value="Growth">Growth (UGX 180,000 / 10 routers)</option>
                <option value="Enterprise">Enterprise (UGX 350,000 / 30 routers)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateTenant(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Provision Workspace
            </button>
          </div>
        </form>
      )}

      {/* Operator Tenants & Subscriptions */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-teal-600" />
            <h2 className="text-base font-semibold text-slate-900">Hotspot Operator Tenants &amp; Subscriptions</h2>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search operators, emails, cities..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-6 py-3 font-medium">Operator</th>
                <th className="px-4 py-3 font-medium">City / Owner</th>
                <th className="px-4 py-3 font-medium">Routers</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium text-right">Workspace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    No hotspot operator workspaces found.
                  </td>
                </tr>
              ) : (
                filteredTenants.map((t) => {
                  const rCount = allRouters.filter((r) => r.tenantId === t.id).length;
                  const isCurrent = t.id === activeTenantId;
                  return (
                    <tr key={t.id} className={`hover:bg-slate-50/70 ${isCurrent ? 'bg-teal-50/35' : ''}`}>
                      <td className="px-6 py-3.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          <span>{t.name}</span>
                          {isCurrent && (
                            <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{t.email}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {t.city} · {t.ownerName}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700">
                        {rCount} / {t.routerQuota}
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={t.plan}
                          onChange={(e) =>
                            onUpdateSubscription(t.id, e.target.value as SubscriptionPlan, t.subscriptionStatus)
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="Starter">Starter</option>
                          <option value="Growth">Growth</option>
                          <option value="Enterprise">Enterprise</option>
                        </select>
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={t.subscriptionStatus}
                          onChange={(e) =>
                            onUpdateSubscription(t.id, t.plan, e.target.value as SubscriptionStatus)
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                        >
                          <option value="Active">Active</option>
                          <option value="Trial">Trial</option>
                          <option value="Suspended">Suspended</option>
                        </select>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            void onSwitchTenant(t.id, true);
                            onNavigateToWorkspaceView?.('dashboard');
                          }}
                          className="text-xs font-semibold text-teal-700 hover:underline"
                        >
                          Manage Workspace
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MarzPay Gateway Readiness & SuperAdmin Registry */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Gateway Status */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-teal-600" />
            <h2 className="text-base font-semibold text-slate-900">MarzPay Payment &amp; Disbursement Status</h2>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3.5 py-2.5">
              <span className="text-slate-600">Primary Mobile Money Provider</span>
              <span className="font-mono font-semibold text-slate-900 uppercase">
                {gatewayStatus?.primaryProvider || 'Not Configured'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3.5 py-2.5">
              <span className="text-slate-600">MarzPay Voucher Collections</span>
              <span className={`font-semibold ${gatewayStatus?.collections?.anyConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {gatewayStatus?.collections?.anyConfigured ? 'Live (Active)' : 'Pending Env Keys'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3.5 py-2.5">
              <span className="text-slate-600">Automatic Operator Withdrawal Payouts</span>
              <span className={`font-semibold ${gatewayStatus?.disbursements?.anyConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {gatewayStatus?.disbursements?.anyConfigured ? 'Live (Auto-Trigger)' : 'Pending Env Keys'}
              </span>
            </div>
          </div>

          {allWithdrawals.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">Recent Withdrawals in Active Workspace</span>
                {onNavigateToWorkspaceView && (
                  <button
                    type="button"
                    onClick={() => onNavigateToWorkspaceView('withdrawals')}
                    className="text-[11px] font-semibold text-teal-700 hover:underline"
                  >
                    Open Withdrawals →
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {allWithdrawals.slice(0, 4).map((w) => (
                  <div key={w.id} className="flex items-center justify-between py-2">
                    <div>
                      <div className="font-mono font-semibold text-slate-900">{w.reference}</div>
                      <div className="text-[11px] text-slate-500">
                        {w.channel} · {w.destination}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-semibold text-slate-900">
                        {formatUgx(w.amountUgx, 'UGX')}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          w.status === 'Completed'
                            ? 'text-emerald-700'
                            : w.status === 'Failed'
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {w.status} · {formatDateTime(w.requestedAt)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* SuperAdmin Access Registry */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-teal-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">SuperAdmin Access Registry</h2>
              <p className="text-[11px] text-slate-500">
                Bootstrap admin: <span className="font-mono">{BOOTSTRAP_SUPERADMIN_EMAIL}</span> · All other signups default to Hotspot Operator.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs flex items-center justify-between">
            <div>
              <div className="font-semibold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                <span>Mukula David (Primary SuperAdmin)</span>
              </div>
              <div className="font-mono text-[11px] text-emerald-800">{BOOTSTRAP_SUPERADMIN_EMAIL}</div>
            </div>
            <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
              Verified Rule
            </span>
          </div>

          {onGrantAdmin && (
            <form onSubmit={(e) => void handleGrantAdmin(e)} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <UserPlus className="h-3.5 w-3.5 text-teal-600" />
                <span>Grant SuperAdmin by Firebase UID</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Firebase UID"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Verified email"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newAdminLabel}
                  onChange={(e) => setNewAdminLabel(e.target.value)}
                  placeholder="Admin label"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              {adminActionMsg && (
                <div className={`text-[11px] font-medium ${adminActionMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>
                  {adminActionMsg.text}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {adminBusy ? 'Saving…' : 'Authorize Admin UID'}
                </button>
              </div>
            </form>
          )}

          {adminRegistry.length > 0 && (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
              {adminRegistry.map((entry) => (
                <div key={entry.uid} className="flex items-center justify-between px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{entry.label}</div>
                    <div className="font-mono text-[11px] text-slate-500 truncate">
                      {entry.uid} {entry.email ? `· ${entry.email}` : ''}
                    </div>
                  </div>
                  {onRevokeAdmin && entry.uid !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => void onRevokeAdmin(entry.uid)}
                      className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Platform Audit Logs */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Platform Audit Logs</h2>
        <div className="divide-y divide-slate-100">
          {auditLogs.slice(0, 12).map((log) => (
            <div key={log.id} className="flex items-center justify-between py-2.5 text-xs">
              <div>
                <span className="font-semibold text-slate-900">{log.actor}</span>{' '}
                <span className="text-slate-600">{log.action}</span>{' '}
                <span className="font-mono text-slate-800">({log.target})</span>
              </div>
              <span className="text-slate-400 tabular-nums">{formatRelativeTime(log.timestamp)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
