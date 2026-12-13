import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Download, Loader2, Plus, RefreshCw, XCircle } from 'lucide-react';
import type {
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  PaymentMethod,
  PaymentRecord,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { detectUgandaMobileNetwork, downloadCsv, formatDateTime, formatUgx } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, SegmentedTabs, TableSearchBar } from './shared/TableShell';

interface GatewayStatusSummary {
  primaryProvider: string | null;
  collections?: {
    marzpayConfigured?: boolean;
    anyConfigured?: boolean;
  };
}

interface PaymentsViewProps {
  tenant: Tenant;
  payments: PaymentRecord[];
  packages: InternetPackage[];
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  vouchers: Voucher[];
  initialPackageId?: string;
  initialShowForm?: boolean;
  onRecordPayment: (input: {
    tenantId: string;
    method: PaymentMethod;
    phone: string;
    customerName: string;
    packageId: string;
    siteId: string;
    routerId: string;
    existingVoucherCode?: string;
  }) => Promise<{
    payment: PaymentRecord;
    voucherCode: string | null;
    gatewayConfigured?: boolean;
    message?: string | null;
  }>;
  onVerifyPending: (paymentId: string) => void;
  onMarkPendingFailed: (paymentId: string) => void;
  onCheckGatewayStatus?: (paymentId: string) => Promise<{
    status: PaymentRecord['status'];
    voucherCode: string | null;
    message: string;
  }>;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  tenant,
  payments,
  packages,
  sites,
  routers,
  vouchers,
  initialPackageId,
  initialShowForm = false,
  onRecordPayment,
  onVerifyPending,
  onMarkPendingFailed,
  onCheckGatewayStatus,
}) => {
  const [showForm, setShowForm] = useState(initialShowForm);
  const [statusTab, setStatusTab] = useState<'Confirmed' | 'Pending' | 'Failed'>('Confirmed');
  const [searchQuery, setSearchQuery] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const [checkingPaymentId, setCheckingPaymentId] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatusSummary | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'pending' | 'error'; text: string } | null>(null);

  const [method, setMethod] = useState<PaymentMethod>('MTN Mobile Money');
  const [phone, setPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [packageId, setPackageId] = useState(initialPackageId || packages[0]?.id || '');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [existingVoucherCode, setExistingVoucherCode] = useState('');

  const unusedVouchers = useMemo(() => vouchers.filter((v) => v.status === 'Unused'), [vouchers]);

  useEffect(() => {
    let cancelled = false;
    fetch('/v1/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok) {
          setGatewayStatus(data);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const kpis = useMemo(() => {
    const now = Date.now();
    const dayAgo = now - 86_400_000;
    const weekAgo = now - 7 * 86_400_000;
    const monthAgo = now - 30 * 86_400_000;
    const confirmed = payments.filter((p) => p.status === 'Confirmed');

    return {
      todayOnline: confirmed
        .filter((p) => p.method !== 'Manual Cash' && new Date(p.createdAt).getTime() >= dayAgo)
        .reduce((s, p) => s + p.amountUgx, 0),
      todayWalkin: confirmed
        .filter((p) => p.method === 'Manual Cash' && new Date(p.createdAt).getTime() >= dayAgo)
        .reduce((s, p) => s + p.amountUgx, 0),
      weekly: confirmed
        .filter((p) => new Date(p.createdAt).getTime() >= weekAgo)
        .reduce((s, p) => s + p.amountUgx, 0),
      monthly: confirmed
        .filter((p) => new Date(p.createdAt).getTime() >= monthAgo)
        .reduce((s, p) => s + p.amountUgx, 0),
    };
  }, [payments]);

  const counts = useMemo(
    () => ({
      Confirmed: payments.filter((p) => p.status === 'Confirmed').length,
      Pending: payments.filter((p) => p.status === 'Pending').length,
      Failed: payments.filter((p) => p.status === 'Failed').length,
    }),
    [payments],
  );

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (p.status !== statusTab) return false;
      if (!q) return true;
      return (
        p.reference.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        (p.paymentNumber && p.paymentNumber.toLowerCase().includes(q)) ||
        (p.voucherCode && p.voucherCode.toLowerCase().includes(q))
      );
    });
  }, [payments, searchQuery, statusTab]);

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
      if (res.payment.status === 'Pending') {
        setStatusTab('Pending');
        setBanner({
          type: 'pending',
          text:
            res.message ||
            `Payment ${res.payment.reference} is pending verification. No voucher has been issued yet.`,
        });
      } else {
        setStatusTab('Confirmed');
        setBanner({
          type: 'success',
          text: `Payment ${res.payment.reference} confirmed (${formatUgx(res.payment.amountUgx, tenant.currency)}). Linked to voucher ${res.voucherCode || '—'}.`,
        });
      }
    } catch (error) {
      setBanner({
        type: 'error',
        text: error instanceof Error ? error.message : 'Payment could not be recorded. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckStatus = async (payment: PaymentRecord) => {
    if (!onCheckGatewayStatus) return;
    setCheckingPaymentId(payment.id);
    try {
      const result = await onCheckGatewayStatus(payment.id);
      if (result.status === 'Confirmed') {
        setStatusTab('Confirmed');
        setBanner({
          type: 'success',
          text: `Payment ${payment.reference} confirmed! Voucher ${result.voucherCode || '—'} issued automatically.`,
        });
      } else if (result.status === 'Failed') {
        setStatusTab('Failed');
        setBanner({
          type: 'error',
          text: `Payment ${payment.reference} failed: ${result.message}`,
        });
      } else {
        setBanner({
          type: 'pending',
          text: `${payment.reference}: ${result.message}`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to check gateway status.',
      });
    } finally {
      setCheckingPaymentId(null);
    }
  };

  const handleExport = () => {
    downloadCsv(
      `mukleinifi-${tenant.slug}-payments.csv`,
      ['User', 'Phone', 'Name', 'Voucher', 'Payment No.', 'Reference', 'Amount', 'Type', 'Paid At', 'Status'],
      filteredPayments.map((p) => [
        p.userCode || 'GUEST',
        p.phone,
        p.customerName,
        p.voucherCode || '',
        p.paymentNumber || '',
        p.reference,
        p.amountUgx,
        p.paymentType || 'Voucher',
        p.createdAt,
        p.status,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payments</h1>
          <p className="mt-1 text-sm text-slate-500">
            MTN Mobile Money, Airtel Money, and manual walk-in cash collections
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
            <span>{showForm ? 'Close Form' : 'Record Payment'}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Today&apos;s Revenue (Online)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(kpis.todayOnline, tenant.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">MTN MoMo &amp; Airtel Money</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Today&apos;s Revenue (Walk-in)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(kpis.todayWalkin, tenant.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Desk &amp; agent cash receipts</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Weekly Revenue</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatUgx(kpis.weekly, tenant.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Last 7 days confirmed</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Monthly Revenue</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatUgx(kpis.monthly, tenant.currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Last 30 days confirmed</div>
        </div>
      </div>

      {banner && (
        <div className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${banner.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : banner.type === 'pending' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-red-200 bg-red-50 text-red-800'}`}>
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-slate-900">Record a Payment</h2>
            {gatewayStatus && (
              <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${gatewayStatus.collections?.anyConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                {gatewayStatus.collections?.marzpayConfigured
                  ? 'MarzPay Active (MTN MoMo & Airtel Money)'
                  : gatewayStatus.collections?.anyConfigured
                  ? 'Mobile Money Gateway Active'
                  : 'Manual Verification Mode'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {gatewayStatus?.collections?.anyConfigured
              ? 'Cash is confirmed immediately. MarzPay collects for both MTN MoMo and Airtel Money, triggering a live PIN prompt on the customer phone and issuing the voucher once confirmed.'
              : 'Cash is confirmed when recorded. Configure MarzPay credentials on the server to collect live MTN MoMo and Airtel Money payments automatically.'}
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Channel</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="MTN Mobile Money">MTN Mobile Money (MarzPay)</option>
                <option value="Airtel Money">Airtel Money (MarzPay)</option>
                <option value="Manual Cash">Manual Cash Payment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Customer Phone</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => {
                  const nextPhone = e.target.value;
                  setPhone(nextPhone);
                  if (method !== 'Manual Cash') {
                    const detected = detectUgandaMobileNetwork(nextPhone);
                    if (detected) setMethod(detected);
                  }
                }}
                placeholder="0772 / 0752 or +256 7XX XXX XXX"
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
              {submitting
                ? 'Processing...'
                : method === 'Manual Cash'
                ? 'Record Cash Payment'
                : gatewayStatus?.collections?.anyConfigured
                ? 'Send Mobile Money Prompt'
                : 'Create Pending Payment'}
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={statusTab}
        onChange={(id) => setStatusTab(id as typeof statusTab)}
        tabs={[
          { id: 'Confirmed', label: 'Completed', count: counts.Confirmed },
          { id: 'Pending', label: 'Pending', count: counts.Pending },
          { id: 'Failed', label: 'Failed attempts', count: counts.Failed },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search user, phone, payment no., reference, voucher..."
          rightSlot={<span>{filteredPayments.length} record(s)</span>}
        />

        {filteredPayments.length === 0 ? (
          <EmptyTableState title="No payments" description="No transactions match this tab or search query." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">User</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Voucher</th>
                    <th className="px-4 py-3 font-medium">Payment No.</th>
                    <th className="px-4 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium text-center">Checked</th>
                    <th className="px-4 py-3 font-medium">Paid At</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.slice(0, perPage).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono text-slate-700">{p.userCode || 'GUEST'}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-700">{p.phone}</td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">{p.customerName}</td>
                      <td className="px-4 py-3.5 font-mono font-semibold text-slate-800">{p.voucherCode || '—'}</td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600">{p.paymentNumber || p.id.toUpperCase()}</td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600">{p.reference}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatUgx(p.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{p.paymentType || 'Voucher'}</td>
                      <td className="px-4 py-3.5 text-center">
                        {p.checked !== false ? (
                          <Check className="inline h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatDateTime(p.createdAt)}</td>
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
                      <td className="px-5 py-3.5 text-right">
                        {p.status === 'Pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            {p.method !== 'Manual Cash' && onCheckGatewayStatus && (
                              <button
                                type="button"
                                disabled={checkingPaymentId === p.id}
                                onClick={() => void handleCheckStatus(p)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                                title="Query live Mobile Money gateway status"
                              >
                                {checkingPaymentId === p.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <RefreshCw className="h-3 w-3" />
                                )}
                                <span>Check Status</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const verified = window.confirm(`Confirm that you have received UGX ${p.amountUgx.toLocaleString()} for ${p.reference}. This will issue or link the voucher.`);
                                if (verified) onVerifyPending(p.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
                              title="Verify payment receipt, then issue access"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Confirm &amp; Issue</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const failed = window.confirm(`Mark payment ${p.reference} as failed? No voucher will be issued.`);
                                if (failed) onMarkPendingFailed(p.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                              title="Mark payment as failed"
                            >
                              <XCircle className="h-3 w-3" />
                              <span>Failed</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">{p.method}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filteredPayments.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};
