import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type {
  ActiveSession,
  Customer,
  HotspotSite,
  PaymentRecord,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { formatDataSize, formatRelativeTime, formatUgx } from '../utils/formatters';

interface CustomersViewProps {
  tenant: Tenant;
  customers: Customer[];
  sites: HotspotSite[];
  vouchers: Voucher[];
  payments: PaymentRecord[];
  sessions: ActiveSession[];
  onRegisterCustomer: (input: {
    tenantId: string;
    name: string;
    phone: string;
    email: string;
    siteId: string;
  }) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  tenant,
  customers,
  sites,
  vouchers,
  payments,
  sessions,
  onRegisterCustomer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(customers[0]?.id || null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+256 7');
  const [email, setEmail] = useState('');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [customers, searchQuery]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || filtered[0] || null,
    [customers, filtered, selectedCustomerId],
  );

  const customerPayments = useMemo(() => {
    if (!selectedCustomer) return [];
    const normalized = selectedCustomer.phone.replace(/\s+/g, '');
    return payments.filter(
      (p) => p.customerId === selectedCustomer.id || p.phone.replace(/\s+/g, '') === normalized,
    );
  }, [payments, selectedCustomer]);

  const customerVouchers = useMemo(() => {
    if (!selectedCustomer) return [];
    const normalized = selectedCustomer.phone.replace(/\s+/g, '');
    return vouchers.filter((v) => v.customerPhone && v.customerPhone.replace(/\s+/g, '') === normalized);
  }, [selectedCustomer, vouchers]);

  const customerSessions = useMemo(() => {
    if (!selectedCustomer) return [];
    const normalized = selectedCustomer.phone.replace(/\s+/g, '');
    return sessions.filter((s) => s.customerPhone.replace(/\s+/g, '') === normalized);
  }, [selectedCustomer, sessions]);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onRegisterCustomer({
      tenantId: tenant.id,
      name,
      phone,
      email,
      siteId: siteId || sites[0]?.id || '',
    });
    setName('');
    setEmail('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Directory</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track hotspot subscribers, connected MAC devices, purchase history, and bandwidth consumption
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showForm ? 'Close Form' : 'Register Customer'}</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleRegister} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Register Hotspot Customer</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Doreen Namazzi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="doreen@mail.ug"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Primary Hotspot Site</label>
              <select
                value={siteId || sites[0]?.id || ''}
                onChange={(e) => setSiteId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Save Customer
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
            <span className="text-xs font-semibold text-slate-700">
              {filtered.length} Registered Customers
            </span>
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or phone..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Site</th>
                  <th className="px-4 py-3 font-medium text-right">Data Used</th>
                  <th className="px-4 py-3 font-medium text-right">Total Spent</th>
                  <th className="px-6 py-3 font-medium text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const site = sites.find((s) => s.id === c.siteId);
                  const active = selectedCustomer?.id === c.id;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-teal-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-6 py-3.5">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">{c.phone}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{site?.name || 'Main Zone'}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                        {formatDataSize(c.totalDataMb)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatUgx(c.totalSpentUgx, tenant.currency)}
                      </td>
                      <td className="px-6 py-3.5 text-right text-slate-500 tabular-nums">
                        {formatRelativeTime(c.lastSeenAt)}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                      No customers found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Customer Inspector */}
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          {selectedCustomer ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{selectedCustomer.name}</h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500">{selectedCustomer.phone}</p>
                {selectedCustomer.email && (
                  <p className="text-xs text-slate-500">{selectedCustomer.email}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-b border-slate-100 py-3.5 text-xs">
                <div>
                  <div className="text-slate-500">Lifetime Spend</div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                    {formatUgx(selectedCustomer.totalSpentUgx, tenant.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Active Sessions</div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                    {customerSessions.length} online
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">Connected MAC Devices</h3>
                {selectedCustomer.macAddresses.length > 0 ? (
                  <ul className="space-y-1 font-mono text-xs text-slate-600">
                    {selectedCustomer.macAddresses.map((mac) => (
                      <li key={mac}>{mac}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400">No MAC addresses recorded yet.</p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Voucher History ({customerVouchers.length})
                </h3>
                {customerVouchers.length > 0 ? (
                  <div className="space-y-2">
                    {customerVouchers.slice(0, 4).map((v) => (
                      <div key={v.id} className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-slate-900">{v.code}</span>
                        <span className="text-slate-500">{v.status}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No linked vouchers yet.</p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Purchase History ({customerPayments.length})
                </h3>
                {customerPayments.length > 0 ? (
                  <div className="space-y-2">
                    {customerPayments.slice(0, 4).map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs">
                        <span className="text-slate-700">{p.method}</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {formatUgx(p.amountUgx, tenant.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No recorded payments.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              Select a customer to view device and purchase details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
