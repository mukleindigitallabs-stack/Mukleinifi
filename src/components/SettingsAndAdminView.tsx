import React, { useState } from 'react';
import { Plus, RotateCcw, Shield } from 'lucide-react';
import type {
  AuditLog,
  HotspotSite,
  MikroTikRouter,
  OperatorSessionUser,
  PaymentRecord,
  StaffMember,
  StaffRole,
  SubscriptionPlan,
  SubscriptionStatus,
  Tenant,
} from '../types/mukleinifi';
import { formatRelativeTime, formatUgx } from '../utils/formatters';

interface SettingsAndAdminViewProps {
  currentUser: OperatorSessionUser;
  activeTenant: Tenant;
  allTenants: Tenant[];
  allRouters: MikroTikRouter[];
  allPayments: PaymentRecord[];
  sites: HotspotSite[];
  staff: StaffMember[];
  auditLogs: AuditLog[];
  onAddSite: (input: { tenantId: string; name: string; location: string; portalTitle: string; supportPhone: string }) => void;
  onAddStaff: (input: { tenantId: string; name: string; email: string; role: StaffRole }) => void;
  onUpdateSubscription: (tenantId: string, plan: SubscriptionPlan, status: SubscriptionStatus) => void;
  onSwitchTenant: (tenantId: string, asSuperAdmin?: boolean) => void;
  onResetDemoData: () => void;
}

export const SettingsAndAdminView: React.FC<SettingsAndAdminViewProps> = ({
  currentUser,
  activeTenant,
  allTenants,
  allRouters,
  allPayments,
  sites,
  staff,
  auditLogs,
  onAddSite,
  onAddStaff,
  onUpdateSubscription,
  onSwitchTenant,
  onResetDemoData,
}) => {
  const [tab, setTab] = useState<'tenant' | 'superadmin'>(
    currentUser.role === 'SuperAdmin' ? 'superadmin' : 'tenant',
  );
  const [siteName, setSiteName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('Cashier');

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) return;
    onAddSite({
      tenantId: activeTenant.id,
      name: siteName,
      location: siteLocation || activeTenant.city,
      portalTitle: `${activeTenant.name} — ${siteName}`,
      supportPhone: activeTenant.phone,
    });
    setSiteName('');
    setSiteLocation('');
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !staffEmail.trim()) return;
    onAddStaff({
      tenantId: activeTenant.id,
      name: staffName,
      email: staffEmail,
      role: staffRole,
    });
    setStaffName('');
    setStaffEmail('');
  };

  const totalMrr = allTenants
    .filter((t) => t.subscriptionStatus === 'Active')
    .reduce((s, t) => s + t.monthlyFeeUgx, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Workspace &amp; Platform Administration
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage hotspot sites, role-based staff accounts, SaaS subscriptions, and multi-tenant platform governance
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('tenant')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === 'tenant' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Operator Settings
            </button>
            <button
              type="button"
              onClick={() => setTab('superadmin')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === 'superadmin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Super Admin Panel
            </button>
          </div>
          <button
            type="button"
            onClick={onResetDemoData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </div>

      {tab === 'tenant' ? (
        <div className="space-y-6">
          {/* Business Profile & Subscription */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Business Profile &amp; Subscription</h2>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-slate-500">Operator Name</div>
                  <div className="mt-0.5 font-semibold text-slate-900">{activeTenant.name}</div>
                </div>
                <div>
                  <div className="text-slate-500">Owner</div>
                  <div className="mt-0.5 font-medium text-slate-800">{activeTenant.ownerName}</div>
                </div>
                <div>
                  <div className="text-slate-500">Contact Email</div>
                  <div className="mt-0.5 text-slate-800">{activeTenant.email}</div>
                </div>
                <div>
                  <div className="text-slate-500">Support Phone</div>
                  <div className="mt-0.5 font-mono text-slate-800">{activeTenant.phone}</div>
                </div>
                <div>
                  <div className="text-slate-500">Current Plan</div>
                  <div className="mt-0.5 font-semibold text-teal-700">
                    {activeTenant.plan} ({formatUgx(activeTenant.monthlyFeeUgx, activeTenant.currency)}/mo)
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Router Quota</div>
                  <div className="mt-0.5 font-mono text-slate-800 tabular-nums">
                    Up to {activeTenant.routerQuota} MikroTik routers
                  </div>
                </div>
              </div>
            </div>

            {/* Hotspot Sites */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Hotspot Locations ({sites.length})</h2>
              <div className="divide-y divide-slate-100">
                {sites.map((s) => (
                  <div key={s.id} className="py-2.5 first:pt-0">
                    <div className="text-xs font-semibold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-500">{s.location}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddSite} className="flex flex-col gap-2 sm:flex-row pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="New hotspot site name"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                  placeholder="Address / Area"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Site</span>
                </button>
              </form>
            </div>
          </div>

          {/* Staff Accounts & RBAC */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Staff Accounts &amp; Role-Based Access</h2>
              <p className="text-xs text-slate-500">
                Assign operational permissions across Owners, Managers, Cashiers, and Network Technicians
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2.5 font-medium">Staff Name</th>
                    <th className="py-2.5 font-medium">Email</th>
                    <th className="py-2.5 font-medium">Role</th>
                    <th className="py-2.5 font-medium">Status</th>
                    <th className="py-2.5 font-medium text-right">Last Login</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staff.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 font-medium text-slate-900">{m.name}</td>
                      <td className="py-3 text-slate-600">{m.email}</td>
                      <td className="py-3 font-medium text-slate-800">{m.role}</td>
                      <td className="py-3 text-emerald-700 font-medium">{m.status}</td>
                      <td className="py-3 text-right text-slate-500 tabular-nums">
                        {formatRelativeTime(m.lastLoginAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form onSubmit={handleAddStaff} className="grid grid-cols-1 gap-3 sm:grid-cols-4 pt-3 border-t border-slate-100">
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Staff full name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
              />
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="staff@operator.ug"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
              />
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Manager">Manager</option>
                <option value="Cashier">Cashier</option>
                <option value="Network Technician">Network Technician</option>
                <option value="Owner">Owner</option>
              </select>
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Add Staff Account
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Super Admin Overview */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Registered Operators</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {allTenants.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">Multi-tenant isolated workspaces</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Platform MRR</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatUgx(totalMrr, 'UGX')}
              </div>
              <div className="mt-1 text-xs text-slate-500">Active SaaS subscriptions</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Total Managed Routers</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {allRouters.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {allRouters.filter((r) => r.status === 'Online').length} online globally
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Gross Hotspot Volume</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatUgx(
                  allPayments.filter((p) => p.status === 'Confirmed').reduce((s, p) => s + p.amountUgx, 0),
                  'UGX',
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">Across all operators</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-teal-600" />
                <h2 className="text-base font-semibold text-slate-900">Operator Tenants &amp; Subscriptions</h2>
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
                  {allTenants.map((t) => {
                    const rCount = allRouters.filter((r) => r.tenantId === t.id).length;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-semibold text-slate-900">{t.name}</div>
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
                              onSwitchTenant(t.id, false);
                              setTab('tenant');
                            }}
                            className="text-xs font-semibold text-teal-700 hover:underline"
                          >
                            Open Tenant
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Platform Audit Logs</h2>
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 10).map((log) => (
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
      )}
    </div>
  );
};
