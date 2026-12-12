import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Plus, Printer, RefreshCw, UserCheck } from 'lucide-react';
import type {
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  Tenant,
  Voucher,
  VoucherAgent,
  VoucherBatch,
  VoucherStatus,
} from '../types/mukleinifi';
import { downloadCsv, formatRelativeTime, formatUgx, formatValidity } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, SegmentedTabs, TableSearchBar } from './shared/TableShell';

interface VouchersViewProps {
  tenant: Tenant;
  vouchers: Voucher[];
  batches: VoucherBatch[];
  packages: InternetPackage[];
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  agents: VoucherAgent[];
  onGenerateBatch: (input: {
    tenantId: string;
    batchName: string;
    packageId: string;
    siteId: string;
    routerId: string;
    count: number;
    prefix: string;
    syncImmediately: boolean;
    agentId?: string | null;
    saleChannel?: Voucher['saleChannel'];
  }) => { batch: VoucherBatch; vouchers: Voucher[] };
  onAssignVouchersToAgent: (voucherIds: string[], agentId: string) => void;
  onUpdateVoucherStatus: (voucherId: string, nextStatus: VoucherStatus) => void;
  onSyncRouterVouchers: (routerId: string) => Promise<{ ok: boolean; syncedCount: number }>;
  onOpenHotspotSettings: () => void;
}

type VoucherTab = 'Available' | 'Online Sales' | 'Walk-in Sales' | 'Free Trial' | 'Expired' | 'Archived';

export const VouchersView: React.FC<VouchersViewProps> = ({
  tenant,
  vouchers,
  batches,
  packages,
  sites,
  routers,
  agents,
  onGenerateBatch,
  onAssignVouchersToAgent,
  onUpdateVoucherStatus,
  onSyncRouterVouchers,
  onOpenHotspotSettings,
}) => {
  const [tab, setTab] = useState<VoucherTab>('Available');
  const [showGenerator, setShowGenerator] = useState(false);
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [batchName, setBatchName] = useState('');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [count, setCount] = useState('25');
  const [prefix, setPrefix] = useState('MKD');
  const [syncImmediately, setSyncImmediately] = useState(true);
  const [assignAgentId, setAssignAgentId] = useState(agents[0]?.id || '');

  const getVoucherBucket = (v: Voucher): VoucherTab => {
    if (v.status === 'Expired') return 'Expired';
    if (v.status === 'Archived' || v.status === 'Revoked') return 'Archived';
    if (v.saleChannel === 'Free Trial') return 'Free Trial';
    if (v.saleChannel === 'Online Sales') return 'Online Sales';
    if (v.saleChannel === 'Walk-in Sales') return 'Walk-in Sales';
    return 'Available';
  };

  const tabCounts = useMemo(() => {
    const out: Record<VoucherTab, number> = {
      Available: 0,
      'Online Sales': 0,
      'Walk-in Sales': 0,
      'Free Trial': 0,
      Expired: 0,
      Archived: 0,
    };
    vouchers.forEach((v) => {
      out[getVoucherBucket(v)] += 1;
    });
    return out;
  }, [vouchers]);

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (getVoucherBucket(v) !== tab) return false;
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        (v.customerPhone && v.customerPhone.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, tab, vouchers]);

  const printableVouchers = useMemo(
    () => filteredVouchers.filter((v) => v.status === 'Unused' || v.status === 'Active').slice(0, 60),
    [filteredVouchers],
  );

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedPkg = packageId || packages[0]?.id;
    const selectedSite = siteId || sites[0]?.id;
    const selectedRouter = routerId || routers[0]?.id;
    if (!selectedPkg || !selectedRouter) return;

    const qty = Math.min(500, Math.max(1, Number(count) || 1));
    const result = onGenerateBatch({
      tenantId: tenant.id,
      batchName,
      packageId: selectedPkg,
      siteId: selectedSite || '',
      routerId: selectedRouter,
      count: qty,
      prefix,
      syncImmediately,
    });
    setShowGenerator(false);
    setBatchName('');
    setTab('Available');
    setBanner(
      `Generated ${result.vouchers.length} vouchers in "${result.batch.name}"${syncImmediately ? ' and synced to MikroTik.' : '.'}`,
    );
  };

  const handleCreateSingleVoucher = () => {
    const selectedPkg = packageId || packages[0]?.id;
    const selectedSite = siteId || sites[0]?.id;
    const selectedRouter = routerId || routers[0]?.id;
    if (!selectedPkg || !selectedRouter) return;
    const res = onGenerateBatch({
      tenantId: tenant.id,
      batchName: 'Single Desk Voucher',
      packageId: selectedPkg,
      siteId: selectedSite || '',
      routerId: selectedRouter,
      count: 1,
      prefix: 'MK',
      syncImmediately: true,
    });
    setTab('Available');
    setBanner(`Created single voucher ${res.vouchers[0]?.code} (PIN ${res.vouchers[0]?.password}).`);
  };

  const handleBulkAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAgent = assignAgentId || agents[0]?.id;
    if (!targetAgent) return;
    const idsToAssign =
      selectedIds.size > 0
        ? Array.from(selectedIds)
        : filteredVouchers.filter((v) => v.status === 'Unused').slice(0, 10).map((v) => v.id);
    if (idsToAssign.length === 0) return;
    onAssignVouchersToAgent(idsToAssign, targetAgent);
    setSelectedIds(new Set());
    setShowBulkAssign(false);
    const agentName = agents.find((a) => a.id === targetAgent)?.name || 'agent';
    setBanner(`Assigned ${idsToAssign.length} vouchers to ${agentName}.`);
  };

  const handleCopy = (v: Voucher) => {
    navigator.clipboard?.writeText(`Code: ${v.code} | PIN: ${v.password}`);
    setCopiedId(v.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `mukleinifi-${tenant.slug}-vouchers-${tab.toLowerCase().replace(/\s+/g, '-')}.csv`,
      ['Voucher Code', 'PIN', 'Package', 'Price', 'Channel', 'Status', 'Synced', 'Created At'],
      filteredVouchers.map((v) => {
        const pkg = packages.find((p) => p.id === v.packageId);
        return [
          v.code,
          v.password,
          pkg?.name || v.packageId,
          pkg?.priceUgx ?? 0,
          v.saleChannel || 'Available',
          v.status,
          v.syncedToMikrotik ? 'Yes' : 'No',
          v.createdAt,
        ];
      }),
    );
  };

  const handleSyncAllPending = async () => {
    const pendingRouterIds = Array.from(
      new Set(vouchers.filter((v) => !v.syncedToMikrotik && v.status !== 'Revoked').map((v) => v.routerId)),
    );
    if (pendingRouterIds.length === 0) {
      setBanner('All active vouchers are already synchronized with MikroTik.');
      return;
    }
    let total = 0;
    for (const rId of pendingRouterIds) {
      const res = await onSyncRouterVouchers(rId);
      total += res.syncedCount || 0;
    }
    setBanner(`Synchronized ${total} pending vouchers across ${pendingRouterIds.length} router(s).`);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Vouchers</h1>
          <p className="mt-1 text-sm text-slate-500">
            Format &amp; print layout governed by{' '}
            <button
              type="button"
              onClick={onOpenHotspotSettings}
              className="font-medium text-teal-700 underline hover:no-underline"
            >
              Settings → Hotspot
            </button>{' '}
            · {batches.length} batches tracked
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGenerator((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Generate Vouchers</span>
          </button>
          <button
            type="button"
            onClick={handleCreateSingleVoucher}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Voucher</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBulkAssign((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Bulk Assign</span>
          </button>
          <button
            type="button"
            onClick={handleSyncAllPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {banner && (
        <div className="no-print flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {showBulkAssign && (
        <form onSubmit={handleBulkAssignSubmit} className="no-print rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1 flex-1 min-w-[220px]">
            <label className="block text-xs font-medium text-slate-700">
              Assign {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'up to 10 available'} vouchers to Voucher Agent
            </label>
            <select
              value={assignAgentId || agents[0]?.id || ''}
              onChange={(e) => setAssignAgentId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white focus:border-teal-600 focus:outline-none"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.location} · {a.commissionPct}% commission)
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulkAssign(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={agents.length === 0}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Confirm Agent Assignment
            </button>
          </div>
        </form>
      )}

      {showGenerator && (
        <form onSubmit={handleGenerate} className="no-print rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Bulk Voucher Generator</h2>
              <p className="text-xs text-slate-500">
                Validity countdown begins automatically on the customer&apos;s first successful login
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 20, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCount(String(preset))}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                    count === String(preset)
                      ? 'border-teal-600 bg-teal-50 text-teal-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset === 1 ? 'Single (1)' : `Bulk (${preset})`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch Label</label>
              <input
                type="text"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="e.g. Weekend Kikoni Print Batch"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Target MikroTik Router</label>
              <select
                value={routerId || routers[0]?.id || ''}
                onChange={(e) => setRouterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.host})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hotspot Site</label>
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
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity (1–500)</label>
              <input
                type="number"
                min={1}
                max={500}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Code Prefix</label>
              <input
                type="text"
                maxLength={4}
                value={prefix}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={syncImmediately}
                onChange={(e) => setSyncImmediately(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              <span>Synchronize generated vouchers to MikroTik immediately</span>
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowGenerator(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Generate {Number(count) || 1} Voucher{(Number(count) || 1) === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="no-print">
        <SegmentedTabs
          activeTab={tab}
          onChange={(id) => {
            setTab(id as VoucherTab);
            setSelectedIds(new Set());
          }}
          tabs={[
            { id: 'Available', label: 'Available', count: tabCounts.Available },
            { id: 'Online Sales', label: 'Online Sales', count: tabCounts['Online Sales'] },
            { id: 'Walk-in Sales', label: 'Walk-in Sales', count: tabCounts['Walk-in Sales'] },
            { id: 'Free Trial', label: 'Free Trial', count: tabCounts['Free Trial'] },
            { id: 'Expired', label: 'Expired', count: tabCounts.Expired },
            { id: 'Archived', label: 'Archived', count: tabCounts.Archived },
          ]}
        />
      </div>

      <div className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search voucher code or phone..."
          rightSlot={<span>{filteredVouchers.length} voucher(s) in {tab}</span>}
        />

        {filteredVouchers.length === 0 ? (
          <EmptyTableState title={`No ${tab.toLowerCase()} vouchers`} description="Generate a voucher batch or switch tabs." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pl-5 pr-2 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={selectedIds.size > 0 && selectedIds.size === filteredVouchers.slice(0, perPage).length}
                        onChange={() => {
                          const visible = filteredVouchers.slice(0, perPage);
                          setSelectedIds(
                            selectedIds.size === visible.length ? new Set() : new Set(visible.map((v) => v.id)),
                          );
                        }}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Voucher Code / PIN</th>
                    <th className="px-4 py-3 font-medium">Package</th>
                    <th className="px-4 py-3 font-medium">Router / Agent</th>
                    <th className="px-4 py-3 font-medium">Sync</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Validity Window</th>
                    <th className="px-6 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVouchers.slice(0, perPage).map((v) => {
                    const pkg = packages.find((p) => p.id === v.packageId);
                    const rtr = routers.find((r) => r.id === v.routerId);
                    const agent = v.agentId ? agents.find((a) => a.id === v.agentId) : null;
                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="pl-5 pr-2 py-3">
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
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">{v.code}</span>
                            <span className="font-mono text-[11px] text-slate-500">PIN {v.password}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(v)}
                              className="text-slate-400 hover:text-slate-700"
                              title="Copy voucher credentials"
                            >
                              {copiedId === v.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{pkg?.name || 'Package'}</div>
                          <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {pkg ? formatUgx(pkg.priceUgx, tenant.currency) : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-700">{rtr?.name || 'Router'}</div>
                          {agent && <div className="text-[11px] text-teal-700">Agent: {agent.name}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <span className={v.syncedToMikrotik ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                            {v.syncedToMikrotik ? 'Synced' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              v.status === 'Active'
                                ? 'text-emerald-700'
                                : v.status === 'Unused'
                                ? 'text-teal-700'
                                : v.status === 'Disabled'
                                ? 'text-amber-700'
                                : 'text-red-600'
                            }`}
                          >
                            {v.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 tabular-nums">
                          {v.expiresAt ? `Expires ${formatRelativeTime(v.expiresAt)}` : 'Starts on first login'}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {v.status === 'Unused' && (
                              <button
                                type="button"
                                onClick={() => onUpdateVoucherStatus(v.id, 'Active')}
                                className="text-xs font-medium text-teal-700 hover:underline"
                              >
                                Activate
                              </button>
                            )}
                            {(v.status === 'Unused' || v.status === 'Active') && (
                              <button
                                type="button"
                                onClick={() => onUpdateVoucherStatus(v.id, 'Disabled')}
                                className="text-xs font-medium text-amber-700 hover:underline"
                              >
                                Disable
                              </button>
                            )}
                            {v.status !== 'Archived' && v.status !== 'Revoked' && (
                              <button
                                type="button"
                                onClick={() => onUpdateVoucherStatus(v.id, 'Archived')}
                                className="text-xs font-medium text-slate-500 hover:underline"
                              >
                                Archive
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filteredVouchers.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>

      {/* Print-Only Voucher Ticket Sheet */}
      <div className="hidden print-only">
        <div className="mb-4 border-b border-slate-300 pb-2">
          <h2 className="text-lg font-bold">{tenant.name} — Hotspot Voucher Sheet</h2>
          <p className="text-xs text-slate-600">
            Support: {tenant.phone} · {printableVouchers.length} vouchers
          </p>
        </div>
        <div className="print-voucher-grid">
          {printableVouchers.map((v) => {
            const pkg = packages.find((p) => p.id === v.packageId);
            return (
              <div key={v.id} className="print-voucher-card rounded">
                <div className="text-[11px] font-bold uppercase tracking-wide">{tenant.name}</div>
                <div className="mt-1 text-xs font-semibold">{pkg?.name}</div>
                <div className="mt-2 font-mono text-sm font-bold">Code: {v.code}</div>
                <div className="font-mono text-xs">PIN: {v.password}</div>
                <div className="mt-1.5 text-[10px] text-slate-600">
                  {pkg ? `${formatUgx(pkg.priceUgx, tenant.currency)} · ${formatValidity(pkg.validityHours)} · ${pkg.downloadMbps} Mbps` : ''}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
