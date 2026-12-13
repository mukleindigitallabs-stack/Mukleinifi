import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Gift,
  Link2,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Star,
  Trash2,
  Unplug,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import type {
  ActiveSession,
  BlockedDevice,
  Customer,
  CustomerFeedback,
  HotspotSite,
  InternetPackage,
  IpBinding,
  LeadRecord,
  LoyaltyTransaction,
  MikroTikRouter,
  PppoeUser,
  Tenant,
  Voucher,
  VoucherStatus,
} from '../types/mukleinifi';
import {
  downloadCsv,
  formatDataSize,
  formatDateTime,
  formatRelativeTime,
  formatUgx,
} from '../utils/formatters';
import { EmptyTableState, PerPageFooter, SegmentedTabs, TableSearchBar } from './shared/TableShell';

// ============================================================================
// 1. ACTIVE USERS VIEW
// ============================================================================
interface ActiveUsersViewProps {
  tenant: Tenant;
  sessions: ActiveSession[];
  vouchers: Voucher[];
  packages: InternetPackage[];
  routers: MikroTikRouter[];
  customers: Customer[];
  onDisconnectSession: (sessionId: string) => void;
}

export const ActiveUsersView: React.FC<ActiveUsersViewProps> = ({
  sessions,
  vouchers,
  packages,
  routers,
  customers,
  onDisconnectSession,
}) => {
  const [tab, setTab] = useState<'online' | 'offline' | 'all'>('online');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);

  const onlineCodes = useMemo(() => new Set(sessions.map((s) => s.voucherCode)), [sessions]);

  const offlineActiveVouchers = useMemo(
    () => vouchers.filter((v) => (v.status === 'Active' || v.status === 'Unused') && !onlineCodes.has(v.code)),
    [onlineCodes, vouchers],
  );

  const allActiveCount = sessions.length + offlineActiveVouchers.length;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const onlineRows = sessions.map((s) => {
      const pkg = packages.find((p) => p.id === s.packageId);
      const rtr = routers.find((r) => r.id === s.routerId);
      return {
        id: s.id,
        kind: 'online' as const,
        username: s.voucherCode,
        customerName: s.customerName,
        phone: s.customerPhone,
        packageName: pkg?.name || 'Hotspot Pass',
        routerName: rtr?.name || 'MikroTik',
        ipOrInfo: `${s.ipAddress} · ${s.macAddress}`,
        usageLabel: `${s.rxMb + s.txMb} MB`,
        expiresAt: s.expiresAt,
        sessionId: s.id,
      };
    });

    const offlineRows = offlineActiveVouchers.map((v) => {
      const pkg = packages.find((p) => p.id === v.packageId);
      const rtr = routers.find((r) => r.id === v.routerId);
      const cust = customers.find((c) => c.phone && v.customerPhone && c.phone === v.customerPhone);
      return {
        id: v.id,
        kind: 'offline' as const,
        username: v.code,
        customerName: cust?.name || (v.status === 'Unused' ? 'Unclaimed Voucher' : 'Subscriber'),
        phone: v.customerPhone || '—',
        packageName: pkg?.name || 'Hotspot Pass',
        routerName: rtr?.name || 'MikroTik',
        ipOrInfo: `PIN ${v.password} · ${v.status}`,
        usageLabel: formatDataSize(v.dataUsedMb),
        expiresAt: v.expiresAt,
        sessionId: null as string | null,
      };
    });

    const combined =
      tab === 'online' ? onlineRows : tab === 'offline' ? offlineRows : [...onlineRows, ...offlineRows];

    if (!q) return combined;
    return combined.filter(
      (r) =>
        r.username.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.ipOrInfo.toLowerCase().includes(q),
    );
  }, [customers, offlineActiveVouchers, packages, routers, search, sessions, tab]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Active Users</h1>
        <p className="mt-1 text-sm text-slate-500">
          Real-time hotspot sessions connected via MikroTik RouterOS API &amp; FreeRADIUS alongside ready/offline credentials
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">All Active</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{allActiveCount}</div>
          <div className="mt-1 text-xs text-slate-500">Active passes &amp; live sessions</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Online Now</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">{sessions.length}</div>
          <div className="mt-1 text-xs text-slate-500">Authenticated on MikroTik</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Offline</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {offlineActiveVouchers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Valid credentials currently idle</div>
        </div>
      </div>

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as 'online' | 'offline' | 'all')}
        tabs={[
          { id: 'online', label: 'Online Now', count: sessions.length },
          { id: 'offline', label: 'Offline', count: offlineActiveVouchers.length },
          { id: 'all', label: 'All Active', count: allActiveCount },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search voucher, customer, phone, IP or MAC..."
          rightSlot={<span>{rows.length} user(s)</span>}
        />

        {rows.length === 0 ? (
          <EmptyTableState
            icon={Wifi}
            title="No active users in this view"
            description="Authenticate a voucher via the Captive Portal or switch tabs to inspect idle credentials."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Voucher / User</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Package &amp; Router</th>
                    <th className="px-4 py-3 font-medium">Network / Credential</th>
                    <th className="px-4 py-3 font-medium text-right">Traffic</th>
                    <th className="px-4 py-3 font-medium">State</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, perPage).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">{r.username}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">{r.customerName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{r.phone}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800">{r.packageName}</div>
                        <div className="text-[11px] text-slate-500">{r.routerName}</div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600">{r.ipOrInfo}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">{r.usageLabel}</td>
                      <td className="px-4 py-3.5">
                        <span className={`font-semibold ${r.kind === 'online' ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {r.kind === 'online' ? 'Online' : 'Offline'}
                        </span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        {r.sessionId ? (
                          <button
                            type="button"
                            onClick={() => onDisconnectSession(r.sessionId!)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                          >
                            <Unplug className="h-3 w-3" />
                            <span>Disconnect</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {r.expiresAt ? formatRelativeTime(r.expiresAt) : 'First login'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={rows.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. EXPIRED USERS VIEW
// ============================================================================
interface ExpiredUsersViewProps {
  vouchers: Voucher[];
  packages: InternetPackage[];
  customers: Customer[];
  onReactivateVoucher: (voucherId: string, nextStatus: VoucherStatus) => void;
}

export const ExpiredUsersView: React.FC<ExpiredUsersViewProps> = ({
  vouchers,
  packages,
  customers,
  onReactivateVoucher,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const expiredVouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers
      .filter((v) => v.status === 'Expired')
      .filter((v) => {
        if (!q) return true;
        const cust = customers.find((c) => c.phone && v.customerPhone && c.phone === v.customerPhone);
        return (
          v.code.toLowerCase().includes(q) ||
          (v.customerPhone && v.customerPhone.toLowerCase().includes(q)) ||
          (cust && cust.name.toLowerCase().includes(q))
        );
      });
  }, [customers, search, vouchers]);

  const toggleAll = () => {
    if (selectedIds.size === expiredVouchers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(expiredVouchers.map((v) => v.id)));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Expired Users</h1>
          <p className="mt-1 text-sm text-slate-500">
            Subscribers and vouchers whose access window has elapsed · follow up or re-issue credentials
          </p>
        </div>
        {selectedIds.size > 0 && (
          <button
            type="button"
            onClick={() => {
              selectedIds.forEach((id) => onReactivateVoucher(id, 'Archived'));
              setSelectedIds(new Set());
            }}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Archive Selected ({selectedIds.size})
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search username, full name or phone..."
          rightSlot={<span>{expiredVouchers.length} expired account(s)</span>}
        />

        {expiredVouchers.length === 0 ? (
          <EmptyTableState
            icon={Clock}
            title="No expired users"
            description="Expired hotspot passes and subscriber accounts will appear here automatically."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pl-5 pr-2 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={selectedIds.size > 0 && selectedIds.size === expiredVouchers.length}
                        onChange={toggleAll}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                        aria-label="Select all expired users"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Username</th>
                    <th className="px-4 py-3 font-medium">Full Name</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Package</th>
                    <th className="px-4 py-3 font-medium">Expiry Date</th>
                    <th className="px-4 py-3 font-medium">Expired</th>
                    <th className="px-6 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiredVouchers.slice(0, perPage).map((v) => {
                    const pkg = packages.find((p) => p.id === v.packageId);
                    const cust = customers.find((c) => c.phone && v.customerPhone && c.phone === v.customerPhone);
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="pl-5 pr-2 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(v.id)}
                            onChange={() => {
                              const next = new Set(selectedIds);
                              if (next.has(v.id)) next.delete(v.id);
                              else next.add(v.id);
                              setSelectedIds(next);
                            }}
                            className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                          />
                        </td>
                        <td className="px-4 py-3.5 font-mono font-semibold text-slate-900">{v.code}</td>
                        <td className="px-4 py-3.5 font-medium text-slate-800">{cust?.name || 'Hotspot User'}</td>
                        <td className="px-4 py-3.5 font-mono text-slate-600">{v.customerPhone || '—'}</td>
                        <td className="px-4 py-3.5 font-semibold text-red-600">Expired</td>
                        <td className="px-4 py-3.5 text-slate-700">{pkg?.name || 'Package'}</td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                          {formatDateTime(v.expiresAt || v.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-500 tabular-nums">
                          {formatRelativeTime(v.expiresAt || v.createdAt)}
                        </td>
                        <td className="px-6 py-3.5 text-right space-x-3">
                          <button
                            type="button"
                            onClick={() => onReactivateVoucher(v.id, 'Unused')}
                            className="font-medium text-teal-700 hover:underline"
                          >
                            Reset Unused
                          </button>
                          <button
                            type="button"
                            onClick={() => onReactivateVoucher(v.id, 'Archived')}
                            className="font-medium text-slate-500 hover:underline"
                          >
                            Archive
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={expiredVouchers.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. IP BINDINGS VIEW
// ============================================================================
interface IpBindingsViewProps {
  tenantId: string;
  bindings: IpBinding[];
  routers: MikroTikRouter[];
  onCreateBinding: (input: Omit<IpBinding, 'id' | 'createdAt'>) => void;
  onDeleteBinding: (id: string) => void;
}

export const IpBindingsView: React.FC<IpBindingsViewProps> = ({
  tenantId,
  bindings,
  routers,
  onCreateBinding,
  onDeleteBinding,
}) => {
  const [tab, setTab] = useState<'Active' | 'Expired' | 'All'>('Active');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [macAddress, setMacAddress] = useState('');
  const [address, setAddress] = useState('');
  const [toAddress, setToAddress] = useState('');
  const [type, setType] = useState<IpBinding['type']>('bypassed');
  const [comment, setComment] = useState('');

  const counts = useMemo(
    () => ({
      Active: bindings.filter((b) => b.status === 'Active').length,
      Expired: bindings.filter((b) => b.status === 'Expired').length,
      All: bindings.length,
    }),
    [bindings],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bindings.filter((b) => {
      if (tab !== 'All' && b.status !== tab) return false;
      if (!q) return true;
      return (
        b.macAddress.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q) ||
        b.comment.toLowerCase().includes(q)
      );
    });
  }, [bindings, search, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!macAddress.trim()) return;
    onCreateBinding({
      tenantId,
      routerId: routerId || routers[0]?.id || '',
      macAddress: macAddress.trim().toUpperCase(),
      address: address.trim(),
      toAddress: toAddress.trim() || address.trim(),
      type,
      comment: comment.trim() || 'Static MikroTik bypass',
      status: 'Active',
      expiresAt: null,
    });
    setMacAddress('');
    setComment('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">IP Bindings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Synchronize MikroTik <span className="font-mono text-xs">/ip/hotspot/ip-binding</span> rules for bypassed POS terminals, printers &amp; VIP devices
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showForm ? 'Close Form' : 'Bind IP'}</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Create MikroTik IP Binding</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">MAC Address</label>
              <input
                type="text"
                required
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="AA:BB:CC:DD:EE:FF"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Source IP Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="172.16.40.10"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">To-Address (Translated)</label>
              <input
                type="text"
                value={toAddress}
                onChange={(e) => setToAddress(e.target.value)}
                placeholder="172.16.40.10"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Binding Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as IpBinding['type'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="bypassed">Bypassed (Skip Captive Portal)</option>
                <option value="regular">Regular</option>
                <option value="blocked">Blocked</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">MikroTik Router</label>
              <select
                value={routerId || routers[0]?.id || ''}
                onChange={(e) => setRouterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Comment</label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. Reception POS terminal"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Save &amp; Sync Binding
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as 'Active' | 'Expired' | 'All')}
        tabs={[
          { id: 'Active', label: 'Active', count: counts.Active },
          { id: 'Expired', label: 'Expired', count: counts.Expired },
          { id: 'All', label: 'All', count: counts.All },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search MAC, IP or comment..."
          rightSlot={<span>{filtered.length} binding rule(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Link2} title="No IP bindings" description="Bind a MAC/IP pair to bypass captive login." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">MAC Address</th>
                    <th className="px-4 py-3 font-medium">IP / To-Address</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Router</th>
                    <th className="px-4 py-3 font-medium">Comment</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((b) => {
                    const rtr = routers.find((r) => r.id === b.routerId);
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">{b.macAddress}</td>
                        <td className="px-4 py-3.5 font-mono text-slate-700">
                          {b.address} → {b.toAddress}
                        </td>
                        <td className="px-4 py-3.5 font-mono capitalize text-slate-800">{b.type}</td>
                        <td className="px-4 py-3.5 text-slate-600">{rtr?.name || 'MikroTik'}</td>
                        <td className="px-4 py-3.5 text-slate-600">{b.comment}</td>
                        <td className="px-4 py-3.5">
                          <span className={b.status === 'Active' ? 'font-semibold text-emerald-700' : 'text-slate-500'}>
                            {b.status}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteBinding(b.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete binding ${b.macAddress}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
// 4. PPPoE USERS VIEW
// ============================================================================
interface PppoeUsersViewProps {
  tenantId: string;
  pppoeUsers: PppoeUser[];
  packages: InternetPackage[];
  routers: MikroTikRouter[];
  onCreatePppoeUser: (input: Omit<PppoeUser, 'id' | 'createdAt' | 'rxMb' | 'txMb' | 'online'>) => void;
  onUpdatePppoeUser: (id: string, patch: Partial<PppoeUser>) => void;
  onRefreshStatuses: (tenantId: string) => void;
}

export const PppoeUsersView: React.FC<PppoeUsersViewProps> = ({
  tenantId,
  pppoeUsers,
  packages,
  routers,
  onCreatePppoeUser,
  onUpdatePppoeUser,
  onRefreshStatuses,
}) => {
  const [tab, setTab] = useState<'Online' | 'Offline' | 'Active' | 'Pending' | 'Expired' | 'All'>('All');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const [showUsageModal, setShowUsageModal] = useState(false);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [staticIp, setStaticIp] = useState('');

  const counts = useMemo(
    () => ({
      Online: pppoeUsers.filter((u) => u.online).length,
      Offline: pppoeUsers.filter((u) => !u.online).length,
      Active: pppoeUsers.filter((u) => u.status === 'Active').length,
      Pending: pppoeUsers.filter((u) => u.status === 'Pending Registration').length,
      Expired: pppoeUsers.filter((u) => u.status === 'Expired').length,
      All: pppoeUsers.length,
    }),
    [pppoeUsers],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pppoeUsers.filter((u) => {
      if (tab === 'Online' && !u.online) return false;
      if (tab === 'Offline' && u.online) return false;
      if (tab === 'Active' && u.status !== 'Active') return false;
      if (tab === 'Pending' && u.status !== 'Pending Registration') return false;
      if (tab === 'Expired' && u.status !== 'Expired') return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.staticIp.toLowerCase().includes(q)
      );
    });
  }, [pppoeUsers, search, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !fullName.trim()) return;
    onCreatePppoeUser({
      tenantId,
      username: username.trim(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      packageId: packageId || packages[0]?.id || '',
      routerId: routerId || routers[0]?.id || '',
      staticIp: staticIp.trim(),
      status: 'Pending Registration',
      expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });
    setUsername('');
    setFullName('');
    setPhone('');
    setStaticIp('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">PPPoE Users</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage PPPoE subscriber records, service status, static IP assignments, and recent RADIUS usage
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowUsageModal((p) => !p)}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Data usage
          </button>
          <button
            type="button"
            onClick={() => onRefreshStatuses(tenantId)}
            title="Update status and usage from the latest RADIUS accounting records"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh from RADIUS</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
          <span>New Subscriber</span>
          </button>
        </div>
      </div>

      {showUsageModal && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">PPPoE Data Usage Summary</h2>
            <button type="button" onClick={() => setShowUsageModal(false)} className="text-xs text-slate-500 hover:text-slate-900">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {pppoeUsers.map((u) => (
              <div key={u.id} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs">
                <div className="font-semibold text-slate-900">{u.fullName}</div>
                <div className="font-mono text-[11px] text-slate-500">{u.username}</div>
                <div className="mt-2 font-mono font-semibold text-teal-700 tabular-nums">
                  Rx {formatDataSize(u.rxMb)} · Tx {formatDataSize(u.txMb)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Add PPPoE Subscriber</h2>
          <p className="text-xs text-slate-500">Creates a pending subscriber record. Router provisioning is not configured, so no PPPoE password is collected or stored.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name / Premises</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kira Bakery Fiber"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">PPPoE Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. kirabakery_pppoe"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 000 000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Package</label>
              <select
                value={packageId || packages[0]?.id || ''}
                onChange={(e) => setPackageId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.downloadMbps}M/{p.uploadMbps}M)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Static IP &amp; Router</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={staticIp}
                  onChange={(e) => setStaticIp(e.target.value)}
                  placeholder="10.10.20.25"
                  className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
                <select
                  value={routerId || routers[0]?.id || ''}
                  onChange={(e) => setRouterId(e.target.value)}
                  className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-xs bg-white focus:border-teal-600 focus:outline-none"
                >
                  {routers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save Subscriber Record
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'Online', label: 'Online', count: counts.Online },
          { id: 'Offline', label: 'Offline', count: counts.Offline },
          { id: 'Active', label: 'Active', count: counts.Active },
          { id: 'Pending', label: 'Pending Registrations', count: counts.Pending },
          { id: 'Expired', label: 'Expired', count: counts.Expired },
          { id: 'All', label: 'All', count: counts.All },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search PPPoE username, name, phone, static IP..."
          rightSlot={<span>{filtered.length} PPPoE account(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Radio} title="No PPPoE users" description="Create a PPPoE account or switch tabs." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Username / Full Name</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Package / Router</th>
                    <th className="px-4 py-3 font-medium">Static IP</th>
                    <th className="px-4 py-3 font-medium text-right">Usage (Rx / Tx)</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((u) => {
                    const pkg = packages.find((p) => p.id === u.packageId);
                    const rtr = routers.find((r) => r.id === u.routerId);
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-mono font-semibold text-slate-900">{u.username}</div>
                          <div className="text-[11px] text-slate-500">{u.fullName}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-600">{u.phone}</td>
                        <td className="px-4 py-3.5">
                          <div className="text-slate-800">{pkg?.name || 'Fiber Plan'}</div>
                          <div className="text-[11px] text-slate-500">{rtr?.name || 'Router'}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-700">{u.staticIp}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                          {formatDataSize(u.rxMb)} / {formatDataSize(u.txMb)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className={`font-semibold ${u.online ? 'text-emerald-700' : 'text-slate-600'}`}>
                            {u.online ? 'Online' : u.status}
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-right space-x-2">
                          {u.status === 'Pending Registration' && (
                            <button
                              type="button"
                              onClick={() => onUpdatePppoeUser(u.id, { status: 'Active', online: false })}
                              className="font-semibold text-teal-700 hover:underline"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePppoeUser(u.id, {
                                status: u.status === 'Suspended' ? 'Active' : 'Suspended',
                                online: false,
                              })
                            }
                            className="font-medium text-slate-600 hover:underline"
                          >
                            {u.status === 'Suspended' ? 'Activate' : 'Suspend'}
                          </button>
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
// 5. BLOCKED DEVICES VIEW
// ============================================================================
interface BlockedDevicesViewProps {
  tenantId: string;
  blockedDevices: BlockedDevice[];
  routers: MikroTikRouter[];
  onBlockDevice: (input: Omit<BlockedDevice, 'id' | 'blockedAt' | 'blockedBy'>) => void;
  onUnblockDevice: (id: string) => void;
}

export const BlockedDevicesView: React.FC<BlockedDevicesViewProps> = ({
  tenantId,
  blockedDevices,
  routers,
  onBlockDevice,
  onUnblockDevice,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const [macAddress, setMacAddress] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [reason, setReason] = useState('Repeated MAC spoofing / unauthorized tethering');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blockedDevices.filter(
      (b) =>
        !q ||
        b.macAddress.toLowerCase().includes(q) ||
        b.deviceLabel.toLowerCase().includes(q) ||
        b.reason.toLowerCase().includes(q),
    );
  }, [blockedDevices, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!macAddress.trim()) return;
    onBlockDevice({
      tenantId,
      macAddress: macAddress.trim().toUpperCase(),
      deviceLabel: deviceLabel.trim() || 'Unknown Device',
      customerPhone: customerPhone.trim() || '—',
      routerId: routerId || routers[0]?.id || '',
      reason: reason.trim(),
    });
    setMacAddress('');
    setDeviceLabel('');
    setCustomerPhone('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Blocked Devices</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quarantined hardware MAC addresses blocked at MikroTik hotspot &amp; RADIUS authentication
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Ban className="h-3.5 w-3.5" />
          <span>Block Device</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Block Hardware MAC Address</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">MAC Address</label>
              <input
                type="text"
                required
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="B4:2E:99:11:22:33"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Device Label</label>
              <input
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="e.g. Unknown Android Hotspot"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">MikroTik Router</label>
              <select
                value={routerId || routers[0]?.id || ''}
                onChange={(e) => setRouterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Block Reason</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone (Optional)</label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">
              Confirm Block
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search MAC address, device label, reason..."
          rightSlot={<span>{filtered.length} blocked device(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Ban} title="No blocked devices" description="No devices are currently quarantined." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">MAC Address</th>
                    <th className="px-4 py-3 font-medium">Device / Phone</th>
                    <th className="px-4 py-3 font-medium">Router</th>
                    <th className="px-4 py-3 font-medium">Reason</th>
                    <th className="px-4 py-3 font-medium">Blocked</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((b) => {
                    const rtr = routers.find((r) => r.id === b.routerId);
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-mono font-semibold text-slate-900">{b.macAddress}</td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">{b.deviceLabel}</div>
                          <div className="font-mono text-[11px] text-slate-500">{b.customerPhone}</div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{rtr?.name || 'All Routers'}</td>
                        <td className="px-4 py-3.5 text-slate-600">{b.reason}</td>
                        <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatRelativeTime(b.blockedAt)}</td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onUnblockDevice(b.id)}
                            className="font-semibold text-teal-700 hover:underline"
                          >
                            Unblock
                          </button>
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
// 6. LOYALTY POINTS VIEW
// ============================================================================
interface LoyaltyPointsViewProps {
  tenant: Tenant;
  customers: Customer[];
  transactions: LoyaltyTransaction[];
  onAdjustPoints: (input: { tenantId: string; customerId: string; delta: number; reason: string }) => void;
}

export const LoyaltyPointsView: React.FC<LoyaltyPointsViewProps> = ({
  tenant,
  customers,
  transactions,
  onAdjustPoints,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id || '');
  const [delta, setDelta] = useState('50');
  const [reason, setReason] = useState('Bonus points for loyal weekly renewal');

  const rankedCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...customers]
      .sort((a, b) => (b.loyaltyPoints || 0) - (a.loyaltyPoints || 0))
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q));
  }, [customers, search]);

  const handleAdjust = (e: React.FormEvent, multiplier: 1 | -1) => {
    e.preventDefault();
    const cid = selectedCustomerId || customers[0]?.id;
    const pts = Math.abs(Number(delta) || 0);
    if (!cid || pts <= 0) return;
    onAdjustPoints({
      tenantId: tenant.id,
      customerId: cid,
      delta: pts * multiplier,
      reason: reason.trim() || (multiplier > 0 ? 'Operator bonus award' : 'Reward voucher redemption'),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Loyalty Points</h1>
        <p className="mt-1 text-sm text-slate-500">
          Track subscriber points balances, award bonus credits, and audit reward redemptions
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <TableSearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search customer or phone..."
            rightSlot={<span>{rankedCustomers.length} subscriber(s)</span>}
          />
          {rankedCustomers.length === 0 ? (
            <EmptyTableState icon={Gift} title="No Loyalty Points" description="Points accumulate automatically as customers purchase packages." />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="px-6 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium text-right">Total Spend</th>
                      <th className="px-4 py-3 font-medium text-right">Points Balance</th>
                      <th className="px-6 py-3 font-medium text-right">Quick Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rankedCustomers.slice(0, perPage).map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-semibold text-slate-900">{c.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{c.phone}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                          {formatUgx(c.totalSpentUgx, tenant.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-teal-700 tabular-nums">
                          {(c.loyaltyPoints || 0).toLocaleString()} pts
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedCustomerId(c.id)}
                            className="font-medium text-slate-700 hover:text-teal-700"
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PerPageFooter total={rankedCustomers.length} perPage={perPage} onPerPageChange={setPerPage} />
            </>
          )}
        </div>

        <form onSubmit={(e) => handleAdjust(e, 1)} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Award or Redeem Points</h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Customer</label>
            <select
              value={selectedCustomerId || customers[0]?.id || ''}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-teal-600 focus:outline-none"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.loyaltyPoints || 0} pts)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Points Amount</label>
            <input
              type="number"
              min={1}
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Note</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              + Award Points
            </button>
            <button
              type="button"
              onClick={(e) => handleAdjust(e, -1)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              - Redeem Points
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Points Transaction History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-6 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Reason</th>
                <th className="px-4 py-3 font-medium text-right">Change</th>
                <th className="px-4 py-3 font-medium text-right">Balance After</th>
                <th className="px-6 py-3 font-medium text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3 font-medium text-slate-900">
                    {t.customerName} <span className="font-mono text-[11px] text-slate-500">· {t.phone}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{t.reason}</td>
                  <td
                    className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                      t.pointsDelta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {t.pointsDelta >= 0 ? `+${t.pointsDelta}` : t.pointsDelta}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">{t.balanceAfter}</td>
                  <td className="px-6 py-3 text-right text-slate-500 tabular-nums">{formatRelativeTime(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 7. FEEDBACK VIEW
// ============================================================================
interface FeedbackViewProps {
  feedbacks: CustomerFeedback[];
  sites: HotspotSite[];
  onToggleReviewed: (id: string) => void;
}

export const FeedbackView: React.FC<FeedbackViewProps> = ({
  feedbacks,
  sites,
  onToggleReviewed,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);

  const avgRating = useMemo(() => {
    if (feedbacks.length === 0) return '0.0';
    const sum = feedbacks.reduce((s, f) => s + f.rating, 0);
    return (sum / feedbacks.length).toFixed(1);
  }, [feedbacks]);

  const positiveCount = feedbacks.filter((f) => f.rating >= 4).length;
  const negativeCount = feedbacks.filter((f) => f.rating <= 2).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedbacks.filter(
      (f) =>
        !q ||
        f.customerName.toLowerCase().includes(q) ||
        f.comment.toLowerCase().includes(q) ||
        f.phone.toLowerCase().includes(q),
    );
  }, [feedbacks, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Feedback</h1>
        <p className="mt-1 text-sm text-slate-500">
          Direct customer ratings &amp; service comments submitted from your Captive Portal
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Feedback</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{feedbacks.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Average Rating</div>
          <div className="mt-2 flex items-center gap-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            <span>{avgRating}</span>
            <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Positive (ratings 4–5)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">{positiveCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Negative (ratings 1–2)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums">{negativeCount}</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search customer, phone or feedback comment..."
          rightSlot={<span>{filtered.length} response(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={MessageSquare} title="No feedback yet" description="Captive portal ratings will appear here." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Site</th>
                    <th className="px-4 py-3 font-medium">Rating</th>
                    <th className="px-4 py-3 font-medium">Comment</th>
                    <th className="px-4 py-3 font-medium">Submitted</th>
                    <th className="px-6 py-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((f) => {
                    const site = sites.find((s) => s.id === f.siteId);
                    return (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-semibold text-slate-900">{f.customerName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{f.phone}</div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{site?.name || 'Hotspot'}</td>
                        <td className="px-4 py-3.5">
                          <div className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`h-3.5 w-3.5 ${
                                  n <= f.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 max-w-sm">{f.comment}</td>
                        <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatRelativeTime(f.createdAt)}</td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onToggleReviewed(f.id)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              f.reviewed
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {f.reviewed && <CheckCircle2 className="h-3 w-3" />}
                            <span>{f.reviewed ? 'Reviewed' : 'Mark Reviewed'}</span>
                          </button>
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
// 8. LEADS VIEW
// ============================================================================
interface LeadsViewProps {
  tenant: Tenant;
  leads: LeadRecord[];
  sites: HotspotSite[];
  onAddLead: (input: Omit<LeadRecord, 'id' | 'createdAt'>) => void;
  onUpdateLeadStatus: (id: string, status: LeadRecord['status']) => void;
}

export const LeadsView: React.FC<LeadsViewProps> = ({
  tenant,
  leads,
  sites,
  onAddLead,
  onUpdateLeadStatus,
}) => {
  const [tab, setTab] = useState<'All' | LeadRecord['status']>('All');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [source, setSource] = useState<LeadRecord['source']>('Captive Portal');
  const [notes, setNotes] = useState('');

  const counts = useMemo(
    () => ({
      All: leads.length,
      New: leads.filter((l) => l.status === 'New').length,
      'Free Trial': leads.filter((l) => l.status === 'Free Trial').length,
      Contacted: leads.filter((l) => l.status === 'Contacted').length,
      Converted: leads.filter((l) => l.status === 'Converted').length,
      Lost: leads.filter((l) => l.status === 'Lost').length,
    }),
    [leads],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (tab !== 'All' && l.status !== tab) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.notes.toLowerCase().includes(q)
      );
    });
  }, [leads, search, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;
    onAddLead({
      tenantId: tenant.id,
      name: name.trim(),
      phone: phone.trim(),
      siteId: siteId || sites[0]?.id || '',
      source,
      status: source === 'Free Trial' ? 'Free Trial' : 'New',
      notes: notes.trim(),
    });
    setName('');
    setNotes('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Leads</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track free-trial hotspot visitors and prospective home/SME PPPoE installations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `mukleinifi-${tenant.slug}-leads.csv`,
                ['Name', 'Phone', 'Source', 'Status', 'Notes', 'Created'],
                filtered.map((l) => [l.name, l.phone, l.source, l.status, l.notes, l.createdAt]),
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>New lead</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Add Prospective Lead</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Lead Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadRecord['source'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Captive Portal">Captive Portal</option>
                <option value="Free Trial">Free Trial</option>
                <option value="Walk-in">Walk-in</option>
                <option value="WhatsApp">WhatsApp</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Zone / Site</label>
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
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Requested monthly fiber quote or free trial follow-up"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save Lead
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'All', label: 'All', count: counts.All },
          { id: 'New', label: 'New', count: counts.New },
          { id: 'Free Trial', label: 'Free Trial', count: counts['Free Trial'] },
          { id: 'Contacted', label: 'Contacted', count: counts.Contacted },
          { id: 'Converted', label: 'Converted', count: counts.Converted },
          { id: 'Lost', label: 'Lost', count: counts.Lost },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search lead name, phone, notes..."
          rightSlot={<span>{filtered.length} lead(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={UserPlus} title="No leads" description="Add a lead or adjust your stage filter." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Lead</th>
                    <th className="px-4 py-3 font-medium">Source &amp; Site</th>
                    <th className="px-4 py-3 font-medium">Notes</th>
                    <th className="px-4 py-3 font-medium">Captured</th>
                    <th className="px-6 py-3 font-medium text-right">Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((l) => {
                    const site = sites.find((s) => s.id === l.siteId);
                    return (
                      <tr key={l.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-semibold text-slate-900">{l.name}</div>
                          <div className="font-mono text-[11px] text-slate-500">{l.phone}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-800">{l.source}</div>
                          <div className="text-[11px] text-slate-500">{site?.name || 'Hotspot'}</div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 max-w-sm">{l.notes || '—'}</td>
                        <td className="px-4 py-3.5 text-slate-500 tabular-nums">{formatRelativeTime(l.createdAt)}</td>
                        <td className="px-6 py-3.5 text-right">
                          <select
                            value={l.status}
                            onChange={(e) => onUpdateLeadStatus(l.id, e.target.value as LeadRecord['status'])}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
                          >
                            <option value="New">New</option>
                            <option value="Free Trial">Free Trial</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Converted">Converted</option>
                            <option value="Lost">Lost</option>
                          </select>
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
// 9. CUSTOMER ANALYTICS VIEW
// ============================================================================
interface CustomerAnalyticsViewProps {
  tenant: Tenant;
  customers: Customer[];
  sessions: ActiveSession[];
}

export const CustomerAnalyticsView: React.FC<CustomerAnalyticsViewProps> = ({
  tenant,
  customers,
  sessions,
}) => {
  const [range, setRange] = useState<'week' | '30d'>('week');
  const [topSearch, setTopSearch] = useState('');
  const [topPerPage, setTopPerPage] = useState(10);

  const newCustomers = customers.filter((c) => Date.now() - new Date(c.createdAt).getTime() <= 30 * 86_400_000).length;
  const returningCustomers = customers.filter((c) => c.vouchersCount > 1).length;
  const lostCustomers = customers.filter((c) => c.status === 'Expired' || c.status === 'Suspended').length;
  const activeWithPlan = customers.filter((c) => c.status === 'Active').length;
  const retentionRate =
    customers.length > 0 ? Math.round(((customers.length - lostCustomers) / customers.length) * 100) : 0;

  const dailyUsagePoints = useMemo(() => {
    const count = range === 'week' ? 7 : 30;
    const mbByDay: Record<string, number> = {};
    sessions.forEach((ses) => {
      const key = ses.startedAt.slice(0, 10);
      mbByDay[key] = (mbByDay[key] || 0) + ses.rxMb + ses.txMb;
    });
    customers.forEach((c) => {
      if (c.totalDataMb <= 0) return;
      const key = (c.lastSeenAt || c.createdAt).slice(0, 10);
      mbByDay[key] = (mbByDay[key] || 0) + c.totalDataMb;
    });
    const out: Array<{ label: string; shortLabel: string; gb: number }> = [];
    for (let i = count - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      out.push({
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        shortLabel:
          range === 'week'
            ? d.toLocaleDateString('en-US', { weekday: 'short' })
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        gb: Number(((mbByDay[key] || 0) / 1024).toFixed(1)),
      });
    }
    return out;
  }, [customers, range, sessions]);

  const retentionTrend = useMemo(() => {
    const now = new Date();
    const out: Array<{ month: string; customers: number; rate: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEndMs = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999).getTime();
      const cohort = customers.filter((c) => new Date(c.createdAt).getTime() <= monthEndMs);
      const retained = cohort.filter((c) => c.status !== 'Expired' && c.status !== 'Suspended').length;
      out.push({
        month: monthStart.toLocaleDateString('en-US', { month: 'short' }),
        customers: cohort.length,
        rate: cohort.length > 0 ? Math.round((retained / cohort.length) * 100) : 0,
      });
    }
    return out;
  }, [customers]);

  const topDataUsers = useMemo(() => {
    const q = topSearch.trim().toLowerCase();
    return [...customers]
      .sort((a, b) => b.totalDataMb - a.totalDataMb)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q));
  }, [customers, topSearch]);

  const maxGb = Math.max(1, ...dailyUsagePoints.map((d) => d.gb));
  const maxTrendCustomers = Math.max(1, ...retentionTrend.map((r) => r.customers));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Analytics</h1>
        <p className="mt-1 text-sm text-slate-500">
          Track customer retention, churn, and lifecycle for support outreach
        </p>
      </div>

      {/* Customer Retention Overview */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Customer Retention Overview</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">New Customers</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{newCustomers}</div>
            <div className="mt-1 text-[11px] text-sky-700">New this month</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Returning Customers</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">{returningCustomers}</div>
            <div className="mt-1 text-[11px] text-emerald-700">Repeat voucher buyers</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Lost Customers</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums">{lostCustomers}</div>
            <div className="mt-1 text-[11px] text-red-600">Expired or suspended</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Retention Rate</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">{retentionRate}%</div>
            <div className="mt-1 text-[11px] text-emerald-700">Active retention health</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium text-slate-500">Active cycles tracked</div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{activeWithPlan}</div>
            <div className="mt-1 text-[11px] text-slate-500">
              {activeWithPlan > 0 ? 'Active customers with a plan' : 'No active customers with a plan'}
            </div>
          </div>
        </div>
      </div>

      {/* Daily Data Usage Trend */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Daily Data Usage Trend</h2>
            <p className="text-xs text-slate-500">Total data consumed across all routers and customers (GB).</p>
          </div>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as 'week' | '30d')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="week">This Week</option>
            <option value="30d">Last 30 Days</option>
          </select>
        </div>

        <div className="flex gap-3">
          <div className="flex flex-col justify-between text-[10px] font-mono text-slate-400 pb-5 select-none">
            <span>{maxGb.toFixed(1)} GB</span>
            <span>{(maxGb / 2).toFixed(1)} GB</span>
            <span>0</span>
          </div>
          <div
            className="flex-1 grid gap-1.5 items-end h-44 border-b border-l border-slate-100 pl-2 pb-1"
            style={{ gridTemplateColumns: `repeat(${dailyUsagePoints.length}, minmax(0, 1fr))` }}
          >
            {dailyUsagePoints.map((pt, idx) => {
              const pct = pt.gb <= 0 ? 0 : Math.max(8, Math.round((pt.gb / maxGb) * 100));
              const showLabel = range === 'week' || idx % 5 === 0 || idx === dailyUsagePoints.length - 1;
              return (
                <div key={`${pt.label}-${idx}`} className="flex flex-col items-center justify-end h-full gap-1">
                  <div className="w-full max-w-[34px] flex-1 flex items-end justify-center">
                    <div
                      className="w-full rounded-t bg-teal-600/90 hover:bg-teal-700 transition-colors"
                      style={{ height: `${pct}%` }}
                      title={`${pt.label}: ${pt.gb} GB`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500 truncate max-w-full h-4">
                    {showLabel ? pt.shortLabel : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top Data Users (Current Cycle) */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">Top Data Users (Current Cycle)</h2>
          <p className="text-xs text-slate-500">Ranked by data consumed on each customer&apos;s current active voucher / plan cycle.</p>
        </div>
        <TableSearchBar
          value={topSearch}
          onChange={setTopSearch}
          placeholder="Search subscriber name or phone..."
          rightSlot={<span>{topDataUsers.length} customer(s)</span>}
        />
        {topDataUsers.length === 0 ? (
          <EmptyTableState icon={Users} title="No customers" description="No subscriber usage cycles match your search." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium w-10">#</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Data Used</th>
                    <th className="px-6 py-3 font-medium text-right">Total Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topDataUsers.slice(0, topPerPage).map((c, idx) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3 font-mono text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{c.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">{c.phone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold ${
                            c.status === 'Active' ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatDataSize(c.totalDataMb)}
                      </td>
                      <td className="px-6 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatUgx(c.totalSpentUgx, tenant.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={topDataUsers.length} perPage={topPerPage} onPerPageChange={setTopPerPage} />
          </>
        )}
      </div>

      {/* Customer Retention Trend (Last 6 Months) Dual Metric Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Customer Retention Trend (Last 6 Months)</h2>
            <p className="text-xs text-slate-500">Number of Customers (bars) vs. Retention Rate % (line)</p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-200 border border-slate-300" />
              <span>Customers</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-sky-600" />
              <span>Retention Rate (%)</span>
            </span>
          </div>
        </div>

        <div className="relative h-52 w-full">
          <svg viewBox="0 0 600 180" className="h-full w-full overflow-visible" preserveAspectRatio="none">
            {[0, 45, 90, 135].map((y) => (
              <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="#f1f5f9" strokeWidth="1" />
            ))}
            {retentionTrend.map((m, idx) => {
              const step = 600 / retentionTrend.length;
              const barW = 28;
              const x = idx * step + (step - barW) / 2;
              const barH = m.customers <= 0 ? 0 : Math.max(8, (m.customers / maxTrendCustomers) * 130);
              return (
                <rect
                  key={m.month}
                  x={x}
                  y={145 - barH}
                  width={barW}
                  height={barH}
                  rx="4"
                  fill="#e2e8f0"
                />
              );
            })}
            <polyline
              fill="none"
              stroke="#0284c7"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={retentionTrend
                .map((m, idx) => {
                  const step = 600 / retentionTrend.length;
                  const cx = idx * step + step / 2;
                  const cy = 145 - (m.rate / 100) * 130;
                  return `${cx},${cy}`;
                })
                .join(' ')}
            />
            {retentionTrend.map((m, idx) => {
              const step = 600 / retentionTrend.length;
              const cx = idx * step + step / 2;
              const cy = 145 - (m.rate / 100) * 130;
              return (
                <g key={`${m.month}-pt`}>
                  <circle cx={cx} cy={cy} r="4" fill="#ffffff" stroke="#0284c7" strokeWidth="2.5" />
                  <text
                    x={cx}
                    y={Math.max(12, cy - 10)}
                    textAnchor="middle"
                    className="fill-slate-700 font-mono text-[10px] font-semibold"
                  >
                    {m.rate}%
                  </text>
                  <text x={cx} y="168" textAnchor="middle" className="fill-slate-500 text-[11px]">
                    {m.month} ({m.customers})
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
