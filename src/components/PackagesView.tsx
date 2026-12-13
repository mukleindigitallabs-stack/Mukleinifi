import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, Copy, Info, MoreHorizontal, Plus, ShoppingCart, Sparkles, Trash2, X } from 'lucide-react';
import type { InternetPackage, PackageVisibility, Tenant, Voucher } from '../types/mukleinifi';
import { formatDataSize, formatUgx, formatValidity } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, SegmentedTabs, TableSearchBar } from './shared/TableShell';

interface PackagesViewProps {
  tenant: Tenant;
  packages: InternetPackage[];
  vouchers: Voucher[];
  portalDomainSlug?: string;
  onCreatePackage: (pkg: Omit<InternetPackage, 'id'>) => void;
  onUpdatePackage: (pkgId: string, patch: Partial<InternetPackage>) => void;
  onDeletePackage: (pkgId: string) => void;
  onSellPackage: (pkgId: string) => void;
}

type Draft = {
  name: string;
  price: string;
  duration: string;
  durationUnit: 'Hours' | 'Days';
  upload: string;
  download: string;
  data: string;
  dataUnit: 'MB' | 'GB';
  unlimited: boolean;
  billingStartsOn: 'Upon Payment' | 'Upon First Use';
  commission: string;
  commissionType: 'Fixed Amount' | 'Percentage';
  deviceLimit: string;
  visibility: PackageVisibility;
};

const EMPTY_DRAFT: Draft = {
  name: '', price: '1000', duration: '24', durationUnit: 'Hours', upload: '5', download: '5',
  data: '0', dataUnit: 'MB', unlimited: true, billingStartsOn: 'Upon Payment',
  commission: '0', commissionType: 'Fixed Amount', deviceLimit: '1', visibility: 'Active',
};

const COLUMN_LABELS = ['Package Name', 'Price', 'Duration', 'Agent Commission', 'Speed Limit', 'Data Limit', 'Status'];
const QUICK_TEMPLATES = [
  { name: '24 Hours Unlimited', priceUgx: 1000, downloadMbps: 6, uploadMbps: 5, validityHours: 24, dataLimitMb: null, deviceLimit: 1, isFreeTrial: false },
  { name: '3 Days Weekend Pass', priceUgx: 2500, downloadMbps: 8, uploadMbps: 5, validityHours: 72, dataLimitMb: null, deviceLimit: 1, isFreeTrial: false },
  { name: 'Weekly Unlimited', priceUgx: 5000, downloadMbps: 10, uploadMbps: 5, validityHours: 168, dataLimitMb: null, deviceLimit: 2, isFreeTrial: false },
  { name: 'Monthly Home Unlimited', priceUgx: 25000, downloadMbps: 15, uploadMbps: 8, validityHours: 720, dataLimitMb: null, deviceLimit: 3, isFreeTrial: false },
  { name: 'Free Trial (15 Mins)', priceUgx: 0, downloadMbps: 4, uploadMbps: 2, validityHours: 1, dataLimitMb: 100, deviceLimit: 1, isFreeTrial: true },
];

const visibilityOf = (pkg: InternetPackage): PackageVisibility => pkg.isFreeTrial ? 'Free Trial' : pkg.visibility || (pkg.active ? 'Active' : 'Disabled');

export const PackagesView: React.FC<PackagesViewProps> = ({ tenant, packages, vouchers, portalDomainSlug, onCreatePackage, onUpdatePackage, onDeletePackage, onSellPackage }) => {
  const [tab, setTab] = useState<'All' | PackageVisibility>('All');
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<InternetPackage | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<Set<string>>(new Set(COLUMN_LABELS));
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const counts = useMemo(() => {
    const out: Record<'All' | PackageVisibility, number> = { All: packages.length, Active: 0, Hidden: 0, Disabled: 0, 'Free Trial': 0 };
    packages.forEach((pkg) => { out[visibilityOf(pkg)] += 1; });
    return out;
  }, [packages]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (tab !== 'All' && visibilityOf(pkg) !== tab) return false;
      return !query || pkg.name.toLowerCase().includes(query) || pkg.routerProfile.toLowerCase().includes(query);
    });
  }, [packages, search, tab]);

  const openCreate = () => {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setShowForm(true);
    setNotice('');
  };

  const openEdit = (pkg: InternetPackage) => {
    setEditing(pkg);
    setDraft({
      name: pkg.name,
      price: String(pkg.priceUgx),
      duration: String(pkg.validityHours >= 24 && pkg.validityHours % 24 === 0 ? pkg.validityHours / 24 : pkg.validityHours),
      durationUnit: pkg.validityHours >= 24 && pkg.validityHours % 24 === 0 ? 'Days' : 'Hours',
      upload: String(pkg.uploadMbps),
      download: String(pkg.downloadMbps),
      data: pkg.dataLimitMb === null ? '0' : String(pkg.dataLimitMb >= 1024 && pkg.dataLimitMb % 1024 === 0 ? pkg.dataLimitMb / 1024 : pkg.dataLimitMb),
      dataUnit: pkg.dataLimitMb !== null && pkg.dataLimitMb >= 1024 && pkg.dataLimitMb % 1024 === 0 ? 'GB' : 'MB',
      unlimited: pkg.dataLimitMb === null,
      billingStartsOn: pkg.billingStartsOn || 'Upon First Use',
      commission: String(pkg.agentCommission || 0),
      commissionType: pkg.agentCommissionType || 'Fixed Amount',
      deviceLimit: String(pkg.deviceLimit || 1),
      visibility: visibilityOf(pkg),
    });
    setShowForm(true);
    setOpenMenu(null);
    setNotice('');
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const durationHours = Math.max(1, Number(draft.duration) || 1) * (draft.durationUnit === 'Days' ? 24 : 1);
    const speedDown = Math.max(1, Number(draft.download) || 1);
    const speedUp = Math.max(1, Number(draft.upload) || 1);
    const isTrial = draft.visibility === 'Free Trial';
    const price = isTrial ? 0 : Number(draft.price);
    if (!draft.name.trim() || !Number.isFinite(price) || (!isTrial && (price < 500 || price > 400000))) {
      setNotice('Enter a package name and a price between 500 and 400,000.');
      return;
    }
    const dataLimitMb = draft.unlimited ? null : Math.max(1, Number(draft.data) || 1) * (draft.dataUnit === 'GB' ? 1024 : 1);
    const patch: Omit<InternetPackage, 'id'> = {
      tenantId: tenant.id,
      name: draft.name.trim(),
      priceUgx: price,
      downloadMbps: speedDown,
      uploadMbps: speedUp,
      validityHours: durationHours,
      dataLimitMb,
      deviceLimit: Math.max(1, Number(draft.deviceLimit) || 1),
      billingStartsOn: draft.billingStartsOn,
      agentCommission: Math.max(0, Number(draft.commission) || 0),
      agentCommissionType: draft.commissionType,
      routerProfile: `mk-${speedDown}m-${durationHours}h`,
      active: draft.visibility !== 'Disabled',
      visibility: draft.visibility,
      isFreeTrial: isTrial,
    };
    if (editing) onUpdatePackage(editing.id, patch);
    else onCreatePackage(patch);
    setShowForm(false);
    setEditing(null);
  };

  const applyTemplate = (template: (typeof QUICK_TEMPLATES)[number]) => {
    onCreatePackage({
      tenantId: tenant.id,
      ...template,
      billingStartsOn: 'Upon First Use',
      agentCommission: 0,
      agentCommissionType: 'Fixed Amount',
      routerProfile: `mk-${template.downloadMbps}m-${template.validityHours}h`,
      active: true,
      visibility: template.isFreeTrial ? 'Free Trial' : 'Active',
    });
    setShowTemplates(false);
  };

  const copyPaymentLink = async (pkg: InternetPackage) => {
    const link = `https://${portalDomainSlug || tenant.slug}.mukleinifi.ug/?packageId=${encodeURIComponent(pkg.id)}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice(`Payment link copied for ${pkg.name}.`);
    } catch {
      setNotice(link);
    }
    setOpenMenu(null);
  };

  const column = (label: string, content: React.ReactNode, className = '') => visibleColumns.has(label) && <td className={`px-4 py-4 ${className}`}>{content}</td>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Manage Packages</h1>
          <p className="mt-1 text-sm text-slate-500">Create and manage your Hotspot packages and PPPoE subscription plans.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => { setShowTemplates((value) => !value); setShowGuide(false); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><Sparkles className="h-4 w-4 text-teal-600" />Templates</button>
          <button type="button" onClick={() => { setShowGuide((value) => !value); setShowTemplates(false); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><BookOpen className="h-4 w-4" />Guide</button>
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"><Plus className="h-4 w-4" />Create Package</button>
        </div>
      </div>

      {notice && <div role="status" className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss" className="ml-3"><X className="h-4 w-4" /></button></div>}

      {showTemplates && <div className="rounded-xl border border-slate-200 bg-white p-5"><div className="mb-3 text-sm font-semibold text-slate-900">Quick package templates</div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{QUICK_TEMPLATES.map((template) => <button key={template.name} type="button" onClick={() => applyTemplate(template)} className="rounded-lg border border-slate-200 p-3 text-left hover:border-teal-600"><span className="block text-sm font-medium text-slate-900">{template.name}</span><span className="mt-1 block text-xs text-slate-500">{formatUgx(template.priceUgx, tenant.currency)} · {formatValidity(template.validityHours)}</span></button>)}</div></div>}
      {showGuide && <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600"><strong>Active</strong> packages are available for portal purchases and vouchers. <strong>Hidden</strong> packages are for walk-in and agent sales. <strong>Disabled</strong> packages cannot be sold. Validity can begin at payment or on first use.</div>}

      <SegmentedTabs activeTab={tab} onChange={(id) => setTab(id as typeof tab)} tabs={[{ id: 'All', label: 'All', count: counts.All }, { id: 'Active', label: 'Active', count: counts.Active }, { id: 'Hidden', label: 'Hidden', count: counts.Hidden }, { id: 'Disabled', label: 'Disabled', count: counts.Disabled }, { id: 'Free Trial', label: 'Free Trial', count: counts['Free Trial'] }]} />

      <div className="overflow-visible rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:max-w-xs"><TableSearchBar value={search} onChange={setSearch} placeholder="Filter packages..." rightSlot={null} /></div>
          <div className="relative flex justify-end">
            <button type="button" onClick={() => setShowColumns((value) => !value)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Columns <ChevronDown className="h-4 w-4" /></button>
            {showColumns && <div className="absolute right-0 top-11 z-20 w-56 rounded-lg border border-slate-200 bg-white p-2 shadow-xl">{COLUMN_LABELS.map((label) => <label key={label} className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"><input type="checkbox" checked={visibleColumns.has(label)} onChange={() => setVisibleColumns((previous) => { const next = new Set(previous); next.has(label) ? next.delete(label) : next.add(label); return next; })} className="rounded border-slate-300 text-teal-600 focus:ring-teal-600" />{label}</label>)}</div>}
          </div>
        </div>

        {filtered.length === 0 ? <EmptyTableState title="No packages" description="Create a package or adjust the filter." /> : <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead><tr className="border-b border-slate-100 text-slate-500"><th className="w-14 px-5 py-4"><input aria-label="Select all packages" type="checkbox" checked={filtered.length > 0 && filtered.every((pkg) => selectedIds.has(pkg.id))} onChange={() => setSelectedIds((previous) => filtered.every((pkg) => previous.has(pkg.id)) ? new Set([...previous].filter((id) => !filtered.some((pkg) => pkg.id === id))) : new Set([...previous, ...filtered.map((pkg) => pkg.id)]))} className="rounded border-slate-300 text-teal-600 focus:ring-teal-600" /></th>
                {visibleColumns.has('Package Name') && <th className="px-4 py-4 font-medium">Package Name</th>}
                {visibleColumns.has('Price') && <th className="px-4 py-4 font-medium">Price</th>}
                {visibleColumns.has('Duration') && <th className="px-4 py-4 font-medium">Duration</th>}
                {visibleColumns.has('Agent Commission') && <th className="px-4 py-4 font-medium">Agent Commission</th>}
                {visibleColumns.has('Speed Limit') && <th className="px-4 py-4 font-medium">Speed Limit</th>}
                {visibleColumns.has('Data Limit') && <th className="px-4 py-4 font-medium">Data Limit</th>}
                {visibleColumns.has('Status') && <th className="px-4 py-4 font-medium">Status</th>}<th className="w-16 px-5 py-4" />
              </tr></thead>
              <tbody className="divide-y divide-slate-100">{filtered.slice(0, perPage).map((pkg) => {
                const selected = selectedIds.has(pkg.id);
                const active = visibilityOf(pkg) !== 'Disabled';
                const commission = pkg.agentCommission || 0;
                const uses = vouchers.filter((voucher) => voucher.packageId === pkg.id && voucher.status !== 'Unused').length;
                return <tr key={pkg.id} className="text-slate-800 hover:bg-slate-50/70">
                  <td className="px-5 py-4"><input aria-label={`Select ${pkg.name}`} type="checkbox" checked={selected} onChange={() => setSelectedIds((previous) => { const next = new Set(previous); next.has(pkg.id) ? next.delete(pkg.id) : next.add(pkg.id); return next; })} className="rounded border-slate-300 text-teal-600 focus:ring-teal-600" /></td>
                  {column('Package Name', <span className="font-medium">{pkg.name}</span>)}
                  {column('Price', pkg.priceUgx === 0 ? 'Free' : formatUgx(pkg.priceUgx, tenant.currency))}
                  {column('Duration', formatValidity(pkg.validityHours))}
                  {column('Agent Commission', pkg.agentCommissionType === 'Percentage' ? `${commission}%` : `${tenant.currency} ${commission.toLocaleString()}`)}
                  {column('Speed Limit', `${pkg.uploadMbps}M/${pkg.downloadMbps}M`)}
                  {column('Data Limit', formatDataSize(pkg.dataLimitMb))}
                  {column('Status', <button type="button" role="switch" aria-checked={active} aria-label={`${active ? 'Disable' : 'Enable'} ${pkg.name}`} onClick={() => { const status: PackageVisibility = active ? 'Disabled' : 'Active'; onUpdatePackage(pkg.id, { active: !active, visibility: status, isFreeTrial: false }); }} className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${active ? 'bg-teal-700' : 'bg-slate-300'}`}><span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${active ? 'translate-x-6' : 'translate-x-1'}`} /></button>)}
                  <td className="relative px-5 py-4 text-right"><button type="button" aria-label={`Actions for ${pkg.name}`} onClick={() => setOpenMenu(openMenu === pkg.id ? null : pkg.id)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100"><MoreHorizontal className="h-5 w-5" /></button>
                    {openMenu === pkg.id && <div className="absolute right-4 top-12 z-30 w-48 rounded-lg border border-slate-200 bg-white py-1 text-left shadow-xl"><div className="border-b border-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">Actions</div><button type="button" onClick={() => { setOpenMenu(null); onSellPackage(pkg.id); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50"><ShoppingCart className="h-4 w-4" />Sell</button><button type="button" onClick={() => openEdit(pkg)} className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50">Edit Package</button><button type="button" onClick={() => void copyPaymentLink(pkg)} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50"><Copy className="h-4 w-4" />Copy Payment Link</button><button type="button" onClick={() => { onDeletePackage(pkg.id); setSelectedIds((previous) => { const next = new Set(previous); next.delete(pkg.id); return next; }); setOpenMenu(null); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" />Delete Package</button><div className="px-3 pb-2 pt-1 text-[11px] text-slate-400">{uses} used voucher{uses === 1 ? '' : 's'}</div></div>}
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <div className="flex flex-col gap-2 border-t border-slate-100 px-5 py-3 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between"><span>{selectedIds.size} of {filtered.length} row(s) selected.</span><PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} /></div>
        </>}
      </div>

      {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}>
        <form onSubmit={submit} className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="package-form-title">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 id="package-form-title" className="text-lg font-semibold text-slate-900">{editing ? 'Edit Hotspot Package' : 'Create Hotspot Package'}</h2><button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            <label className="block text-sm font-medium text-slate-800">Package Name<input required autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="e.g. 6HRS UNLIMITED" className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none" /></label>
            <label className="block text-sm font-medium text-slate-800">Package Duration<div className="mt-1.5 grid grid-cols-[1fr_130px] gap-2"><input type="number" min="1" required value={draft.duration} onChange={(event) => setDraft({ ...draft, duration: event.target.value })} className="rounded-md border border-slate-300 px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none" /><select value={draft.durationUnit} onChange={(event) => setDraft({ ...draft, durationUnit: event.target.value as Draft['durationUnit'] })} className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"><option>Hours</option><option>Days</option></select></div></label>
            <fieldset><legend className="flex items-center gap-1.5 text-sm font-medium text-slate-800">Speed Limits (Mbps)<Info className="h-3.5 w-3.5 text-slate-400" /></legend><div className="mt-1.5 grid grid-cols-2 gap-3"><label className="text-xs text-slate-500">Upload Speed<div className="relative mt-1"><input type="number" min="1" required value={draft.upload} onChange={(event) => setDraft({ ...draft, upload: event.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2.5 pr-10 text-sm text-slate-900" /><span className="absolute right-3 top-2.5 text-slate-400">M</span></div></label><label className="text-xs text-slate-500">Download Speed<div className="relative mt-1"><input type="number" min="1" required value={draft.download} onChange={(event) => setDraft({ ...draft, download: event.target.value })} className="w-full rounded-md border border-slate-300 px-3 py-2.5 pr-10 text-sm text-slate-900" /><span className="absolute right-3 top-2.5 text-slate-400">M</span></div></label></div></fieldset>
            <fieldset><legend className="flex items-center gap-1.5 text-sm font-medium text-slate-800">Data Limit<Info className="h-3.5 w-3.5 text-slate-400" /></legend><div className="mt-1.5 grid grid-cols-[1fr_130px] gap-2"><input type="number" min="1" disabled={draft.unlimited} value={draft.unlimited ? '0' : draft.data} onChange={(event) => setDraft({ ...draft, data: event.target.value })} className="rounded-md border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-50" /><select disabled={draft.unlimited} value={draft.dataUnit} onChange={(event) => setDraft({ ...draft, dataUnit: event.target.value as Draft['dataUnit'] })} className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-50"><option>MB</option><option>GB</option></select></div><label className="mt-2 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={draft.unlimited} onChange={(event) => setDraft({ ...draft, unlimited: event.target.checked })} className="rounded border-slate-300 text-teal-600 focus:ring-teal-600" />Unlimited data</label></fieldset>
            <label className="block text-sm font-medium text-slate-800">Price ({tenant.currency})<input type="number" min="500" max="400000" required disabled={draft.visibility === 'Free Trial'} value={draft.visibility === 'Free Trial' ? '0' : draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-50" /><span className="mt-1 block text-[11px] text-slate-500">Minimum price: 500 · Maximum price: 400,000</span></label>
            <label className="block text-sm font-medium text-slate-800">Billing Starts On<Info className="ml-1 inline h-3.5 w-3.5 text-slate-400" /><select value={draft.billingStartsOn} onChange={(event) => setDraft({ ...draft, billingStartsOn: event.target.value as Draft['billingStartsOn'] })} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"><option>Upon Payment</option><option>Upon First Use</option></select></label>
            <details open className="border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-medium text-slate-800">Advanced Options</summary><div className="mt-3 space-y-4"><label className="block text-sm font-medium text-slate-800">Agent Commission<div className="mt-1.5 grid grid-cols-[1fr_170px] gap-2"><input type="number" min="0" value={draft.commission} onChange={(event) => setDraft({ ...draft, commission: event.target.value })} className="rounded-md border border-slate-300 px-3 py-2.5 text-sm" /><select value={draft.commissionType} onChange={(event) => setDraft({ ...draft, commissionType: event.target.value as Draft['commissionType'] })} className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"><option>Fixed Amount</option><option>Percentage</option></select></div></label><label className="block text-sm font-medium text-slate-800">Shared Users<Info className="ml-1 inline h-3.5 w-3.5 text-slate-400" /><input type="number" min="1" max="50" value={draft.deviceLimit} onChange={(event) => setDraft({ ...draft, deviceLimit: event.target.value })} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm" /></label><label className="block text-sm font-medium text-slate-800">Status<select value={draft.visibility} onChange={(event) => setDraft({ ...draft, visibility: event.target.value as PackageVisibility })} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm"><option>Active</option><option>Hidden</option><option>Disabled</option><option>Free Trial</option></select></label></div></details>
            {notice && <p className="text-sm text-red-600" role="alert">{notice}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button><button type="submit" className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800">{editing ? 'Update package' : 'Create package'}</button></div>
        </form>
      </div>}
    </div>
  );
};
