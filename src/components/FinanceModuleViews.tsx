import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronDown,
  Copy,
  Flag,
  Landmark,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';
import type {
  ExpenseRecord,
  InternetPackage,
  PaymentRecord,
  ReferralEntry,
  ReferralWithdrawal,
  SaccoAccountState,
  SaccoDestination,
  SaccoInstruction,
  Tenant,
  TenantSettings,
  Voucher,
  VoucherAgent,
  WithdrawalRecord,
} from '../types/mukleinifi';
import { detectUgandaMobileNetwork, formatDateTime } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, TableSearchBar } from './shared/TableShell';

// ============================================================================
// 1. EXPENSES VIEW
// ============================================================================
interface ExpensesViewProps {
  tenant: Tenant;
  expenses: ExpenseRecord[];
  onAddExpense: (input: Omit<ExpenseRecord, 'id' | 'recordedBy'>) => void;
  onDeleteExpense: (id: string) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  tenant,
  expenses,
  onAddExpense,
  onDeleteExpense,
}) => {
  const { formatMoney } = usePrivacy();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseRecord['category']>('Upstream Bandwidth');
  const [amountUgx, setAmountUgx] = useState('150000');
  const [notes, setNotes] = useState('');

  const kpis = useMemo(() => {
    const now = Date.now();
    return {
      weekly: expenses
        .filter((e) => now - new Date(e.paidAt).getTime() <= 7 * 86_400_000)
        .reduce((s, e) => s + e.amountUgx, 0),
      monthly: expenses
        .filter((e) => now - new Date(e.paidAt).getTime() <= 30 * 86_400_000)
        .reduce((s, e) => s + e.amountUgx, 0),
      yearly: expenses
        .filter((e) => now - new Date(e.paidAt).getTime() <= 365 * 86_400_000)
        .reduce((s, e) => s + e.amountUgx, 0),
    };
  }, [expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter(
      (e) =>
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q),
    );
  }, [expenses, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddExpense({
      tenantId: tenant.id,
      title: title.trim(),
      category,
      amountUgx: Math.max(500, Number(amountUgx) || 0),
      paidAt: new Date().toISOString(),
      notes: notes.trim(),
    });
    setTitle('');
    setNotes('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Expenses</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track upstream ISP fiber bills, mast site rent, solar maintenance, and operational costs
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create Expense</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Weekly Expenses</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(kpis.weekly, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Total expenses this week</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Monthly Expenses</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(kpis.monthly, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Total expenses this month</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Yearly Expenses</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(kpis.yearly, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Total expenses this year</div>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Record Operating Expense</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Expense Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Roke Telkom Upstream Fiber"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseRecord['category'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Upstream Bandwidth">Upstream Bandwidth</option>
                <option value="Site Rent">Site Rent</option>
                <option value="Power & Solar">Power &amp; Solar</option>
                <option value="Equipment & Maintenance">Equipment &amp; Maintenance</option>
                <option value="Staff & Operations">Staff &amp; Operations</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount ({tenant.currency})</label>
              <input
                type="number"
                required
                min={500}
                value={amountUgx}
                onChange={(e) => setAmountUgx(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Invoice reference or supplier details"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save Expense
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search expense title, category, notes..."
          rightSlot={<span>{filtered.length} expense record(s)</span>}
        />
        {filtered.length === 0 ? (
          <EmptyTableState icon={Banknote} title="No expenses" description="Click Create Expense to track operational costs." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Expense</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium">Recorded By</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="font-semibold text-slate-900">{e.title}</div>
                        {e.notes && <div className="text-[11px] text-slate-500">{e.notes}</div>}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{e.category}</td>
                      <td className="px-4 py-3.5 text-slate-600">{e.recordedBy}</td>
                      <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatDateTime(e.paidAt)}</td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(e.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(e.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete ${e.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

// ============================================================================
// 2. FINANCIAL ANALYTICS VIEW
// ============================================================================
interface FinancialAnalyticsViewProps {
  tenant: Tenant;
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  packages: InternetPackage[];
  vouchers: Voucher[];
  agents: VoucherAgent[];
}

export const FinancialAnalyticsView: React.FC<FinancialAnalyticsViewProps> = ({
  tenant,
  payments,
  expenses,
  packages,
  vouchers,
  agents,
}) => {
  const { formatMoney } = usePrivacy();
  const confirmed = useMemo(() => payments.filter((p) => p.status === 'Confirmed'), [payments]);
  const now = Date.now();
  const day = 86_400_000;

  const listInWindow = (startMs: number, endMs: number) =>
    confirmed.filter((p) => {
      const t = new Date(p.createdAt).getTime();
      return t >= startMs && t <= endMs;
    });

  const expListInWindow = (startMs: number) =>
    expenses.filter((e) => new Date(e.paidAt).getTime() >= startMs);

  const sumPayments = (list: PaymentRecord[]) => list.reduce((s, p) => s + p.amountUgx, 0);
  const sumExpenses = (list: ExpenseRecord[]) => list.reduce((s, e) => s + e.amountUgx, 0);

  const todaySales = listInWindow(now - day, now);
  const weekSales = listInWindow(now - 7 * day, now);
  const monthSales = listInWindow(now - 30 * day, now);
  const yearSales = listInWindow(now - 365 * day, now);

  const todayRev = sumPayments(todaySales);
  const weekRev = sumPayments(weekSales);
  const monthRev = sumPayments(monthSales);
  const yearRev = sumPayments(yearSales);
  const allTimeRev = sumPayments(confirmed);

  const yesterdaySales = listInWindow(now - 2 * day, now - day);
  const lastWeekSales = listInWindow(now - 14 * day, now - 7 * day);
  const lastMonthSales = listInWindow(now - 60 * day, now - 30 * day);
  const lastYearSales = listInWindow(now - 730 * day, now - 365 * day);

  const yesterdayRev = sumPayments(yesterdaySales);
  const lastWeekRev = sumPayments(lastWeekSales);
  const lastMonthRev = sumPayments(lastMonthSales);
  const lastYearRev = sumPayments(lastYearSales);

  const revGrowth =
    lastMonthRev > 0 ? Math.round(((monthRev - lastMonthRev) / lastMonthRev) * 100) : monthRev > 0 ? 100 : 0;

  const todayExps = expListInWindow(now - day);
  const weekExps = expListInWindow(now - 7 * day);
  const monthExps = expListInWindow(now - 30 * day);
  const todayExp = sumExpenses(todayExps);
  const weekExp = sumExpenses(weekExps);
  const monthExp = sumExpenses(monthExps);
  const totalExp = sumExpenses(expenses);

  const topExpenseCategory = useMemo(() => {
    const totals: Record<string, number> = {};
    monthExps.forEach((e) => {
      totals[e.category] = (totals[e.category] || 0) + e.amountUgx;
    });
    let bestName = 'None (this month)';
    let bestAmount = 0;
    Object.entries(totals).forEach(([cat, amt]) => {
      if (amt > bestAmount) {
        bestName = cat;
        bestAmount = amt;
      }
    });
    return { name: bestName, amount: bestAmount };
  }, [monthExps]);

  const monthProfit = monthRev - monthExp;
  const allTimeProfit = allTimeRev - totalExp;
  const roi = totalExp > 0 ? Math.round((allTimeProfit / totalExp) * 100) : 0;

  const onlineMonthList = monthSales.filter((p) => p.method !== 'Manual Cash');
  const onlineAllList = confirmed.filter((p) => p.method !== 'Manual Cash');
  const directMonthList = monthSales.filter((p) => p.method === 'Manual Cash');
  const directAllList = confirmed.filter((p) => p.method === 'Manual Cash');

  const onlineMonth = sumPayments(onlineMonthList);
  const onlineAll = sumPayments(onlineAllList);
  const directMonth = sumPayments(directMonthList);
  const directAll = sumPayments(directAllList);
  const agentBatchAll = agents.reduce((s, a) => s + a.amountPaidUgx, 0);
  const freeTrialsCount = vouchers.filter((v) => v.saleChannel === 'Free Trial').length;

  // Last 30 Days continuous curve points
  const chartDays = useMemo(() => {
    const list: Array<{ label: string; rev: number; exp: number }> = [];
    for (let i = 29; i >= 0; i -= 1) {
      const d = new Date(now - i * day);
      const key = d.toISOString().slice(0, 10);
      list.push({
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        rev: confirmed.filter((p) => p.createdAt.slice(0, 10) === key).reduce((s, p) => s + p.amountUgx, 0),
        exp: expenses.filter((e) => e.paidAt.slice(0, 10) === key).reduce((s, e) => s + e.amountUgx, 0),
      });
    }
    return list;
  }, [confirmed, expenses, now]);

  const maxChart = Math.max(1000, ...chartDays.map((d) => Math.max(d.rev, d.exp)));

  const buildPolyline = (values: number[]) =>
    values
      .map((val, idx) => {
        const x = (idx / Math.max(1, values.length - 1)) * 680;
        const y = 155 - (val / maxChart) * 135;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const revPoints = buildPolyline(chartDays.map((d) => d.rev));
  const expPoints = buildPolyline(chartDays.map((d) => d.exp));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Financial Analytics</h1>
        <p className="mt-1 text-sm text-slate-500">
          Comprehensive overview of revenue, expenses, and profitability
        </p>
      </div>

      {/* Revenue Overview */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Revenue Overview</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">Today</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(todayRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">{todaySales.length} sales</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">This Week</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(weekRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-sky-700">{weekSales.length} sales</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">This Month</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(monthRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">{monthSales.length} sales</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">This Year</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(yearRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">{yearSales.length} sales</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">All Time</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(allTimeRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{confirmed.length} total sales</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">Revenue Growth</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {`${revGrowth >= 0 ? '+' : ''}${revGrowth}%`}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">
              vs last month ({formatMoney(lastMonthRev, tenant.currency)})
            </div>
          </div>
        </div>
      </div>

      {/* Previous Period Revenue */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Previous Period Revenue</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            ['Yesterday', yesterdayRev, yesterdaySales.length],
            ['Last Week', lastWeekRev, lastWeekSales.length],
            ['Last Month', lastMonthRev, lastMonthSales.length],
            ['Last Year', lastYearRev, lastYearSales.length],
          ].map(([label, val, cnt]) => (
            <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">{label}</div>
              <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatMoney(Number(val), tenant.currency)}
              </div>
              <div className="mt-1 text-[11px] text-sky-700">{cnt} sales</div>
            </div>
          ))}
        </div>
      </div>

      {/* Profit & Loss */}
      <div>
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Profit &amp; Loss</h2>
          <p className="text-xs text-slate-500">Based on recorded revenue and expenses, not your wallet balance.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">This Month&apos;s Profit</div>
            <div className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${monthProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatMoney(monthProfit, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">This month&apos;s revenue minus recorded expenses</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">Total Expenses</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(totalExp, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">Recorded expenses across all months</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">Total Revenue</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {formatMoney(allTimeRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-sky-700">Recorded revenue across all months</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">All-Time Profit</div>
            <div className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${allTimeProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatMoney(allTimeProfit, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">Total revenue minus all recorded expenses</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">Break Even</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-teal-700 tabular-nums">
              {allTimeProfit >= 0 ? 'Achieved' : 'In Progress'}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">
              {allTimeProfit >= 0 ? 'Business is profitable' : 'Recovering operating outlay'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-[11px] font-medium text-slate-500">ROI</div>
            <div className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">{roi}%</div>
            <div className="mt-1 text-[11px] text-emerald-700">Return on investment</div>
          </div>
        </div>
      </div>

      {/* Revenue by Source (This Month & All Time) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Revenue by Source (This Month)</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Online Sales</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(onlineMonth, tenant.currency)}</div>
              <div className="mt-1 text-[11px] text-sky-700">
                {onlineMonthList.length} sales ({monthRev > 0 ? Math.round((onlineMonth / monthRev) * 100) : 0}%)
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Agent Batch Purchases</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(agentBatchAll, tenant.currency)}</div>
              <div className="mt-1 text-[11px] text-emerald-700">
                {agents.length} agent batches
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Direct Sales</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(directMonth, tenant.currency)}</div>
              <div className="mt-1 text-[11px] text-amber-700">
                {directMonthList.length} sales ({monthRev > 0 ? Math.round((directMonth / monthRev) * 100) : 0}%)
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Free Trials</div>
              <div className="mt-1 font-mono font-semibold text-teal-700 tabular-nums">{freeTrialsCount}</div>
              <div className="mt-1 text-[11px] text-slate-500">Activated</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Revenue by Source (All Time)</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Online Sales</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(onlineAll, tenant.currency)}</div>
              <div className="mt-1 text-[11px] text-sky-700">
                {onlineAllList.length} sales ({allTimeRev > 0 ? Math.round((onlineAll / allTimeRev) * 100) : 0}%)
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Agent Batch Purchases</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(agentBatchAll, tenant.currency)}</div>
              <div className="mt-1 text-[11px] text-emerald-700">{agents.length} prepaid batches</div>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Direct Sales</div>
              <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">{formatMoney(directAll, tenant.currency)}</div>
              <div className="mt-1 text-[11px] text-amber-700">
                {directAllList.length} sales ({allTimeRev > 0 ? Math.round((directAll / allTimeRev) * 100) : 0}%)
              </div>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <div className="text-slate-500">Free Trials</div>
              <div className="mt-1 font-mono font-semibold text-teal-700 tabular-nums">{freeTrialsCount}</div>
              <div className="mt-1 text-[11px] text-slate-500">Activated</div>
            </div>
          </div>
        </div>
      </div>

      {/* Expenses Overview (4 cards) */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Expenses Overview</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Today</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(todayExp, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-red-600">{todayExps.length} expenses</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">This Week</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(weekExp, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">{weekExps.length} expenses</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">This Month</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(monthExp, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">{monthExps.length} expenses</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Top Category</div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(topExpenseCategory.amount, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">{topExpenseCategory.name}</div>
          </div>
        </div>
      </div>

      {/* Revenue by Package (Full 5 columns) */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Revenue by Package</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-6 py-3 font-medium">Package</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium text-right">Sold</th>
                <th className="px-4 py-3 font-medium text-right">Revenue</th>
                <th className="px-6 py-3 font-medium text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {packages.map((pkg) => {
                const list = confirmed.filter((p) => p.packageId === pkg.id);
                const sum = list.reduce((s, p) => s + p.amountUgx, 0);
                const share = allTimeRev > 0 ? Math.round((sum / allTimeRev) * 100) : 0;
                return (
                  <tr key={pkg.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900">{pkg.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                      {formatMoney(pkg.priceUgx, tenant.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{list.length}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700">
                      {formatMoney(sum, tenant.currency)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <span className="inline-block rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                        {share}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Revenue vs Expenses (Last 30 Days) Line Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-slate-900">Revenue vs Expenses (Last 30 Days)</h3>
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-emerald-600 bg-emerald-500/20" />
              <span>Revenue</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-red-500 bg-red-500/20" />
              <span>Expenses</span>
            </span>
          </div>
        </div>

        <div className="relative h-52 w-full">
          <svg viewBox="0 0 680 175" className="h-full w-full overflow-visible" preserveAspectRatio="none">
            {[20, 65, 110, 155].map((y) => (
              <line key={y} x1="0" y1={y} x2="680" y2={y} stroke="#f1f5f9" strokeWidth="1" />
            ))}
            <polygon
              fill="rgba(16, 185, 129, 0.14)"
              points={`0,155 ${revPoints} 680,155`}
            />
            <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinejoin="round" points={revPoints} />
            <polyline fill="none" stroke="#ef4444" strokeWidth="2" strokeLinejoin="round" points={expPoints} />
            {chartDays.map((d, idx) =>
              idx % 5 === 0 || idx === chartDays.length - 1 ? (
                <text
                  key={d.label}
                  x={(idx / Math.max(1, chartDays.length - 1)) * 680}
                  y="170"
                  textAnchor={idx === 0 ? 'start' : idx === chartDays.length - 1 ? 'end' : 'middle'}
                  className="fill-slate-400 text-[10px]"
                >
                  {d.label}
                </text>
              ) : null,
            )}
          </svg>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. VOUCHER AGENTS VIEW
// ============================================================================
interface VoucherAgentsViewProps {
  tenant: Tenant;
  agents: VoucherAgent[];
  onCreateAgent: (input: { tenantId: string; name: string; phone: string; location: string; commissionPct: number }) => void;
  onRecordSettlement: (agentId: string, amountUgx: number) => void;
}

export const VoucherAgentsView: React.FC<VoucherAgentsViewProps> = ({
  tenant,
  agents,
  onCreateAgent,
  onRecordSettlement,
}) => {
  const { formatMoney } = usePrivacy();
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [commissionPct, setCommissionPct] = useState('15');
  const [settlementInput, setSettlementInput] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q),
    );
  }, [agents, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onCreateAgent({
      tenantId: tenant.id,
      name,
      phone,
      location: location || tenant.city,
      commissionPct: Math.max(0, Math.min(50, Number(commissionPct) || 15)),
    });
    setName('');
    setLocation('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Voucher Agents</h1>
          <p className="mt-1 text-sm text-slate-500">
            Field kiosk &amp; retail resellers selling printed vouchers with tracked commissions and cash settlements
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New voucher agent</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Register Field Voucher Agent</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Agent / Kiosk Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Nakawa Gate Kiosk"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 000 000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Stage / Market Road"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Commission (%)</label>
              <input
                type="number"
                min={0}
                max={50}
                value={commissionPct}
                onChange={(e) => setCommissionPct(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Create Agent
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search agent name, phone, location..."
          rightSlot={<span>{filtered.length} voucher agent(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Users} title="No voucher agents" description="Register field agents to assign and track physical voucher batches." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Agent</th>
                    <th className="px-4 py-3 font-medium">Location / PIN</th>
                    <th className="px-4 py-3 font-medium text-right">Commission</th>
                    <th className="px-4 py-3 font-medium text-right">Assigned / Sold</th>
                    <th className="px-4 py-3 font-medium text-right">Expected</th>
                    <th className="px-4 py-3 font-medium text-right">Paid In</th>
                    <th className="px-4 py-3 font-medium text-right">Balance</th>
                    <th className="px-6 py-3 font-medium text-right">Record Settlement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((a) => {
                    const balance = Math.max(0, a.amountExpectedUgx - a.amountPaidUgx);
                    return (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-semibold text-slate-900">{a.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{a.phone}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="text-slate-700">{a.location}</div>
                          <div className="font-mono text-[11px] text-slate-400">PIN: {a.pin}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                          {a.commissionPct}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                          {a.vouchersAssigned} / {a.vouchersSold}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">
                          {formatMoney(a.amountExpectedUgx, tenant.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-emerald-700">
                          {formatMoney(a.amountPaidUgx, tenant.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-amber-700">
                          {formatMoney(balance, tenant.currency)}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min={1000}
                              placeholder="Amount"
                              value={settlementInput[a.id] || ''}
                              onChange={(e) => setSettlementInput({ ...settlementInput, [a.id]: e.target.value })}
                              className="w-24 rounded-md border border-slate-200 px-2 py-1 font-mono text-xs focus:border-teal-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const amt = Number(settlementInput[a.id]) || 0;
                                if (amt <= 0) return;
                                onRecordSettlement(a.id, amt);
                                setSettlementInput({ ...settlementInput, [a.id]: '' });
                              }}
                              className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                            >
                              Settle
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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
// 4. REVENUE HISTORY VIEW
// ============================================================================
interface RevenueHistoryViewProps {
  tenant: Tenant;
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  packages: InternetPackage[];
}

export const RevenueHistoryView: React.FC<RevenueHistoryViewProps> = ({
  tenant,
  payments,
  expenses,
  packages,
}) => {
  const { formatMoney } = usePrivacy();
  const [rangeMode, setRangeMode] = useState(false);
  const [startDate, setStartDate] = useState(() => new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const confirmed = useMemo(() => {
    return payments.filter((p) => {
      if (p.status !== 'Confirmed') return false;
      const d = p.createdAt.slice(0, 10);
      if (rangeMode) return d >= startDate && d <= endDate;
      return d === endDate;
    });
  }, [endDate, payments, rangeMode, startDate]);

  const { prevConfirmed, prevExpenses } = useMemo(() => {
    const endMs = new Date(endDate).getTime();
    const spanDays = rangeMode
      ? Math.max(1, Math.round((endMs - new Date(startDate).getTime()) / 86_400_000) + 1)
      : 1;
    const prevEnd = new Date(new Date(rangeMode ? startDate : endDate).getTime() - 86_400_000).toISOString().slice(0, 10);
    const prevStart = new Date(new Date(prevEnd).getTime() - (spanDays - 1) * 86_400_000).toISOString().slice(0, 10);
    return {
      prevConfirmed: payments.filter((p) => {
        if (p.status !== 'Confirmed') return false;
        const d = p.createdAt.slice(0, 10);
        return d >= prevStart && d <= prevEnd;
      }),
      prevExpenses: expenses.filter((e) => {
        const d = e.paidAt.slice(0, 10);
        return d >= prevStart && d <= prevEnd;
      }),
    };
  }, [endDate, expenses, payments, rangeMode, startDate]);

  const filteredExp = useMemo(
    () =>
      expenses.filter((e) => {
        const d = e.paidAt.slice(0, 10);
        if (rangeMode) return d >= startDate && d <= endDate;
        return d === endDate;
      }),
    [endDate, expenses, rangeMode, startDate],
  );

  const totalRev = confirmed.reduce((s, p) => s + p.amountUgx, 0);
  const prevRev = prevConfirmed.reduce((s, p) => s + p.amountUgx, 0);
  const avgSale = confirmed.length > 0 ? Math.round(totalRev / confirmed.length) : 0;
  const revDeltaPct = prevRev > 0 ? Math.round(((totalRev - prevRev) / prevRev) * 100) : totalRev > 0 ? 100 : 0;

  const onlineList = confirmed.filter((p) => p.method !== 'Manual Cash');
  const walkInList = confirmed.filter((p) => p.method === 'Manual Cash');
  const agentBatchList = confirmed.filter((p) => p.paymentType === 'Agent Batch');
  const onlineRev = onlineList.reduce((s, p) => s + p.amountUgx, 0);
  const walkInRev = walkInList.reduce((s, p) => s + p.amountUgx, 0);
  const agentBatchRev = agentBatchList.reduce((s, p) => s + p.amountUgx, 0);

  const totalExp = filteredExp.reduce((s, e) => s + e.amountUgx, 0);
  const prevExp = prevExpenses.reduce((s, e) => s + e.amountUgx, 0);
  const expDeltaPct = prevExp > 0 ? Math.round(((totalExp - prevExp) / prevExp) * 100) : totalExp > 0 ? 100 : 0;
  const netProfit = totalRev - totalExp;
  const profitMargin = totalRev > 0 ? Math.round((netProfit / totalRev) * 100) : 0;

  const topExpCategory = useMemo(() => {
    const map: Record<string, number> = {};
    filteredExp.forEach((e) => {
      map[e.category] = (map[e.category] || 0) + e.amountUgx;
    });
    let best = 'None';
    let bestVal = 0;
    Object.entries(map).forEach(([k, v]) => {
      if (v > bestVal) {
        best = k;
        bestVal = v;
      }
    });
    return { name: best, amount: bestVal };
  }, [filteredExp]);

  const periodLabel = useMemo(() => {
    const fmt = (iso: string) =>
      new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    return rangeMode ? `${fmt(startDate)} – ${fmt(endDate)}` : fmt(endDate);
  }, [endDate, rangeMode, startDate]);

  // 24-hour distribution (00:00 - 23:00)
  const hourlyBars = useMemo(() => {
    return Array.from({ length: 24 }, (_, hr) => {
      const amount = confirmed
        .filter((p) => new Date(p.createdAt).getHours() === hr)
        .reduce((s, p) => s + p.amountUgx, 0);
      return { hour: hr, label: `${String(hr).padStart(2, '0')}:00`, amount };
    });
  }, [confirmed]);

  const maxHourly = Math.max(1000, ...hourlyBars.map((b) => b.amount));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Revenue History</h1>
          <p className="mt-1 text-sm text-slate-500">
            View historical revenue data for a specific date or date range
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={rangeMode}
            onClick={() => setRangeMode((p) => !p)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                rangeMode ? 'bg-teal-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  rangeMode ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>Date Range Mode</span>
          </button>

          {rangeMode && (
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            />
          )}
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
          />
        </div>
      </div>

      {/* Revenue Overview */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Revenue Overview — {periodLabel}</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Total Revenue</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(totalRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">{confirmed.length} sales</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Sales Count</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {confirmed.length}
            </div>
            <div className="mt-1 text-[11px] text-sky-700">Vouchers sold</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Average Sale</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(avgSale, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">Per transaction</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">vs Previous Period</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {revDeltaPct >= 0 ? `+${revDeltaPct}%` : `${revDeltaPct}%`}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {formatMoney(prevRev, tenant.currency)} previous
            </div>
          </div>
        </div>
      </div>

      {/* Revenue by Source */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Revenue by Source — {periodLabel}</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Online Sales</div>
            <div className="mt-2 font-mono text-xl font-semibold text-teal-700 tabular-nums">
              {formatMoney(onlineRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-sky-700">
              {onlineList.length} sales ({totalRev > 0 ? Math.round((onlineRev / totalRev) * 100) : 0}%)
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Walk-in Sales</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(walkInRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">
              {walkInList.length} sales ({totalRev > 0 ? Math.round((walkInRev / totalRev) * 100) : 0}%)
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Agent Batch Purchases</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(agentBatchRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">
              {agentBatchList.length} prepaid batches ({totalRev > 0 ? Math.round((agentBatchRev / totalRev) * 100) : 0}%)
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Total Revenue</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(totalRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">{confirmed.length} total sales</div>
          </div>
        </div>
      </div>

      {/* Profit & Loss */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Profit &amp; Loss — {periodLabel}</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Revenue</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(totalRev, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">Total earnings</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Expenses</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(totalExp, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-red-600">Total spending</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Net Profit</div>
            <div className={`mt-2 font-mono text-xl font-semibold tabular-nums ${netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatMoney(netProfit, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-emerald-700">
              {netProfit >= 0 ? 'Earning more than spending' : 'Spending exceeded revenue'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Profit Margin</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">{profitMargin}%</div>
            <div className="mt-1 text-[11px] text-amber-700">Of revenue kept</div>
          </div>
        </div>
      </div>

      {/* Expenses */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Expenses — {periodLabel}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Total Expenses</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(totalExp, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-red-600">{filteredExp.length} expenses</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Top Category</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {formatMoney(topExpCategory.amount, tenant.currency)}
            </div>
            <div className="mt-1 text-[11px] text-amber-700">{topExpCategory.name}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">vs Previous Period</div>
            <div className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {expDeltaPct >= 0 ? `+${expDeltaPct}%` : `${expDeltaPct}%`}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {formatMoney(prevExp, tenant.currency)} previous
            </div>
          </div>
        </div>
      </div>

      {/* Revenue by Package (5 columns) */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Revenue by Package — {periodLabel}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-6 py-3 font-medium">Package</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium text-right">Sold</th>
                <th className="px-4 py-3 font-medium text-right">Revenue</th>
                <th className="px-6 py-3 font-medium text-right">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {packages.map((pkg) => {
                const list = confirmed.filter((p) => p.packageId === pkg.id);
                const sum = list.reduce((s, p) => s + p.amountUgx, 0);
                const share = totalRev > 0 ? Math.round((sum / totalRev) * 100) : 0;
                return (
                  <tr key={pkg.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900">{pkg.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                      {formatMoney(pkg.priceUgx, tenant.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{list.length}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700">
                      {formatMoney(sum, tenant.currency)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <span className="inline-block rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                        {share}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Hourly Revenue 00:00 - 23:00 */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Hourly Revenue — {periodLabel}</h2>
        <div
          className="grid gap-1 items-end h-44 border-b border-slate-100 pb-1"
          style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
        >
          {hourlyBars.map((b) => {
            const pct = Math.max(4, Math.round((b.amount / maxHourly) * 100));
            return (
              <div key={b.label} className="flex flex-col items-center justify-end h-full gap-1">
                <div className="w-full flex-1 flex items-end justify-center">
                  <div
                    className={`w-full max-w-[14px] rounded-t ${b.amount > 0 ? 'bg-teal-600' : 'bg-slate-100'}`}
                    style={{ height: `${pct}%` }}
                    title={`${b.label}: ${formatMoney(b.amount, tenant.currency)}`}
                  />
                </div>
                <span className="font-mono text-[9px] text-slate-400">
                  {b.hour % 4 === 0 ? String(b.hour).padStart(2, '0') : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 5. WITHDRAWALS VIEW
// ============================================================================
interface WithdrawalGatewaySummary {
  primaryProvider: string | null;
  disbursements?: {
    marzpayConfigured?: boolean;
    mtnConfigured?: boolean;
    airtelConfigured?: boolean;
    bankConfigured?: boolean;
    anyConfigured?: boolean;
  };
}

interface WithdrawalsViewProps {
  tenant: Tenant;
  settings: TenantSettings;
  payments: PaymentRecord[];
  withdrawals: WithdrawalRecord[];
  defaultPhone: string;
  availableBalance?: number;
  onRequestWithdrawal: (input: {
    tenantId: string;
    destination: string;
    channel: WithdrawalRecord['channel'];
    amountUgx: number;
    bankCode?: string;
  }) => Promise<WithdrawalRecord>;
  onRefreshWithdrawalStatus?: (withdrawalId: string) => Promise<WithdrawalRecord>;
  onOpenWithdrawalSettings?: () => void;
}

export const WithdrawalsView: React.FC<WithdrawalsViewProps> = ({
  tenant,
  settings,
  payments,
  withdrawals,
  defaultPhone,
  availableBalance: availableBalanceProp,
  onRequestWithdrawal,
  onRefreshWithdrawalStatus,
  onOpenWithdrawalSettings,
}) => {
  const { formatMoney } = usePrivacy();
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const initialPhone = settings.primaryWithdrawalPhone || defaultPhone || tenant.phone;
  const [channel, setChannel] = useState<WithdrawalRecord['channel']>(
    () => detectUgandaMobileNetwork(initialPhone) || 'MTN Mobile Money',
  );
  const [destination, setDestination] = useState(initialPhone);
  const [amountUgx, setAmountUgx] = useState('50000');
  const [submitting, setSubmitting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [autoSyncingPayouts, setAutoSyncingPayouts] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState<WithdrawalGatewaySummary | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'pending' | 'error'; text: string } | null>(null);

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

  const pendingAutoPollTargets = useMemo(
    () =>
      withdrawals.filter(
        (w) =>
          w.status === 'Pending' &&
          w.channel !== 'Bank Transfer' &&
          Boolean(w.externalTransactionId || w.provider),
      ),
    [withdrawals],
  );
  const pendingTargetsKey = pendingAutoPollTargets.map((w) => w.id).join(',');

  useEffect(() => {
    if (
      !gatewayStatus?.disbursements?.anyConfigured ||
      !onRefreshWithdrawalStatus ||
      pendingAutoPollTargets.length === 0
    ) {
      setAutoSyncingPayouts(false);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let attempts = 0;
    const MAX_ATTEMPTS = 24;

    const pollPending = async () => {
      if (cancelled || inFlight || attempts >= MAX_ATTEMPTS) return;
      attempts += 1;
      inFlight = true;
      setAutoSyncingPayouts(true);
      try {
        for (const item of pendingAutoPollTargets) {
          if (cancelled) break;
          const updated = await onRefreshWithdrawalStatus(item.id).catch(() => null);
          if (!updated || cancelled) continue;
          if (updated.status === 'Completed') {
            setFeedback({
              type: 'success',
              text:
                updated.statusMessage ||
                `Automatic MarzPay payout ${updated.reference} completed (${formatMoney(updated.amountUgx, tenant.currency)} → ${updated.destination}).`,
            });
          } else if (updated.status === 'Failed') {
            setFeedback({
              type: 'error',
              text: `${updated.statusMessage || `Payout ${updated.reference} failed.`} Held funds (${formatMoney(updated.amountUgx, tenant.currency)}) have been restored to your withdrawable balance.`,
            });
          }
        }
      } finally {
        inFlight = false;
        if (!cancelled) setAutoSyncingPayouts(false);
      }
    };

    const timer = window.setInterval(() => {
      if (attempts >= MAX_ATTEMPTS) {
        window.clearInterval(timer);
        setAutoSyncingPayouts(false);
        return;
      }
      void pollPending();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      setAutoSyncingPayouts(false);
    };
  }, [
    formatMoney,
    gatewayStatus?.disbursements?.anyConfigured,
    onRefreshWithdrawalStatus,
    pendingAutoPollTargets,
    pendingTargetsKey,
    tenant.currency,
  ]);

  const approvedMobileNumbers = useMemo(() => {
    const items: Array<{ label: string; value: string }> = [];
    const primary = settings.primaryWithdrawalPhone?.trim();
    const backup = settings.backupWithdrawalPhone?.trim();
    if (primary) {
      items.push({
        label: `Primary (${settings.primaryWithdrawalName || 'Owner'}) · ${primary}`,
        value: primary,
      });
    }
    if (backup && backup !== primary) {
      items.push({
        label: `Backup (${settings.backupWithdrawalName || 'Backup'}) · ${backup}`,
        value: backup,
      });
    }
    return items;
  }, [
    settings.backupWithdrawalName,
    settings.backupWithdrawalPhone,
    settings.primaryWithdrawalName,
    settings.primaryWithdrawalPhone,
  ]);

  const approvedBankLabel = settings.bankAccountConfigured && settings.bankAccountNumber
    ? `${settings.bankName || 'Bank'} · ${settings.bankAccountNumber} (${settings.bankAccountName || tenant.ownerName})`
    : '';

  useEffect(() => {
    if (channel === 'Bank Transfer') {
      setDestination(approvedBankLabel);
      return;
    }
    if (approvedMobileNumbers.length > 0) {
      const stillValid = approvedMobileNumbers.some((item) => item.value === destination);
      if (!stillValid) {
        const nextDest = approvedMobileNumbers[0].value;
        setDestination(nextDest);
        const detected = detectUgandaMobileNetwork(nextDest);
        if (detected) setChannel(detected);
      }
    } else if (!destination || destination === approvedBankLabel) {
      setDestination(defaultPhone || tenant.phone || '');
    }
  }, [approvedBankLabel, approvedMobileNumbers, channel, defaultPhone, destination, tenant.phone]);

  const onlineEarnings = useMemo(
    () => payments.filter((p) => p.status === 'Confirmed' && p.method !== 'Manual Cash').reduce((s, p) => s + p.amountUgx, 0),
    [payments],
  );
  const totalWithdrawn = useMemo(
    () => withdrawals.filter((w) => w.status === 'Completed').reduce((s, w) => s + w.amountUgx, 0),
    [withdrawals],
  );
  const pendingWithdrawals = useMemo(
    () => withdrawals.filter((w) => w.status === 'Pending').reduce((s, w) => s + w.amountUgx, 0),
    [withdrawals],
  );
  const availableBalance =
    typeof availableBalanceProp === 'number'
      ? availableBalanceProp
      : Math.max(0, onlineEarnings - totalWithdrawn - pendingWithdrawals);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withdrawals.filter(
      (w) =>
        !q ||
        w.reference.toLowerCase().includes(q) ||
        w.channel.toLowerCase().includes(q) ||
        w.destination.toLowerCase().includes(q),
    );
  }, [search, withdrawals]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (availableBalance < 1000) {
      setFeedback({ type: 'error', text: `Minimum 1,000 ${tenant.currency} confirmed online balance required.` });
      return;
    }
    const amt = Math.round(Number(amountUgx) || 0);
    if (amt < 1000 || amt > availableBalance) {
      setFeedback({
        type: 'error',
        text: `Enter an amount between 1,000 and ${availableBalance.toLocaleString()} ${tenant.currency}.`,
      });
      return;
    }
    if (!destination.trim()) {
      setFeedback({
        type: 'error',
        text: 'Select or configure an approved payout destination first.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const rec = await onRequestWithdrawal({
        tenantId: tenant.id,
        destination: destination.trim(),
        channel,
        amountUgx: amt,
      });
      setShowForm(false);
      setFeedback({
        type: rec.status === 'Completed' ? 'success' : rec.status === 'Failed' ? 'error' : 'pending',
        text:
          rec.statusMessage ||
          (rec.status === 'Completed'
            ? `Payout ${rec.reference} completed (${formatMoney(rec.amountUgx, tenant.currency)} → ${rec.destination}).`
            : `Payout ${rec.reference} submitted (${rec.status}). Track status in the history table below.`),
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to initiate withdrawal.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshRow = async (w: WithdrawalRecord) => {
    if (!onRefreshWithdrawalStatus) return;
    setRefreshingId(w.id);
    try {
      const updated = await onRefreshWithdrawalStatus(w.id);
      setFeedback({
        type: updated.status === 'Completed' ? 'success' : updated.status === 'Failed' ? 'error' : 'pending',
        text: updated.statusMessage || `Withdrawal ${updated.reference} is ${updated.status}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to refresh payout status.',
      });
    } finally {
      setRefreshingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Withdrawals</h1>
          <p className="mt-1 text-sm text-slate-500">
            Transfer collected MTN MoMo &amp; Airtel Money sales to your approved payout number or bank account
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenWithdrawalSettings && (
            <button
              type="button"
              onClick={onOpenWithdrawalSettings}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Approved Payout Numbers
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowForm((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showForm ? 'Close Form' : 'Request Withdrawal'}</span>
          </button>
        </div>
      </div>

      {gatewayStatus && (
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${gatewayStatus.disbursements?.anyConfigured ? 'border-teal-200 bg-teal-50/70 text-teal-900' : 'border-amber-200 bg-amber-50/70 text-amber-900'}`}>
          <span>
            {gatewayStatus.disbursements?.marzpayConfigured
              ? 'Automatic MarzPay disbursement is active. Submitting a withdrawal immediately triggers a Mobile Money payout to your approved MTN MoMo or Airtel Money number.'
              : gatewayStatus.disbursements?.anyConfigured
              ? 'Automatic Mobile Money payout gateway is active for approved destinations.'
              : 'Live Mobile Money payout credentials are not configured yet on the server. Withdrawal requests remain Pending until processed by settlement ops.'}
          </span>
          {autoSyncingPayouts && (
            <span className="inline-flex items-center gap-1.5 font-medium text-teal-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Syncing payout status…</span>
            </span>
          )}
        </div>
      )}

      {feedback && (
        <div className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${feedback.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : feedback.type === 'pending' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-red-200 bg-red-50 text-red-800'}`}>
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Mobile Money Sales Balance</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatMoney(availableBalance, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">Mobile Money balance ready to withdraw</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Pending Withdrawals</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {formatMoney(pendingWithdrawals, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Awaiting payout processing</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Online Earnings</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(onlineEarnings, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Lifetime online collections</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Withdrawn</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(totalWithdrawn, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Already paid out</div>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-slate-900">Request Payout</h2>
            {onOpenWithdrawalSettings && (
              <button
                type="button"
                onClick={onOpenWithdrawalSettings}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Manage approved payout numbers in Settings →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payout Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as WithdrawalRecord['channel'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="MTN Mobile Money">MTN Mobile Money</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Approved Destination</label>
              {channel === 'Bank Transfer' ? (
                <input
                  type="text"
                  readOnly
                  value={approvedBankLabel || 'No bank account configured in Settings'}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
                />
              ) : approvedMobileNumbers.length > 0 ? (
                <select
                  value={destination}
                  onChange={(e) => {
                    const nextDest = e.target.value;
                    setDestination(nextDest);
                    const detected = detectUgandaMobileNetwork(nextDest);
                    if (detected) setChannel(detected);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
                >
                  {approvedMobileNumbers.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => {
                    const nextDest = e.target.value;
                    setDestination(nextDest);
                    const detected = detectUgandaMobileNetwork(nextDest);
                    if (detected) setChannel(detected);
                  }}
                  placeholder="0772 / 0752 or +256 7XX XXX XXX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount ({tenant.currency})</label>
              <input
                type="number"
                required
                min={1000}
                max={Math.max(1000, availableBalance)}
                value={amountUgx}
                onChange={(e) => setAmountUgx(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            {availableBalance < 1000 ? (
              <span className="text-xs text-amber-700">Minimum 1,000 {tenant.currency} confirmed online balance required to request a payout.</span>
            ) : (
              <span className="text-xs text-slate-500">Max withdrawable: {formatMoney(availableBalance, tenant.currency)}</span>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || availableBalance < 1000 || (channel === 'Bank Transfer' && !approvedBankLabel)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{submitting ? 'Submitting…' : 'Submit Payout Request'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Withdrawal History</h2>
          <p className="text-xs text-slate-500">Track all your withdrawal requests and their live payout status</p>
        </div>
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search payout reference, channel or destination..."
          rightSlot={<span>{filtered.length} payout(s)</span>}
        />
        {filtered.length === 0 ? (
          <EmptyTableState icon={Banknote} title="No withdrawals yet" description='Click "Request Withdrawal" to request your first payout.' />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Channel</th>
                    <th className="px-4 py-3 font-medium">Destination</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-4 py-3 font-medium text-right">Requested</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">
                        <div>{w.reference}</div>
                        {w.provider && (
                          <div className="text-[10px] font-normal uppercase text-slate-400">{w.provider}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{w.channel}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-600">{w.destination}</td>
                      <td className="px-4 py-3.5">
                        <span className={`font-semibold ${w.status === 'Completed' ? 'text-emerald-700' : w.status === 'Failed' ? 'text-red-600' : 'text-amber-700'}`}>
                          {w.status}
                        </span>
                        {w.statusMessage && (
                          <div className="mt-0.5 max-w-[220px] truncate text-[10px] text-slate-400" title={w.statusMessage}>
                            {w.statusMessage}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(w.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-500 tabular-nums">{formatDateTime(w.requestedAt)}</td>
                      <td className="px-6 py-3.5 text-right">
                        {w.status === 'Pending' && onRefreshWithdrawalStatus ? (
                          <button
                            type="button"
                            disabled={refreshingId === w.id}
                            onClick={() => void handleRefreshRow(w)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {refreshingId === w.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                            <span>Check Status</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {w.processedAt ? formatDateTime(w.processedAt) : '—'}
                          </span>
                        )}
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

// ============================================================================
// 6. SACCO SAVINGS VIEW
// ============================================================================
interface SaccoSavingsViewProps {
  tenant: Tenant;
  availableBalance: number;
  saccoState: SaccoAccountState;
  onConnectSacco: (saccoName: string, memberNumber: string) => void;
  onAddInstruction: (inst: Omit<SaccoInstruction, 'id' | 'createdAt'>) => void;
  onAddDestination: (dest: Omit<SaccoDestination, 'id' | 'savedUgx'>) => void;
  onTransferToSacco: (destinationId: string, amountUgx: number) => void;
}

export const SaccoSavingsView: React.FC<SaccoSavingsViewProps> = ({
  tenant,
  availableBalance,
  saccoState,
  onConnectSacco,
  onAddInstruction,
  onAddDestination,
  onTransferToSacco,
}) => {
  const { formatMoney } = usePrivacy();
  const [showConnectForm, setShowConnectForm] = useState(false);
  const [showInstForm, setShowInstForm] = useState(false);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [instSearch, setInstSearch] = useState('');
  const [transferSearch, setTransferSearch] = useState('');
  const [transferPerPage, setTransferPerPage] = useState(10);

  const [saccoName, setSaccoName] = useState(saccoState.saccoName || '');
  const [memberNo, setMemberNo] = useState(saccoState.memberNumber || '');
  const [instDest, setInstDest] = useState('Ordinary Savings Account');
  const [instFreq, setInstFreq] = useState<SaccoInstruction['frequency']>('Weekly');
  const [instPct, setInstPct] = useState('10% of online collections');
  const [goalName, setGoalName] = useState('');
  const [goalType, setGoalType] = useState<SaccoDestination['type']>('Custom Goal');
  const [goalTarget, setGoalTarget] = useState('500000');
  const [transferAmounts, setTransferAmounts] = useState<Record<string, string>>({});

  const totalSaved = saccoState.destinations.reduce((s, d) => s + d.savedUgx, 0);

  const filteredInstructions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    return saccoState.instructions.filter(
      (i) =>
        !q ||
        i.destinationName.toLowerCase().includes(q) ||
        i.frequency.toLowerCase().includes(q) ||
        i.percentageOrAmount.toLowerCase().includes(q),
    );
  }, [instSearch, saccoState.instructions]);

  const filteredTransfers = useMemo(() => {
    const q = transferSearch.trim().toLowerCase();
    return saccoState.transfers.filter(
      (t) => !q || t.destinationName.toLowerCase().includes(q) || t.status.toLowerCase().includes(q),
    );
  }, [saccoState.transfers, transferSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sacco Savings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Automate ISP reserve savings into your SACCO membership or custom expansion goals
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowConnectForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Landmark className="h-3.5 w-3.5" />
          <span>{saccoState.connected ? 'SACCO Settings' : 'Connect SACCO'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Available to move</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(availableBalance, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-amber-700">Earnings ready to send to savings</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">SACCO connection</div>
          <div className={`mt-2 text-lg font-semibold ${saccoState.connected ? 'text-emerald-700' : 'text-amber-700'}`}>
            {saccoState.connected ? `${saccoState.saccoName}` : 'Not connected'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {saccoState.connected ? `Member #${saccoState.memberNumber}` : 'Connect to start saving'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Saved to SACCO</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatMoney(totalSaved, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {saccoState.transfers.filter((t) => t.status === 'Confirmed').length} transfers confirmed
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Automatic savings</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {saccoState.instructions.filter((i) => i.active).length} active
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Create an instruction to save automatically</div>
        </div>
      </div>

      {showConnectForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConnectSacco(saccoName, memberNo);
            setShowConnectForm(false);
          }}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Connect your SACCO membership</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">SACCO Name</label>
              <input
                type="text"
                required
                value={saccoName}
                onChange={(e) => setSaccoName(e.target.value)}
                placeholder="e.g. Member SACCO"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Membership Number</label>
              <input
                type="text"
                required
                value={memberNo}
                onChange={(e) => setMemberNo(e.target.value)}
                placeholder="e.g. SACCO-001"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowConnectForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save SACCO Connection
            </button>
          </div>
        </form>
      )}

      {/* Automatic savings instructions & Destinations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Automatic savings instructions</h2>
              <p className="text-xs text-slate-500">Each instruction saves to one SACCO destination on its own schedule.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowInstForm((p) => !p)}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New instruction</span>
            </button>
          </div>

          <TableSearchBar
            value={instSearch}
            onChange={setInstSearch}
            placeholder="Search standing orders..."
            rightSlot={<span>{filteredInstructions.length} instruction(s)</span>}
          />

          <div className="p-6 space-y-4">
            {showInstForm && (
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 space-y-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={instDest}
                    onChange={(e) => setInstDest(e.target.value)}
                    placeholder="Destination"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={instFreq}
                    onChange={(e) => setInstFreq(e.target.value as SaccoInstruction['frequency'])}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                  <input
                    type="text"
                    value={instPct}
                    onChange={(e) => setInstPct(e.target.value)}
                    placeholder="e.g. 10% or UGX 50,000"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onAddInstruction({
                      tenantId: tenant.id,
                      destinationName: instDest,
                      frequency: instFreq,
                      percentageOrAmount: instPct,
                      active: true,
                    });
                    setShowInstForm(false);
                  }}
                  className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Save Instruction
                </button>
              </div>
            )}

            {filteredInstructions.length === 0 ? (
              <EmptyTableState
                icon={RefreshCw}
                title="No automatic savings instructions"
                description="Create an instruction to save into ordinary savings or an eligible goal."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredInstructions.map((inst) => (
                  <div key={inst.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{inst.destinationName}</div>
                      <div className="text-slate-500">{inst.frequency} · {inst.percentageOrAmount}</div>
                    </div>
                    <span className="font-semibold text-emerald-700">{inst.active ? 'Active' : 'Paused'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">SACCO savings destinations</h2>
              <p className="text-xs text-slate-500">Ordinary savings and goals available through your connected SACCO membership.</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setGoalType('Custom Goal');
                  setShowGoalForm((p) => !p);
                }}
                className="rounded-lg bg-teal-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-700"
              >
                + Custom goal
              </button>
              <button
                type="button"
                onClick={() => {
                  setGoalType('Annual Goal');
                  setShowGoalForm(true);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                + Annual goal
              </button>
            </div>
          </div>

          {showGoalForm && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="e.g. New MikroTik Tower Fund"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="Target UGX"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!goalName.trim()) return;
                  onAddDestination({
                    tenantId: tenant.id,
                    name: goalName.trim(),
                    type: goalType,
                    targetUgx: Math.max(10000, Number(goalTarget) || 500000),
                  });
                  setGoalName('');
                  setShowGoalForm(false);
                }}
                className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Create {goalType}
              </button>
            </div>
          )}

          {saccoState.destinations.length === 0 ? (
            <EmptyTableState
              icon={Flag}
              title="No destinations available"
              description="Destinations are loaded automatically from your connected SACCO membership."
            />
          ) : (
            <div className="space-y-3">
              {saccoState.destinations.map((dest) => {
                const pct = Math.min(100, Math.round((dest.savedUgx / Math.max(1, dest.targetUgx)) * 100));
                return (
                  <div key={dest.id} className="rounded-lg border border-slate-100 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{dest.name}</div>
                        <div className="text-[11px] text-slate-500">{dest.type}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <span className="font-semibold text-teal-700">{formatMoney(dest.savedUgx, tenant.currency)}</span>
                        <span className="text-slate-400"> / {formatMoney(dest.targetUgx, tenant.currency)}</span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <input
                        type="number"
                        placeholder="UGX"
                        value={transferAmounts[dest.id] || ''}
                        onChange={(e) => setTransferAmounts({ ...transferAmounts, [dest.id]: e.target.value })}
                        className="w-28 rounded-md border border-slate-200 px-2 py-1 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const amt = Number(transferAmounts[dest.id]) || 0;
                          if (amt <= 0) return;
                          onTransferToSacco(dest.id, amt);
                          setTransferAmounts({ ...transferAmounts, [dest.id]: '' });
                        }}
                        className="rounded-md bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white"
                      >
                        Deposit
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Connect your SACCO membership info banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex items-start gap-3">
        <Link2 className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
        <div className="flex-1 text-xs">
          <div className="font-semibold text-slate-900">Connect your SACCO membership</div>
          <p className="mt-1 text-slate-600">
            Link your Mukleinifi SACCO account to move earnings into your eligible savings destinations. The SACCO confirms the account is yours before anything can be sent. Use Connect SACCO above to start.
          </p>
        </div>
      </div>

      {/* Transfers Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Transfers</h2>
          <p className="text-xs text-slate-500">Money moved into ordinary savings or a selected SACCO goal.</p>
        </div>
        <TableSearchBar
          value={transferSearch}
          onChange={setTransferSearch}
          placeholder="Search transfer destination or status..."
          rightSlot={<span>{filteredTransfers.length} transfer(s)</span>}
        />
        {filteredTransfers.length === 0 ? (
          <EmptyTableState icon={Landmark} title="No transfers yet" description="Once you move earnings to your SACCO, each transfer appears here with its status." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Destination</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Amount</th>
                    <th className="px-6 py-3 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransfers.slice(0, transferPerPage).map((tr) => (
                    <tr key={tr.id}>
                      <td className="px-6 py-3 font-medium text-slate-900">{tr.destinationName}</td>
                      <td className={`px-4 py-3 font-semibold ${tr.status === 'Confirmed' ? 'text-emerald-700' : 'text-amber-700'}`}>{tr.status}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(tr.amountUgx, tenant.currency)}
                      </td>
                      <td className="px-6 py-3 text-right text-slate-500 tabular-nums">{formatDateTime(tr.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filteredTransfers.length} perPage={transferPerPage} onPerPageChange={setTransferPerPage} />
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 7. REFERRALS VIEW
// ============================================================================
interface ReferralsViewProps {
  tenant: Tenant;
  referrals: ReferralEntry[];
  withdrawals: ReferralWithdrawal[];
  onWithdrawReferral: (tenantId: string, phone: string, amountUgx: number) => void;
}

export const ReferralsView: React.FC<ReferralsViewProps> = ({
  tenant,
  referrals,
  withdrawals,
  onWithdrawReferral,
}) => {
  const { formatMoney } = usePrivacy();
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [openHow, setOpenHow] = useState(true);
  const [openTerms, setOpenTerms] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [phone, setPhone] = useState(tenant.phone);
  const [amount, setAmount] = useState('20000');

  const refCode = tenant.referralCode || tenant.slug.slice(0, 6).toUpperCase();
  const refUrl = `https://mukleinifi.ug/register?ref=${refCode}`;

  const totalEarned = referrals.reduce((s, r) => s + r.commissionEarnedUgx, 0);
  const thisMonthEarned = referrals
    .filter((r) => Date.now() - new Date(r.joinedAt).getTime() <= 30 * 86_400_000)
    .reduce((s, r) => s + r.commissionEarnedUgx, 0);
  const totalWithdrawn = withdrawals.reduce((s, w) => s + w.amountUgx, 0);
  const available = Math.max(0, totalEarned - totalWithdrawn);

  const filteredWithdrawals = useMemo(() => {
    const q = withdrawalSearch.trim().toLowerCase();
    return withdrawals.filter(
      (w) => !q || w.reference.toLowerCase().includes(q) || w.phone.toLowerCase().includes(q),
    );
  }, [withdrawalSearch, withdrawals]);

  const handleCopy = (kind: 'code' | 'link', text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Referrals</h1>
          <p className="mt-1 text-sm text-slate-500">
            Invite fellow Ugandan Wi-Fi &amp; ISP operators to Mukleinifi and earn 20% recurring subscription commission
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowWithdraw((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Banknote className="h-3.5 w-3.5" />
          <span>Withdraw Earnings</span>
        </button>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Referrals</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{referrals.length}</div>
          <div className="mt-1 text-[11px] text-amber-700">ISPs you referred</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Active Referrals</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {referrals.filter((r) => r.status === 'Active').length}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">Earning commission (6 months)</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Commission Rate</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">20%</div>
          <div className="mt-1 text-[11px] text-amber-700">On referral payments</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Available Balance</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(available, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            This month: {formatMoney(thisMonthEarned, tenant.currency)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Earned</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(totalEarned, tenant.currency)}
          </div>
          <div className="mt-1 text-[11px] text-sky-700">All-time earnings</div>
        </div>
      </div>

      {showWithdraw && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (available < 1000) return;
            const payout = Math.min(available, Math.max(1000, Number(amount) || 0));
            onWithdrawReferral(tenant.id, phone, payout);
            setShowWithdraw(false);
          }}
          className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-end gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Money Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount ({tenant.currency})</label>
            <input
              type="number"
              min={1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={available < 1000}
            className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Confirm Payout
          </button>
          {available < 1000 && (
            <span className="text-xs text-amber-700">Minimum 1,000 {tenant.currency} referral balance required.</span>
          )}
        </form>
      )}

      {/* Your Referral Program */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Your Referral Program</h2>
          <p className="text-xs text-slate-500">
            Share your referral link and earn 20% commission on every subscription payment from your referrals for 6 months!
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Your Referral Code</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm font-bold text-slate-900">
                {refCode}
              </div>
              <button
                type="button"
                onClick={() => handleCopy('code', refCode)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copied === 'code' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied === 'code' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Your Referral Link</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-xs text-slate-700">
                {refUrl}
              </div>
              <button
                type="button"
                onClick={() => handleCopy('link', refUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copied === 'link' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied === 'link' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Accordions */}
        <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
          <div className="py-2.5">
            <button
              type="button"
              onClick={() => setOpenHow((p) => !p)}
              className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-900"
            >
              <span>How It Works</span>
              <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${openHow ? 'rotate-180' : ''}`} />
            </button>
            {openHow && (
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                1. Share your unique referral link with other Wi-Fi hotspot operators. 2. When they activate a paid Mukleinifi subscription, you receive 20% of every monthly fee automatically for 6 months. 3. Withdraw directly to your MTN MoMo or Airtel Money wallet.
              </p>
            )}
          </div>
          <div className="py-2.5">
            <button
              type="button"
              onClick={() => setOpenTerms((p) => !p)}
              className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-900"
            >
              <span>Referral Terms — Please follow these rules to keep your commissions valid</span>
              <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${openTerms ? 'rotate-180' : ''}`} />
            </button>
            {openTerms && (
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Minimum withdrawal is UGX 10,000. Self-referrals across duplicate operator accounts are excluded. Commissions vest once the referred operator&apos;s subscription payment settles.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Referred Operators & Withdrawal History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Referred Operators ({referrals.length})</h2>
          </div>
          {referrals.length === 0 ? (
            <EmptyTableState icon={UserPlus} title="No referrals yet" description="Share your referral link above to start earning." />
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Business</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-3 font-medium text-slate-900">{r.referredBusinessName}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">{r.status}</td>
                    <td className="px-6 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(r.commissionEarnedUgx, tenant.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Withdrawal History</h2>
          </div>
          <TableSearchBar
            value={withdrawalSearch}
            onChange={setWithdrawalSearch}
            placeholder="Search payout reference or phone..."
            rightSlot={<span>{filteredWithdrawals.length} payout(s)</span>}
          />
          {filteredWithdrawals.length === 0 ? (
            <EmptyTableState
              icon={Banknote}
              title="No withdrawals yet"
              description="Request your first withdrawal when you have sufficient referral earnings."
            />
          ) : (
            <>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Reference</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-6 py-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWithdrawals.slice(0, perPage).map((w) => (
                    <tr key={w.id}>
                      <td className="px-6 py-3 font-mono font-medium text-slate-900">{w.reference}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{w.phone}</td>
                      <td className="px-6 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(w.amountUgx, tenant.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <PerPageFooter total={filteredWithdrawals.length} perPage={perPage} onPerPageChange={setPerPage} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
