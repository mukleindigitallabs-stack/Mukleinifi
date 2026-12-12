import React, { useMemo, useState } from 'react';
import { FileBarChart, FileSpreadsheet } from 'lucide-react';
import type {
  Customer,
  InternetPackage,
  PaymentRecord,
  ReportDownloadRecord,
  Tenant,
  Voucher,
  VoucherAgent,
} from '../types/mukleinifi';
import { downloadCsv, formatDateTime, formatUgx } from '../utils/formatters';

interface ReportsViewProps {
  tenant: Tenant;
  packages: InternetPackage[];
  vouchers: Voucher[];
  payments: PaymentRecord[];
  customers: Customer[];
  agents: VoucherAgent[];
  reportDownloads: ReportDownloadRecord[];
  onLogDownload: (input: {
    tenantId: string;
    reportTitle: string;
    format: 'CSV' | 'Excel';
    periodLabel: string;
  }) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  tenant,
  packages,
  vouchers,
  payments,
  customers,
  agents,
  reportDownloads,
  onLogDownload,
}) => {
  const [period, setPeriod] = useState<'This month' | 'Last 7 days' | 'Last 30 days' | 'This year'>('This month');
  const [voucherChannelFilter, setVoucherChannelFilter] = useState('All Channels');

  const periodDays = period === 'Last 7 days' ? 7 : period === 'Last 30 days' || period === 'This month' ? 30 : 365;
  const nowMs = Date.now();

  const confirmed = useMemo(() => payments.filter((p) => p.status === 'Confirmed'), [payments]);

  const currentPayments = useMemo(
    () => confirmed.filter((p) => nowMs - new Date(p.createdAt).getTime() <= periodDays * 86_400_000),
    [confirmed, nowMs, periodDays],
  );

  const prevPayments = useMemo(
    () =>
      confirmed.filter((p) => {
        const age = nowMs - new Date(p.createdAt).getTime();
        return age > periodDays * 86_400_000 && age <= periodDays * 2 * 86_400_000;
      }),
    [confirmed, nowMs, periodDays],
  );

  const revenue = currentPayments.reduce((s, p) => s + p.amountUgx, 0);
  const prevRevenue = prevPayments.reduce((s, p) => s + p.amountUgx, 0);
  const avgSale = currentPayments.length > 0 ? Math.round(revenue / currentPayments.length) : 0;
  const growthPct =
    prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : revenue > 0 ? 100 : 0;

  const triggerDownload = (
    reportTitle: string,
    format: 'CSV' | 'Excel',
    headers: string[],
    rows: Array<Array<string | number | boolean | null>>,
  ) => {
    const ext = format === 'Excel' ? 'xls.csv' : 'csv';
    const slug = reportTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`mukleinifi-${tenant.slug}-${slug}.${ext}`, headers, rows);
    onLogDownload({
      tenantId: tenant.id,
      reportTitle,
      format,
      periodLabel: period,
    });
  };

  const exportDailyEarnings = (format: 'CSV' | 'Excel') => {
    const map = new Map<string, { revenue: number; sales: number }>();
    currentPayments.forEach((p) => {
      const day = p.createdAt.slice(0, 10);
      const cur = map.get(day) || { revenue: 0, sales: 0 };
      map.set(day, { revenue: cur.revenue + p.amountUgx, sales: cur.sales + 1 });
    });
    triggerDownload(
      'How much did I earn each day?',
      format,
      ['Date', 'Transactions', `Revenue (${tenant.currency})`],
      Array.from(map.entries()).map(([date, info]) => [date, info.sales, info.revenue]),
    );
  };

  const exportTopPackages = (format: 'CSV' | 'Excel') => {
    triggerDownload(
      'Which packages earn the most?',
      format,
      ['Package', 'Price', 'Sales Count', `Revenue (${tenant.currency})`],
      packages.map((pkg) => {
        const list = currentPayments.filter((p) => p.packageId === pkg.id);
        return [pkg.name, pkg.priceUgx, list.length, list.reduce((s, p) => s + p.amountUgx, 0)];
      }),
    );
  };

  const exportVoucherLifecycle = (format: 'CSV' | 'Excel') => {
    const list = vouchers.filter(
      (v) => voucherChannelFilter === 'All Channels' || (v.saleChannel || 'Available') === voucherChannelFilter,
    );
    triggerDownload(
      'What happened to every voucher?',
      format,
      ['Code', 'PIN', 'Channel', 'Status', 'Synced', 'Data Used (MB)', 'Phone', 'Created'],
      list.map((v) => [
        v.code,
        v.password,
        v.saleChannel || 'Available',
        v.status,
        v.syncedToMikrotik ? 'Yes' : 'No',
        v.dataUsedMb,
        v.customerPhone || '',
        v.createdAt,
      ]),
    );
  };

  const exportCustomers = (format: 'CSV' | 'Excel') => {
    triggerDownload(
      'Who are my customers?',
      format,
      ['Name', 'Phone', 'Status', 'Vouchers Bought', `Total Spent (${tenant.currency})`, 'Loyalty Points'],
      customers.map((c) => [
        c.name,
        c.phone,
        c.status || 'Active',
        c.vouchersCount,
        c.totalSpentUgx,
        c.loyaltyPoints || 0,
      ]),
    );
  };

  const exportAgentSettlements = (format: 'CSV' | 'Excel') => {
    triggerDownload(
      'What have my agents paid in?',
      format,
      ['Agent', 'Phone', 'Location', 'Expected', 'Paid In', 'Outstanding Balance'],
      agents.map((a) => [
        a.name,
        a.phone,
        a.location,
        a.amountExpectedUgx,
        a.amountPaidUgx,
        Math.max(0, a.amountExpectedUgx - a.amountPaidUgx),
      ]),
    );
  };

  const exportAgentCommissions = (format: 'CSV' | 'Excel') => {
    triggerDownload(
      'What have my agents earned?',
      format,
      ['Agent', 'Vouchers Sold', 'Commission %', `Gross Sales (${tenant.currency})`, `Commission Earned (${tenant.currency})`],
      agents.map((a) => [
        a.name,
        a.vouchersSold,
        `${a.commissionPct}%`,
        a.amountExpectedUgx,
        Math.round((a.amountExpectedUgx * a.commissionPct) / 100),
      ]),
    );
  };

  const reportCards = [
    {
      title: 'How much did I earn each day?',
      subtitle: 'Daily breakdown of confirmed Mobile Money & walk-in voucher collections.',
      onExport: exportDailyEarnings,
    },
    {
      title: 'Which packages earn the most?',
      subtitle: 'Rank packages by sales count, average price, and total revenue contribution.',
      onExport: exportTopPackages,
    },
    {
      title: 'What happened to every voucher?',
      subtitle: 'Full voucher audit trail from batch generation to first login and expiry.',
      hasFilter: true,
      onExport: exportVoucherLifecycle,
    },
    {
      title: 'Who are my customers?',
      subtitle: 'Subscriber directory with phone numbers, lifetime spend, and loyalty balances.',
      onExport: exportCustomers,
    },
    {
      title: 'What have my agents paid in?',
      subtitle: 'Reconcile cash collections submitted by field voucher resellers.',
      onExport: exportAgentSettlements,
    },
    {
      title: 'What have my agents earned?',
      subtitle: 'Calculate agent sales commissions based on sold voucher batches.',
      onExport: exportAgentCommissions,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Financial, voucher, customer, and field agent exports in CSV &amp; Excel-ready formats
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-500">Period:</label>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as typeof period)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="This month">This month</option>
            <option value="Last 7 days">Last 7 days</option>
            <option value="Last 30 days">Last 30 days</option>
            <option value="This year">This year</option>
          </select>
        </div>
      </div>

      {/* Overview */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Overview</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">Revenue</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatUgx(revenue, tenant.currency)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">Sales</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {currentPayments.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">Average sale</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatUgx(avgSale, tenant.currency)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="text-xs font-medium text-slate-500">Compared with previous period</div>
            <div
              className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                growthPct >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {growthPct >= 0 ? `+${growthPct}%` : `${growthPct}%`}
            </div>
          </div>
        </div>
      </div>

      {/* Download a report */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Download a report</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {reportCards.map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                  <FileBarChart className="h-4 w-4 shrink-0 text-teal-600" />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{card.subtitle}</p>
                {card.hasFilter && (
                  <div className="mt-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Include vouchers by
                    </label>
                    <select
                      value={voucherChannelFilter}
                      onChange={(e) => setVoucherChannelFilter(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="All Channels">All Channels</option>
                      <option value="Available">Available</option>
                      <option value="Online Sales">Online Sales</option>
                      <option value="Walk-in Sales">Walk-in Sales</option>
                      <option value="Free Trial">Free Trial</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => card.onExport('Excel')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => card.onExport('CSV')}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>CSV</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent downloads */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent downloads</h2>
          <span className="text-xs text-slate-500">Files expire after 60 days</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-6 py-3 font-medium">Report</th>
                <th className="px-4 py-3 font-medium">Format</th>
                <th className="px-4 py-3 font-medium">Period</th>
                <th className="px-4 py-3 font-medium">Downloaded By</th>
                <th className="px-6 py-3 font-medium text-right">Generated At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportDownloads.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3 font-medium text-slate-900">{d.reportTitle}</td>
                  <td className="px-4 py-3 font-mono text-teal-700">{d.format}</td>
                  <td className="px-4 py-3 text-slate-600">{d.periodLabel}</td>
                  <td className="px-4 py-3 text-slate-700">{d.downloadedBy}</td>
                  <td className="px-6 py-3 text-right text-slate-500 tabular-nums">
                    {formatDateTime(d.downloadedAt)}
                  </td>
                </tr>
              ))}
              {reportDownloads.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No exports generated yet. Click Excel or CSV on any report above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
