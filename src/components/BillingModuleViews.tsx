import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  Printer,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';
import type {
  BillingDocument,
  PaymentMethod,
  PaymentRecord,
  SubscriptionPayment,
  SubscriptionPlan,
  Tenant,
  TenantSettings,
} from '../types/mukleinifi';
import { formatDateTime } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, TableSearchBar } from './shared/TableShell';

// ============================================================================
// 1. BILLING & SUBSCRIPTION VIEW
// ============================================================================
interface BillingSubscriptionViewProps {
  tenant: Tenant;
  settings: TenantSettings;
  customerPayments: PaymentRecord[];
  subscriptionPayments: SubscriptionPayment[];
  onPaySubscription: (input: {
    tenantId: string;
    method: PaymentMethod;
    amountUgx: number;
    plan: SubscriptionPlan;
  }) => void;
  onToggleAutoPay: (enabled: boolean) => void;
  onViewPaymentHistory: () => void;
}

export const BillingSubscriptionView: React.FC<BillingSubscriptionViewProps> = ({
  tenant,
  settings,
  customerPayments,
  subscriptionPayments,
  onPaySubscription,
  onToggleAutoPay,
  onViewPaymentHistory,
}) => {
  const { formatMoney } = usePrivacy();
  const [showPayModal, setShowPayModal] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [plan, setPlan] = useState<SubscriptionPlan>(tenant.plan);
  const [method, setMethod] = useState<PaymentMethod>('MTN Mobile Money');

  const planFees: Record<SubscriptionPlan, number> = {
    Starter: 75000,
    Growth: 180000,
    Enterprise: 350000,
  };

  const confirmedSales = useMemo(
    () => customerPayments.filter((p) => p.status === 'Confirmed'),
    [customerPayments],
  );
  const totalSales = confirmedSales.reduce((s, p) => s + p.amountUgx, 0);
  const thisMonthSales = confirmedSales
    .filter((p) => Date.now() - new Date(p.createdAt).getTime() <= 30 * 86_400_000)
    .reduce((s, p) => s + p.amountUgx, 0);
  const momoSales = confirmedSales
    .filter((p) => p.method !== 'Manual Cash')
    .reduce((s, p) => s + p.amountUgx, 0);

  const trialEndsIso = useMemo(
    () => tenant.trialEndsAt || new Date(Date.now() + 14 * 86_400_000).toISOString(),
    [tenant.trialEndsAt],
  );

  const trialDaysLeft = useMemo(() => {
    const diff = new Date(trialEndsIso).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / 86_400_000));
  }, [trialEndsIso]);

  const totalSubPaid = subscriptionPayments
    .filter((p) => p.status === 'Confirmed')
    .reduce((s, p) => s + p.amountUgx, 0);
  const successfulSubCount = subscriptionPayments.filter((p) => p.status === 'Confirmed').length;
  const lastSubPayment = subscriptionPayments[0] || null;
  const balanceDue = tenant.subscriptionStatus === 'Suspended' ? tenant.monthlyFeeUgx : 0;

  const filteredSubPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptionPayments.filter(
      (p) =>
        !q ||
        p.reference.toLowerCase().includes(q) ||
        p.plan.toLowerCase().includes(q) ||
        p.method.toLowerCase().includes(q),
    );
  }, [search, subscriptionPayments]);

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Billing &amp; Subscription</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your monthly subscription and payment history
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPayModal((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Renew / Pay Ahead</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleAutoPay(!settings.autoSubscriptionPayment)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              settings.autoSubscriptionPayment
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>
              {settings.autoSubscriptionPayment ? 'Disable automatic payment' : 'Enable automatic payment'}
            </span>
          </button>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Subscription Status</div>
          <div
            className={`mt-2 text-lg font-semibold ${
              tenant.subscriptionStatus === 'Active' ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {tenant.subscriptionStatus}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {tenant.subscriptionStatus === 'Trial'
              ? `${trialDaysLeft} days remaining`
              : `${tenant.plan} Plan`}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Mobile Money Sales Balance</div>
          <div className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatMoney(momoSales, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Mobile Money collected balance
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">This Month Sales</div>
          <div className="mt-2 font-mono text-lg font-semibold text-teal-700 tabular-nums">
            {formatMoney(thisMonthSales, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Voucher revenue this month</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Sales</div>
          <div className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatMoney(totalSales, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">All-time voucher revenue</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Monthly Fee</div>
          <div className="mt-2 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatMoney(tenant.monthlyFeeUgx, tenant.currency)}
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            <span>{balanceDue === 0 ? 'No balance due' : `Due: ${formatMoney(balanceDue, tenant.currency)}`}</span>
          </div>
        </div>
      </div>

      {showPayModal && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onPaySubscription({
              tenantId: tenant.id,
              method,
              amountUgx: planFees[plan],
              plan,
            });
            setShowPayModal(false);
          }}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Renew or Upgrade Subscription</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subscription Plan</label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as SubscriptionPlan)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Starter">Starter — {formatMoney(75000, tenant.currency)}/mo</option>
                <option value="Growth">Growth — {formatMoney(180000, tenant.currency)}/mo</option>
                <option value="Enterprise">Enterprise — {formatMoney(350000, tenant.currency)}/mo</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="MTN Mobile Money">MTN Mobile Money</option>
                <option value="Airtel Money">Airtel Money</option>
              </select>
            </div>
            <div className="flex items-end">
              <button type="submit" className="w-full rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
                Request {formatMoney(planFees[plan], tenant.currency)} Payment
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Subscription Details Card (with 3 inner panels matching screenshots) */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Sparkles className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Subscription Details</h2>
            <p className="text-xs text-slate-500">Your current subscription plan and billing information</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
          {/* Account Status Panel */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <h3 className="font-semibold text-slate-900">Account Status</h3>
            <div className="space-y-2.5">
              <div>
                <div className="text-[11px] text-slate-500 mb-1">Status</div>
                <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                  <Clock className="h-3 w-3" />
                  <span>{tenant.subscriptionStatus}</span>
                </span>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 mb-1">
                  {tenant.subscriptionStatus === 'Trial' ? 'Trial Progress' : 'Plan Tier'}
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                  {tenant.subscriptionStatus === 'Trial' ? `${trialDaysLeft} days` : `${tenant.plan} (${tenant.routerQuota} routers)`}
                </span>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 mb-1">Trial Ends</div>
                <div className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <Calendar className="h-3.5 w-3.5 text-amber-600" />
                  <span>{formatShortDate(trialEndsIso)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Fee Panel */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <h3 className="font-semibold text-slate-900">Monthly Fee</h3>
            <div className="space-y-2.5">
              <div>
                <div className="text-[11px] text-slate-500 mb-1">Fee</div>
                <div className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  <span>{formatMoney(tenant.monthlyFeeUgx, tenant.currency)}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 mb-1">Billing Model</div>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Subscription</span>
                </span>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 mb-0.5">Info</div>
                <div className="text-slate-600">Flat monthly fee - no commission on sales</div>
              </div>
            </div>
          </div>

          {/* Balance Due Panel */}
          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <h3 className="font-semibold text-slate-900">Balance Due</h3>
            <div className="space-y-2.5">
              <div>
                <div className="text-[11px] text-slate-500 mb-1">Amount</div>
                <div className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{formatMoney(balanceDue, tenant.currency)}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 mb-1">Status</div>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{balanceDue === 0 ? 'All Paid Up!' : 'Payment Required'}</span>
                </span>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 mb-0.5">Last Payment</div>
                <div className="text-slate-600">
                  {lastSubPayment ? formatShortDate(lastSubPayment.paidAt) : 'No payments yet'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Account Summary + Payment History Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            onClick={() => setSummaryOpen((p) => !p)}
            aria-expanded={summaryOpen}
            className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-slate-50/70 transition-colors"
          >
            <span className="text-sm font-semibold text-slate-900">Account Summary</span>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${summaryOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {summaryOpen && (
            <div className="border-t border-slate-100 px-6 py-4 grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500 mb-1">Member Since</div>
                <div className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                  <Calendar className="h-3.5 w-3.5 text-amber-600" />
                  <span>{formatShortDate(tenant.createdAt)}</span>
                </div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Total Paid</div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatMoney(totalSubPaid, tenant.currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Billing Model</div>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  Subscription
                </span>
              </div>
              <div>
                <div className="text-slate-500 mb-1">Router Quota</div>
                <div className="font-mono font-semibold text-slate-900">
                  Up to {tenant.routerQuota} routers
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-500 mb-1">Primary Billing Phone</div>
                <div className="font-mono text-slate-800">{settings.primaryWithdrawalPhone || tenant.phone}</div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4 text-xs">
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Payment History</h2>
              <p className="text-slate-500">Your subscription payment records</p>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div>
                <div className="text-[11px] text-slate-500">Total Paid</div>
                <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatMoney(totalSubPaid, tenant.currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Successful Payments</div>
                <div className="mt-1 font-semibold text-emerald-700 tabular-nums">
                  {successfulSubCount} payments
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Last Payment</div>
                <div className="mt-1 text-slate-700">
                  {lastSubPayment ? formatShortDate(lastSubPayment.paidAt) : 'No payments yet'}
                </div>
              </div>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={onViewPaymentHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View Full History</span>
            </button>
          </div>
        </div>
      </div>

      {/* Automatic Subscription Payment Dedicated Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <RefreshCw className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Automatic Subscription Payment</h2>
              <p className="text-xs text-slate-500">Pay subscription balances from online earnings</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleAutoPay(!settings.autoSubscriptionPayment)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {settings.autoSubscriptionPayment ? 'Turn Off Auto-Pay' : 'Turn On Auto-Pay'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 text-xs pt-1">
          <div>
            <div className="text-slate-500">Status</div>
            <div className={`mt-1 font-semibold ${settings.autoSubscriptionPayment ? 'text-emerald-700' : 'text-slate-900'}`}>
              {settings.autoSubscriptionPayment ? 'On' : 'Off'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Online earnings</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
              {formatMoney(momoSales, tenant.currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Current balance due</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
              {formatMoney(balanceDue, tenant.currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Next automatic payment</div>
            <div className="mt-1 font-medium text-slate-800">
              {settings.autoSubscriptionPayment ? formatShortDate(trialEndsIso) : 'Not scheduled'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Last check</div>
            <div className="mt-1 font-medium text-slate-800">
              {settings.autoSubscriptionPayment ? 'Scheduled (no charge yet)' : 'Not configured'}
            </div>
            {!settings.autoSubscriptionPayment && <div className="text-[11px] text-slate-400">Never</div>}
          </div>
        </div>
      </div>

      {/* Billing History */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Billing History</h2>
          <p className="text-xs text-slate-500">Record of subscription payments</p>
        </div>
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search subscription payment reference, plan or method..."
          rightSlot={<span>{filteredSubPayments.length} payment(s)</span>}
        />
        {filteredSubPayments.length === 0 ? (
          <EmptyTableState
            icon={CreditCard}
            title="No subscription payments yet"
            description="Completed and pending subscription payments will appear here."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-6 py-3 font-medium text-right">Paid At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubPayments.slice(0, perPage).map((sp) => (
                    <tr key={sp.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-mono font-semibold text-slate-900">{sp.reference}</td>
                      <td className="px-4 py-3 text-slate-800">{sp.plan}</td>
                      <td className="px-4 py-3 text-slate-700">{sp.method}</td>
                      <td className={`px-4 py-3 font-semibold ${sp.status === 'Confirmed' ? 'text-emerald-700' : 'text-amber-700'}`}>{sp.status}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(sp.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-6 py-3 text-right text-slate-500 tabular-nums">{formatDateTime(sp.paidAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filteredSubPayments.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. SUBSCRIPTION PAYMENT HISTORY VIEW
// ============================================================================
interface SubscriptionPaymentHistoryViewProps {
  tenant: Tenant;
  subscriptionPayments: SubscriptionPayment[];
}

export const SubscriptionPaymentHistoryView: React.FC<SubscriptionPaymentHistoryViewProps> = ({
  tenant,
  subscriptionPayments,
}) => {
  const { formatMoney } = usePrivacy();
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);

  const totalPaid = subscriptionPayments.reduce((s, p) => s + p.amountUgx, 0);
  const thisMonthPaid = subscriptionPayments
    .filter((p) => Date.now() - new Date(p.paidAt).getTime() <= 30 * 86_400_000)
    .reduce((s, p) => s + p.amountUgx, 0);
  const successfulCount = subscriptionPayments.filter((p) => p.status === 'Confirmed').length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptionPayments.filter(
      (p) =>
        !q ||
        p.reference.toLowerCase().includes(q) ||
        p.plan.toLowerCase().includes(q) ||
        p.method.toLowerCase().includes(q),
    );
  }, [search, subscriptionPayments]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payment History</h1>
        <p className="mt-1 text-sm text-slate-500">
          Complete history of all subscription payments for {tenant.name}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Paid</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(totalPaid, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">All time payments</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">This Month</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatMoney(thisMonthPaid, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">
            {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Successful Payments</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {successfulCount}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">Completed transactions</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">All Payments</h2>
          <p className="text-xs text-slate-500">Complete record of all subscription payment transactions</p>
        </div>
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search subscription reference, plan or channel..."
          rightSlot={<span>All Payments ({filtered.length})</span>}
        />
        {filtered.length === 0 ? (
          <EmptyTableState
            icon={Banknote}
            title="No payments yet"
            description="Your payment history will appear here after making subscription payments."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Method</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-6 py-3 font-medium text-right">Paid At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">{p.reference}</td>
                      <td className="px-4 py-3.5 text-slate-800">{p.plan}</td>
                      <td className="px-4 py-3.5 text-slate-700">{p.method}</td>
                      <td className={`px-4 py-3.5 font-semibold ${p.status === 'Confirmed' ? 'text-emerald-700' : 'text-amber-700'}`}>{p.status}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(p.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-6 py-3.5 text-right text-slate-500 tabular-nums">{formatDateTime(p.paidAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. INVOICES & RECEIPTS VIEW
// ============================================================================
interface InvoicesReceiptsViewProps {
  tenant: Tenant;
  documents: BillingDocument[];
}

export const InvoicesReceiptsView: React.FC<InvoicesReceiptsViewProps> = ({ tenant, documents }) => {
  const { formatMoney } = usePrivacy();
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [previewDoc, setPreviewDoc] = useState<BillingDocument | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter(
      (d) =>
        !q ||
        d.docNumber.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.type.toLowerCase().includes(q),
    );
  }, [documents, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Invoices &amp; Receipts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Download or print tax invoices and settled receipts for your Mukleinifi account
        </p>
      </div>

      {previewDoc && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-start justify-between border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Mukleinifi Billing {previewDoc.type}
              </div>
              <h2 className="mt-1 font-mono text-lg font-bold text-slate-900">{previewDoc.docNumber}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Billed To</div>
              <div className="mt-0.5 font-semibold text-slate-900">{tenant.name}</div>
              <div className="text-slate-600">{tenant.email}</div>
            </div>
            <div className="text-right">
              <div className="text-slate-500">Issued Date</div>
              <div className="mt-0.5 font-mono text-slate-900">{formatDateTime(previewDoc.issuedAt)}</div>
              <div className={`mt-1 font-semibold inline-flex items-center gap-1 ${previewDoc.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{previewDoc.status}</span>
              </div>
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-4 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800">{previewDoc.description}</span>
            <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {formatMoney(previewDoc.amountUgx, tenant.currency)}
            </span>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search invoice #, receipt # or description..."
          rightSlot={<span>{filtered.length} document(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={FileText} title="No invoices or receipts" description="Subscription invoices and payment receipts appear here." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Document #</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium">Issued</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">{d.docNumber}</td>
                      <td className="px-4 py-3.5 text-slate-700">{d.type}</td>
                      <td className="px-4 py-3.5 text-slate-700">{d.description}</td>
                      <td className={`px-4 py-3.5 font-semibold ${d.status === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>{d.status}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(d.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatDateTime(d.issuedAt)}</td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="font-semibold text-teal-700 hover:underline"
                        >
                          View / Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};
