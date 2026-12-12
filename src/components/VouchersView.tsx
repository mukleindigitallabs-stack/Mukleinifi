import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Plus, Printer, RefreshCw, Search } from 'lucide-react';
import type {
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  Tenant,
  Voucher,
  VoucherBatch,
  VoucherStatus,
} from '../types/mukleinifi';
import { downloadCsv, formatRelativeTime, formatUgx, formatValidity } from '../utils/formatters';

interface VouchersViewProps {
  tenant: Tenant;
  vouchers: Voucher[];
  batches: VoucherBatch[];
  packages: InternetPackage[];
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  onGenerateBatch: (input: {
    tenantId: string;
    batchName: string;
    packageId: string;
    siteId: string;
    routerId: string;
    count: number;
    prefix: string;
    syncImmediately: boolean;
  }) => { batch: VoucherBatch; vouchers: Voucher[] };
  onUpdateVoucherStatus: (voucherId: string, nextStatus: VoucherStatus) => void;
  onSyncRouterVouchers: (routerId: string) => Promise<{ ok: boolean; syncedCount: number }>;
}

export const VouchersView: React.FC<VouchersViewProps> = ({
  tenant,
  vouchers,
  batches,
  packages,
  sites,
  routers,
  onGenerateBatch,
  onUpdateVoucherStatus,
  onSyncRouterVouchers,
}) => {
  const [showGenerator, setShowGenerator] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'All' | VoucherStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [batchName, setBatchName] = useState('');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [count, setCount] = useState('25');
  const [prefix, setPrefix] = useState('MKD');
  const [syncImmediately, setSyncImmediately] = useState(true);

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (statusFilter !== 'All' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.code.toLowerCase().includes(q) ||
        (v.customerPhone && v.customerPhone.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, statusFilter, vouchers]);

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
    setBanner(
      `Generated ${result.vouchers.length} unique vouchers in batch "${result.batch.name}"${
        syncImmediately ? ' and synchronized to MikroTik.' : '.'
      }`,
    );
  };

  const handleCopy = (v: Voucher) => {
    navigator.clipboard?.writeText(`Code: ${v.code} | PIN: ${v.password}`);
    setCopiedId(v.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `mukleinifi-${tenant.slug}-vouchers.csv`,
      ['Voucher Code', 'PIN', 'Package', 'Price', 'Status', 'Synced', 'Created At', 'Expires At'],
      filteredVouchers.map((v) => {
        const pkg = packages.find((p) => p.id === v.packageId);
        return [
          v.code,
          v.password,
          pkg?.name || v.packageId,
          pkg?.priceUgx ?? 0,
          v.status,
          v.syncedToMikrotik ? 'Yes' : 'No',
          v.createdAt,
          v.expiresAt || 'First Login',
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
      {/* Screen Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Voucher Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Generate individual or bulk vouchers (up to 500/batch), sync to MikroTik, print tickets, or export CSV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncAllPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync Pending</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Sheet</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGenerator((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showGenerator ? 'Close Generator' : 'Generate Vouchers'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div className="no-print flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline hover:no-underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Bulk Generator Form */}
      {showGenerator && (
        <form onSubmit={handleGenerate} className="no-print rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Bulk &amp; Individual Voucher Generator</h2>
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

      {/* Search & Status Filters */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {(['All', 'Unused', 'Active', 'Disabled', 'Expired', 'Revoked'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search voucher code or phone..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Voucher Table */}
      <div className="no-print rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-3 text-xs text-slate-500 flex items-center justify-between">
          <span>
            Showing <strong className="font-mono text-slate-800">{Math.min(100, filteredVouchers.length)}</strong> of{' '}
            <strong className="font-mono text-slate-800">{filteredVouchers.length}</strong> vouchers ·{' '}
            {batches.length} batches
          </span>
          <span>First-login validity policy enabled</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-500">
                <th className="px-6 py-3 font-medium">Voucher Code / PIN</th>
                <th className="px-4 py-3 font-medium">Package</th>
                <th className="px-4 py-3 font-medium">Router</th>
                <th className="px-4 py-3 font-medium">Sync</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Validity Window</th>
                <th className="px-6 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVouchers.slice(0, 100).map((v) => {
                const pkg = packages.find((p) => p.id === v.packageId);
                const rtr = routers.find((r) => r.id === v.routerId);
                return (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3">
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
                    <td className="px-4 py-3 text-slate-600">{rtr?.name || 'Router'}</td>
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
                      {v.expiresAt
                        ? `Expires ${formatRelativeTime(v.expiresAt)}`
                        : 'Starts on first login'}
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
                        {v.status === 'Disabled' && (
                          <button
                            type="button"
                            onClick={() => onUpdateVoucherStatus(v.id, 'Unused')}
                            className="text-xs font-medium text-emerald-700 hover:underline"
                          >
                            Enable
                          </button>
                        )}
                        {v.status !== 'Revoked' && (
                          <button
                            type="button"
                            onClick={() => onUpdateVoucherStatus(v.id, 'Revoked')}
                            className="text-xs font-medium text-red-600 hover:underline"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredVouchers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No vouchers match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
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
