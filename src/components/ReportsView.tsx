import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  ActiveSession,
  Customer,
  InternetPackage,
  MikroTikRouter,
  PaymentRecord,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { downloadCsv, formatDataSize, formatUgx } from '../utils/formatters';

interface ReportsViewProps {
  tenant: Tenant;
  routers: MikroTikRouter[];
  packages: InternetPackage[];
  vouchers: Voucher[];
  payments: PaymentRecord[];
  customers: Customer[];
  sessions: ActiveSession[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  tenant,
  routers,
  packages,
  vouchers,
  payments,
  customers,
  sessions,
}) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const confirmed = useMemo(() => payments.filter((p) => p.status === 'Confirmed'), [payments]);
  const nowMs = Date.now();

  const periodPayments = useMemo(() => {
    const windowMs =
      period === 'daily' ? 86_400_000 : period === 'weekly' ? 7 * 86_400_000 : 30 * 86_400_000;
    return confirmed.filter((p) => nowMs - new Date(p.createdAt).getTime() <= windowMs);
  }, [confirmed, nowMs, period]);

  const periodRevenue = useMemo(
    () => periodPayments.reduce((s, p) => s + p.amountUgx, 0),
    [periodPayments],
  );

  const methodBreakdown = useMemo(() => {
    const groups = {
      'MTN Mobile Money': 0,
      'Airtel Money': 0,
      'Manual Cash': 0,
    };
    periodPayments.forEach((p) => {
      groups[p.method] += p.amountUgx;
    });
    return Object.entries(groups);
  }, [periodPayments]);

  const packagePerformance = useMemo(() => {
    return packages.map((pkg) => {
      const pkgVouchers = vouchers.filter((v) => v.packageId === pkg.id);
      const pkgPayments = periodPayments.filter((p) => p.packageId === pkg.id);
      const rev = pkgPayments.reduce((s, p) => s + p.amountUgx, 0);
      return {
        pkg,
        generated: pkgVouchers.length,
        activeOrUsed: pkgVouchers.filter((v) => v.status === 'Active' || v.status === 'Expired').length,
        revenue: rev,
      };
    });
  }, [packages, periodPayments, vouchers]);

  const totalDataMb = useMemo(
    () =>
      vouchers.reduce((s, v) => s + v.dataUsedMb, 0) +
      sessions.reduce((s, ses) => s + ses.rxMb + ses.txMb, 0),
    [sessions, vouchers],
  );

  const handleExportReport = () => {
    downloadCsv(
      `mukleinifi-${tenant.slug}-${period}-report.csv`,
      ['Package', 'Price', 'Vouchers Generated', 'Redeemed', 'Period Revenue'],
      packagePerformance.map((row) => [
        row.pkg.name,
        row.pkg.priceUgx,
        row.generated,
        row.activeOrUsed,
        row.revenue,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports &amp; Analytics</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sales revenue, voucher redemption, customer usage, and MikroTik router performance
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                  period === p ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500 capitalize">{period} Sales Revenue</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(periodRevenue, tenant.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">{periodPayments.length} confirmed payments</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Voucher Redemption Rate</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {vouchers.length > 0
              ? `${Math.round((vouchers.filter((v) => v.status === 'Active' || v.status === 'Expired').length / vouchers.length) * 100)}%`
              : '0%'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {vouchers.filter((v) => v.status === 'Unused').length} unused remaining
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Customer Base</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {customers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">{sessions.length} currently connected</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Tracked Traffic Volume</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatDataSize(totalDataMb)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Across {routers.length} NAS routers</div>
        </div>
      </div>

      {/* Payment Channels & Package Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Revenue by Payment Channel</h2>
          <p className="mt-0.5 text-xs text-slate-500">MTN MoMo, Airtel Money, and Manual Cash</p>
          <div className="mt-5 space-y-4">
            {methodBreakdown.map(([method, amt]) => {
              const pct = periodRevenue > 0 ? Math.round((amt / periodRevenue) * 100) : 0;
              return (
                <div key={method}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700">{method}</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {formatUgx(amt, tenant.currency)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        method === 'MTN Mobile Money'
                          ? 'bg-amber-500'
                          : method === 'Airtel Money'
                          ? 'bg-red-600'
                          : 'bg-teal-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-2">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Package Sales &amp; Voucher Report</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Package</th>
                  <th className="px-4 py-3 font-medium text-right">Price</th>
                  <th className="px-4 py-3 font-medium text-right">Vouchers</th>
                  <th className="px-4 py-3 font-medium text-right">Redeemed</th>
                  <th className="px-6 py-3 font-medium text-right">Period Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {packagePerformance.map((row) => (
                  <tr key={row.pkg.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900">{row.pkg.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                      {formatUgx(row.pkg.priceUgx, tenant.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{row.generated}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{row.activeOrUsed}</td>
                    <td className="px-6 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatUgx(row.revenue, tenant.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Router Performance Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Router Performance &amp; Resource Report</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-6 py-3 font-medium">Router Name</th>
                <th className="px-4 py-3 font-medium">Host / Mode</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Active Sessions</th>
                <th className="px-4 py-3 font-medium text-right">CPU / Memory</th>
                <th className="px-6 py-3 font-medium text-right">Uptime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {routers.map((r) => {
                const activeCount = sessions.filter((s) => s.routerId === r.id).length;
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3">
                      <div className="font-medium text-slate-900">{r.name}</div>
                      <div className="text-[11px] text-slate-500">{r.boardName}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">
                      {r.host} · {r.integrationMode}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-medium ${r.status === 'Online' ? 'text-emerald-700' : 'text-red-600'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">{activeCount}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {r.cpuLoad}% / {r.memoryPct}%
                    </td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-600">{r.uptime}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
