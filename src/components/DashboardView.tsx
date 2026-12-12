import React, { useMemo } from 'react';
import { ArrowUpRight, Router, Ticket, Users, Wallet, Wifi } from 'lucide-react';
import type {
  ActiveSession,
  InternetPackage,
  MikroTikRouter,
  PaymentRecord,
  RouterEvent,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { formatRelativeTime, formatUgx } from '../utils/formatters';

interface DashboardViewProps {
  tenant: Tenant;
  routers: MikroTikRouter[];
  packages: InternetPackage[];
  vouchers: Voucher[];
  sessions: ActiveSession[];
  payments: PaymentRecord[];
  routerEvents: RouterEvent[];
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  tenant,
  routers,
  packages,
  vouchers,
  sessions,
  payments,
  routerEvents,
  onNavigate,
}) => {
  const confirmedPayments = useMemo(
    () => payments.filter((p) => p.status === 'Confirmed'),
    [payments],
  );
  const totalRevenue = useMemo(
    () => confirmedPayments.reduce((sum, p) => sum + p.amountUgx, 0),
    [confirmedPayments],
  );
  const activeVouchersCount = useMemo(
    () => vouchers.filter((v) => v.status === 'Active').length,
    [vouchers],
  );
  const unusedVouchersCount = useMemo(
    () => vouchers.filter((v) => v.status === 'Unused').length,
    [vouchers],
  );
  const onlineRoutersCount = useMemo(
    () => routers.filter((r) => r.status === 'Online').length,
    [routers],
  );
  const offlineRoutersCount = routers.length - onlineRoutersCount;

  const revenueByDay = useMemo(() => {
    const days: Array<{ label: string; amount: number; count: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayKey = d.toISOString().slice(0, 10);
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
      const matching = confirmedPayments.filter((p) => p.createdAt.slice(0, 10) === dayKey);
      days.push({
        label: dayLabel,
        amount: matching.reduce((s, p) => s + p.amountUgx, 0),
        count: matching.length,
      });
    }
    return days;
  }, [confirmedPayments]);

  const maxDailyRevenue = Math.max(15000, ...revenueByDay.map((d) => d.amount));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {tenant.name} Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {tenant.city}, {tenant.country} · {tenant.plan} Plan · {onlineRoutersCount} of {routers.length} routers reachable
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('vouchers')}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Generate Vouchers
          </button>
          <button
            type="button"
            onClick={() => onNavigate('portal')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            <span>Open Captive Portal</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Confirmed Revenue</span>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(totalRevenue, tenant.currency)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {confirmedPayments.length} verified transactions
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Hotspot Sessions</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {sessions.length}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span className="text-emerald-700 font-medium">{activeVouchersCount} active</span>
            <span aria-hidden="true"> · </span>
            <span>{packages.filter((p) => p.active).length} active packages</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Voucher Inventory</span>
            <Ticket className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {vouchers.length}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span className="tabular-nums">{unusedVouchersCount} ready</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{vouchers.filter((v) => !v.syncedToMikrotik).length} pending sync</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>MikroTik Routers</span>
            <Router className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {onlineRoutersCount} / {routers.length}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span className="text-emerald-700 font-medium">{onlineRoutersCount} Online</span>
            <span aria-hidden="true"> · </span>
            <span className={offlineRoutersCount > 0 ? 'text-red-600 font-medium' : 'text-slate-500'}>
              {offlineRoutersCount} Offline
            </span>
          </div>
        </div>
      </div>

      {/* Main Analytics & Router Status */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">7-Day Sales Performance</h2>
              <p className="text-xs text-slate-500">Confirmed voucher &amp; mobile-money collections ({tenant.currency})</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              View full reports
            </button>
          </div>

          <div className="mt-6">
            <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
              {revenueByDay.map((day) => {
                const heightPct = day.amount === 0 ? 4 : Math.max(10, Math.round((day.amount / maxDailyRevenue) * 100));
                return (
                  <div key={day.label} className="flex flex-col items-center justify-end h-full gap-2">
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {day.amount > 0 ? `${Math.round(day.amount / 1000)}k` : '0'}
                    </span>
                    <div className="w-full max-w-[44px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          day.amount > 0 ? 'bg-teal-600' : 'bg-slate-100'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`${day.label}: ${formatUgx(day.amount, tenant.currency)} (${day.count} tx)`}
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-600">{day.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Router Fleet Status</h2>
            <button
              type="button"
              onClick={() => onNavigate('routers')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Manage
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {routers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No MikroTik routers registered yet.
              </div>
            ) : (
              routers.map((router) => (
                <div key={router.id} className="flex items-center justify-between py-3 first:pt-1 last:pb-1">
                  <div className="min-w-0 pr-3">
                    <div className="truncate text-sm font-medium text-slate-900">{router.name}</div>
                    <div className="mt-0.5 font-mono text-xs text-slate-500 truncate">
                      {router.host}:{router.apiPort} · {router.integrationMode}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-semibold ${
                        router.status === 'Online' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {router.status}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                      {router.status === 'Online' ? `CPU ${router.cpuLoad}%` : 'Unreachable'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions & Live Network Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              All payments
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.slice(0, 5).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3">
                      <div className="font-mono font-medium text-slate-900">{p.reference}</div>
                      <div className="text-[11px] text-slate-500">{p.customerName}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{p.method}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${
                          p.status === 'Confirmed'
                            ? 'text-emerald-700'
                            : p.status === 'Pending'
                            ? 'text-amber-700'
                            : 'text-red-600'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatUgx(p.amountUgx, tenant.currency)}
                    </td>
                  </tr>
                ))}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                      No payment records yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Network Activity</h2>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Wifi className="h-3.5 w-3.5 text-teal-600" />
              <span>RouterOS &amp; RADIUS</span>
            </span>
          </div>
          <div className="divide-y divide-slate-100 px-6">
            {routerEvents.slice(0, 6).map((evt) => (
              <div key={evt.id} className="flex items-start justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">
                    {evt.routerName} · <span className="font-normal text-slate-600">{evt.type}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 truncate">{evt.message}</p>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-xs font-medium ${
                      evt.status === 'Success'
                        ? 'text-emerald-700'
                        : evt.status === 'Warning'
                        ? 'text-amber-700'
                        : 'text-red-600'
                    }`}
                  >
                    {evt.status}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {formatRelativeTime(evt.timestamp)}
                  </div>
                </div>
              </div>
            ))}
            {routerEvents.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                Test router connectivity or sync vouchers to record network events.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
