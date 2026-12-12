import React, { useMemo, useState } from 'react';
import { BookOpen, Plus, Sparkles, Trash2 } from 'lucide-react';
import type {
  InternetPackage,
  PackageVisibility,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { formatDataSize, formatUgx, formatValidity } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, SegmentedTabs, TableSearchBar } from './shared/TableShell';

interface PackagesViewProps {
  tenant: Tenant;
  packages: InternetPackage[];
  vouchers: Voucher[];
  onCreatePackage: (pkg: Omit<InternetPackage, 'id'>) => void;
  onUpdatePackage: (pkgId: string, patch: Partial<InternetPackage>) => void;
  onDeletePackage: (pkgId: string) => void;
}

const QUICK_TEMPLATES = [
  { name: '24 Hours Unlimited', priceUgx: 1000, downloadMbps: 6, uploadMbps: 5, validityHours: 24, dataLimitMb: null, deviceLimit: 1, isFreeTrial: false },
  { name: '3 Days Weekend Pass', priceUgx: 2500, downloadMbps: 8, uploadMbps: 5, validityHours: 72, dataLimitMb: null, deviceLimit: 1, isFreeTrial: false },
  { name: 'Weekly Unlimited', priceUgx: 5000, downloadMbps: 10, uploadMbps: 5, validityHours: 168, dataLimitMb: null, deviceLimit: 2, isFreeTrial: false },
  { name: 'Monthly Home Unlimited', priceUgx: 25000, downloadMbps: 15, uploadMbps: 8, validityHours: 720, dataLimitMb: null, deviceLimit: 3, isFreeTrial: false },
  { name: 'Free Trial (15 Mins)', priceUgx: 0, downloadMbps: 4, uploadMbps: 2, validityHours: 1, dataLimitMb: 100, deviceLimit: 1, isFreeTrial: true },
];

export const PackagesView: React.FC<PackagesViewProps> = ({
  tenant,
  packages,
  vouchers,
  onCreatePackage,
  onUpdatePackage,
  onDeletePackage,
}) => {
  const [tab, setTab] = useState<'All' | PackageVisibility>('All');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [showForm, setShowForm] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const [name, setName] = useState('');
  const [priceUgx, setPriceUgx] = useState('1500');
  const [downloadMbps, setDownloadMbps] = useState('10');
  const [uploadMbps, setUploadMbps] = useState('5');
  const [validityHours, setValidityHours] = useState('24');
  const [unlimitedData, setUnlimitedData] = useState(true);
  const [dataLimitMb, setDataLimitMb] = useState('2048');
  const [deviceLimit, setDeviceLimit] = useState('1');
  const [visibility, setVisibility] = useState<PackageVisibility>('Active');

  const counts = useMemo(() => {
    const out = { All: packages.length, Active: 0, Hidden: 0, Disabled: 0, 'Free Trial': 0 };
    packages.forEach((p) => {
      const vis: PackageVisibility = p.isFreeTrial
        ? 'Free Trial'
        : p.visibility || (p.active ? 'Active' : 'Disabled');
      out[vis] += 1;
    });
    return out;
  }, [packages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((p) => {
      const vis: PackageVisibility = p.isFreeTrial
        ? 'Free Trial'
        : p.visibility || (p.active ? 'Active' : 'Disabled');
      if (tab !== 'All' && vis !== tab) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.routerProfile.toLowerCase().includes(q);
    });
  }, [packages, search, tab]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const dl = Math.max(1, Number(downloadMbps) || 5);
    const ul = Math.max(1, Number(uploadMbps) || 2);
    const hrs = Math.max(1, Number(validityHours) || 24);
    const isTrial = visibility === 'Free Trial';
    onCreatePackage({
      tenantId: tenant.id,
      name: name.trim(),
      priceUgx: isTrial ? 0 : Math.max(100, Number(priceUgx) || 1000),
      downloadMbps: dl,
      uploadMbps: ul,
      validityHours: hrs,
      dataLimitMb: unlimitedData ? null : Math.max(50, Number(dataLimitMb) || 1024),
      deviceLimit: Math.max(1, Number(deviceLimit) || 1),
      routerProfile: `mk-${dl}m-${hrs}h`,
      active: visibility === 'Active' || visibility === 'Hidden' || isTrial,
      visibility,
      isFreeTrial: isTrial,
    });
    setName('');
    setShowForm(false);
  };

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    onCreatePackage({
      tenantId: tenant.id,
      name: tpl.name,
      priceUgx: tpl.priceUgx,
      downloadMbps: tpl.downloadMbps,
      uploadMbps: tpl.uploadMbps,
      validityHours: tpl.validityHours,
      dataLimitMb: tpl.dataLimitMb,
      deviceLimit: tpl.deviceLimit,
      routerProfile: `mk-${tpl.downloadMbps}m-${tpl.validityHours}h`,
      active: true,
      visibility: tpl.isFreeTrial ? 'Free Trial' : 'Active',
      isFreeTrial: tpl.isFreeTrial,
    });
    setShowTemplates(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Packages</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure MikroTik hotspot profiles, download/upload rates, validity periods, and captive portal visibility
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowTemplates((p) => !p);
              setShowGuide(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            <span>Quick Templates</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowGuide((p) => !p);
              setShowTemplates(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Package Guide</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showForm ? 'Close Form' : 'Create Package'}</span>
          </button>
        </div>
      </div>

      {showTemplates && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">1-Click Ugandan Hotspot Templates</h2>
              <p className="text-xs text-slate-500">Add standard MikroTik-ready rate-limited plans immediately</p>
            </div>
            <button type="button" onClick={() => setShowTemplates(false)} className="text-xs text-slate-500 hover:text-slate-900">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="rounded-lg border border-slate-200 p-3 text-left hover:border-teal-600 hover:bg-teal-50/40 transition-colors"
              >
                <div className="text-xs font-semibold text-slate-900">{tpl.name}</div>
                <div className="mt-1 font-mono text-xs font-bold text-teal-700 tabular-nums">
                  {tpl.priceUgx === 0 ? 'FREE' : formatUgx(tpl.priceUgx, tenant.currency)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {tpl.downloadMbps}M/{tpl.uploadMbps}M · {formatValidity(tpl.validityHours)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {showGuide && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs text-slate-600">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">MikroTik &amp; RADIUS Package Guide</h2>
            <button type="button" onClick={() => setShowGuide(false)} className="text-slate-500 hover:text-slate-900">
              Close
            </button>
          </div>
          <p>
            <strong>Active:</strong> Visible on the Captive Portal for Mobile Money purchases and available for voucher batches.{' '}
            <strong>Hidden:</strong> Excluded from Captive Portal purchase list (for walk-in printed vouchers or agents only).{' '}
            <strong>Disabled:</strong> Suspended from new sales. <strong>Free Trial:</strong> Used automatically by the Captive Portal trial button.
          </p>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">New Internet Package</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Package Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend Unlimited (48 Hours)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as PackageVisibility)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Active">Active (Portal &amp; Vouchers)</option>
                <option value="Hidden">Hidden (Vouchers / Agents Only)</option>
                <option value="Disabled">Disabled</option>
                <option value="Free Trial">Free Trial</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Price ({tenant.currency})</label>
              <input
                type="number"
                required
                min={0}
                disabled={visibility === 'Free Trial'}
                value={visibility === 'Free Trial' ? '0' : priceUgx}
                onChange={(e) => setPriceUgx(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Validity (Hours)</label>
              <input
                type="number"
                required
                min={1}
                value={validityHours}
                onChange={(e) => setValidityHours(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Download Speed (Mbps)</label>
              <input
                type="number"
                required
                min={1}
                value={downloadMbps}
                onChange={(e) => setDownloadMbps(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Upload Speed (Mbps)</label>
              <input
                type="number"
                required
                min={1}
                value={uploadMbps}
                onChange={(e) => setUploadMbps(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Device Limit &amp; Data Cap</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={deviceLimit}
                  onChange={(e) => setDeviceLimit(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  title="Max devices"
                />
                <input
                  type="number"
                  disabled={unlimitedData}
                  value={dataLimitMb}
                  onChange={(e) => setDataLimitMb(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unlimitedData}
                  onChange={(e) => setUnlimitedData(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>Unlimited data policy</span>
              </label>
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
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Save Package
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={tab}
        onChange={(id) => setTab(id as typeof tab)}
        tabs={[
          { id: 'All', label: 'All Packages', count: counts.All },
          { id: 'Active', label: 'Active', count: counts.Active },
          { id: 'Hidden', label: 'Hidden', count: counts.Hidden },
          { id: 'Disabled', label: 'Disabled', count: counts.Disabled },
          { id: 'Free Trial', label: 'Free Trial', count: counts['Free Trial'] },
        ]}
      />

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search package name or MikroTik profile..."
          rightSlot={<span>{filtered.length} package(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState title="No packages" description="Create a package or use Quick Templates above." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pl-5 pr-2 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={selectedIds.size > 0 && selectedIds.size === filtered.length}
                        onChange={() =>
                          setSelectedIds(
                            selectedIds.size === filtered.length ? new Set() : new Set(filtered.map((p) => p.id)),
                          )
                        }
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Package Name</th>
                    <th className="px-4 py-3 font-medium text-right">Price</th>
                    <th className="px-4 py-3 font-medium">Validity</th>
                    <th className="px-4 py-3 font-medium text-right">Download</th>
                    <th className="px-4 py-3 font-medium text-right">Upload</th>
                    <th className="px-4 py-3 font-medium">Data Policy</th>
                    <th className="px-4 py-3 font-medium text-right">Customers</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((pkg) => {
                    const vis: PackageVisibility = pkg.isFreeTrial
                      ? 'Free Trial'
                      : pkg.visibility || (pkg.active ? 'Active' : 'Disabled');
                    const customerUses = vouchers.filter((v) => v.packageId === pkg.id && v.status !== 'Unused').length;
                    return (
                      <tr key={pkg.id} className="hover:bg-slate-50/70">
                        <td className="pl-5 pr-2 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(pkg.id)}
                            onChange={() => {
                              const next = new Set(selectedIds);
                              if (next.has(pkg.id)) next.delete(pkg.id);
                              else next.add(pkg.id);
                              setSelectedIds(next);
                            }}
                            className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{pkg.name}</div>
                          <div className="font-mono text-[11px] text-slate-400">{pkg.routerProfile}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {pkg.priceUgx === 0 ? 'Free' : formatUgx(pkg.priceUgx, tenant.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{formatValidity(pkg.validityHours)}</td>
                        <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                          {pkg.downloadMbps} Mbps
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                          {pkg.uploadMbps} Mbps
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{formatDataSize(pkg.dataLimitMb)}</td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                          {customerUses}
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={vis}
                            onChange={(e) => {
                              const nextVis = e.target.value as PackageVisibility;
                              onUpdatePackage(pkg.id, {
                                visibility: nextVis,
                                active: nextVis !== 'Disabled',
                                isFreeTrial: nextVis === 'Free Trial',
                              });
                            }}
                            className={`rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold ${
                              vis === 'Active'
                                ? 'text-emerald-700'
                                : vis === 'Hidden'
                                ? 'text-amber-700'
                                : vis === 'Free Trial'
                                ? 'text-teal-700'
                                : 'text-slate-500'
                            }`}
                          >
                            <option value="Active">Active</option>
                            <option value="Hidden">Hidden</option>
                            <option value="Disabled">Disabled</option>
                            <option value="Free Trial">Free Trial</option>
                          </select>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeletePackage(pkg.id)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete ${pkg.name}`}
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
