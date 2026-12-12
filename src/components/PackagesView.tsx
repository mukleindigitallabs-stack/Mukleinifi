import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { InternetPackage, Tenant } from '../types/mukleinifi';
import { formatDataSize, formatUgx, formatValidity } from '../utils/formatters';

interface PackagesViewProps {
  tenant: Tenant;
  packages: InternetPackage[];
  onCreatePackage: (pkg: Omit<InternetPackage, 'id'>) => void;
  onUpdatePackage: (pkgId: string, patch: Partial<InternetPackage>) => void;
  onDeletePackage: (pkgId: string) => void;
}

export const PackagesView: React.FC<PackagesViewProps> = ({
  tenant,
  packages,
  onCreatePackage,
  onUpdatePackage,
  onDeletePackage,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [priceUgx, setPriceUgx] = useState('1500');
  const [downloadMbps, setDownloadMbps] = useState('10');
  const [uploadMbps, setUploadMbps] = useState('5');
  const [validityHours, setValidityHours] = useState('24');
  const [unlimitedData, setUnlimitedData] = useState(true);
  const [dataLimitMb, setDataLimitMb] = useState('2048');
  const [deviceLimit, setDeviceLimit] = useState('1');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const dl = Math.max(1, Number(downloadMbps) || 5);
    const ul = Math.max(1, Number(uploadMbps) || 2);
    const hrs = Math.max(1, Number(validityHours) || 24);
    onCreatePackage({
      tenantId: tenant.id,
      name: name.trim(),
      priceUgx: Math.max(100, Number(priceUgx) || 1000),
      downloadMbps: dl,
      uploadMbps: ul,
      validityHours: hrs,
      dataLimitMb: unlimitedData ? null : Math.max(50, Number(dataLimitMb) || 1024),
      deviceLimit: Math.max(1, Number(deviceLimit) || 1),
      routerProfile: `mk-${dl}m-${hrs}h`,
      active: true,
    });
    setName('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Internet Packages</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure MikroTik hotspot profiles, upload/download speed limits, validity periods, and data caps
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showForm ? 'Close Form' : 'Create Package'}</span>
        </button>
      </div>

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
              <label className="block text-xs font-medium text-slate-700 mb-1">Price ({tenant.currency})</label>
              <input
                type="number"
                required
                min={100}
                value={priceUgx}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Device Limit</label>
              <input
                type="number"
                required
                min={1}
                max={10}
                value={deviceLimit}
                onChange={(e) => setDeviceLimit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Data Cap (MB)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  disabled={unlimitedData}
                  value={dataLimitMb}
                  onChange={(e) => setDataLimitMb(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm disabled:bg-slate-100 disabled:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={unlimitedData}
                  onChange={(e) => setUnlimitedData(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>Unlimited data</span>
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

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-500">
                <th className="px-6 py-3 font-medium">Package Name</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                <th className="px-4 py-3 font-medium text-right">Speed (DL / UL)</th>
                <th className="px-4 py-3 font-medium">Validity</th>
                <th className="px-4 py-3 font-medium">Data Cap</th>
                <th className="px-4 py-3 font-medium text-right">Devices</th>
                <th className="px-4 py-3 font-medium">Router Profile</th>
                <th className="px-4 py-3 font-medium">State</th>
                <th className="px-6 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {packages.map((pkg) => (
                <tr key={pkg.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-semibold text-slate-900">{pkg.name}</td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatUgx(pkg.priceUgx, tenant.currency)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                    {pkg.downloadMbps} Mbps / {pkg.uploadMbps} Mbps
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">{formatValidity(pkg.validityHours)}</td>
                  <td className="px-4 py-3.5 text-slate-700">{formatDataSize(pkg.dataLimitMb)}</td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {pkg.deviceLimit}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-slate-500">{pkg.routerProfile}</td>
                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => onUpdatePackage(pkg.id, { active: !pkg.active })}
                      className={`text-xs font-semibold ${pkg.active ? 'text-emerald-700' : 'text-slate-400'}`}
                    >
                      {pkg.active ? 'Active' : 'Paused'}
                    </button>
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
              ))}
              {packages.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-slate-500">
                    No internet packages configured. Create a package above to generate vouchers.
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
