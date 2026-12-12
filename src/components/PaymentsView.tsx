import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Plus, Search } from 'lucide-react';
import type {
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  PaymentMethod,
  PaymentRecord,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { downloadCsv, formatDateTime, formatUgx } from '../utils/formatters';

interface PaymentsViewProps {
  tenant: Tenant;
  payments: PaymentRecord[];
  packages: InternetPackage[];
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  vouchers: Voucher[];
  onRecordPayment: (input: {
    tenantId: string;
    method: PaymentMethod;
    phone: string;
    customerName: string;
    packageId: string;
    siteId: string;
    routerId: string;
    existingVoucherCode?: string;
  }) => Promise<{ payment: PaymentRecord; voucherCode: string }>;
  onVerifyPending: (paymentId: string) => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  tenant,
  payments,
  packages,
  sites,
  routers,
  vouchers,
  onRecordPayment,
  onVerifyPending,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [methodFilter, setMethodFilter] = useState<'All' | PaymentMethod>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [method, setMethod] = useState<PaymentMethod>('MTN Mobile Money');
  const [phone, setPhone] = useState('+256 772 ');
  const [customerName, setCustomerName] = useState('');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [existingVoucherCode, setExistingVoucherCode] = useState('');

  const unusedVouchers = useMemo(
    () => vouchers.filter((v) => v.status === 'Unused'),
    [vouchers],
  );

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'All' && p.method !== methodFilter) return false;
      if (!q) return true;
      return (
        p.reference.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        (p.voucherCode && p.voucherCode.toLowerCase().includes(q))
      );
    });
  }, [methodFilter, payments, searchQuery]);

  const totalConfirmed = useMemo(
    () => payments.filter((p) => p.status === 'Confirmed').reduce((s, p) => s + p.amountUgx, 0),
    [payments],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setSubmitting(true);
    try {
      const res = await onRecordPayment({
        tenantId: tenant.id,
        method,
        phone,
        customerName,
        packageId: packageId || packages[0]?.id || '',
        siteId: siteId || sites[0]?.id || '',
        routerId: routerId || routers[0]?.id || '',
        existingVoucherCode: existingVoucherCode || undefined,
      });
      setShowForm(false);
      setCustomerName('');
      setExistingVoucherCode('');
      setBanner(
        `Payment ${res.payment.reference} confirmed (${formatUgx(res.payment.amountUgx, tenant.currency)}). Linked to voucher ${res.voucherCode}.`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      `mukleinifi-${tenant.slug}-payments.csv`,
      ['Reference', 'Method', 'Amount', 'Phone', 'Customer', 'Voucher Code', 'Status', 'Date'],
      filteredPayments.map((p) => [
        p.reference,
        p.method,
        p.amountUgx,
        p.phone,
        p.customerName,
        p.voucherCode || '',
        p.status,
        p.createdAt,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payments &amp; Billing</h1>
          <p className="mt-1 text-sm text-slate-500">
            MTN Mobile Money, Airtel Money, and manual cash collections · Confirmed total{' '}
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {formatUgx(totalConfirmed, tenant.currency)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showForm ? 'Close Form' : 'Record / Initiate Payment'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Initiate Mobile Money or Record Cash Payment
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Channel</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="MTN Mobile Money">MTN Mobile Money</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Manual Cash">Manual Cash Payment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Phone</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 123 456"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Optional customer name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Internet Package</label>
              <select
                value={packageId || packages[0]?.id || ''}
                onChange={(e) => setPackageId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatUgx(p.priceUgx, tenant.currency)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Link Voucher (Optional)</label>
              <select
                value={existingVoucherCode}
                onChange={(e) => setExistingVoucherCode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="">Auto-issue new synced voucher</option>
                {unusedVouchers.slice(0, 30).map((v) => (
                  <option key={v.id} value={v.code}>
                    {v.code} (Unused)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Router / Site</label>
              <select
                value={routerId || routers[0]?.id || ''}
                onChange={(e) => {
                  const r = routers.find((item) => item.id === e.target.value);
                  setRouterId(e.target.value);
                  if (r) setSiteId(r.siteId);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {submitting ? 'Processing...' : method === 'Manual Cash' ? 'Record Cash Payment' : 'Initiate & Verify Payment'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {(['All', 'MTN Mobile Money', 'Airtel Money', 'Manual Cash'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                methodFilter === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reference, phone, voucher..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-500">
                <th className="px-6 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">Customer &amp; Phone</th>
                <th className="px-4 py-3 font-medium">Channel</th>
                <th className="px-4 py-3 font-medium">Linked Voucher</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-6 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5">
                    <div className="font-mono font-semibold text-slate-900">{p.reference}</div>
                    <div className="text-[11px] text-slate-500">{p.recordedBy}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-slate-900">{p.customerName}</div>
                    <div className="font-mono text-[11px] text-slate-500">{p.phone}</div>
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">{p.method}</td>
                  <td className="px-4 py-3.5 font-mono font-medium text-slate-800">
                    {p.voucherCode || '—'}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`font-semibold ${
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
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatUgx(p.amountUgx, tenant.currency)}
                  </td>
                  <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatDateTime(p.createdAt)}</td>
                  <td className="px-6 py-3.5 text-right">
                    {p.status === 'Pending' ? (
                      <button
                        type="button"
                        onClick={() => onVerifyPending(p.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Verify &amp; Issue</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">Verified</span>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-slate-500">
                    No transactions match this filter.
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
