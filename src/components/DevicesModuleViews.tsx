import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Plus, Trash2, Wifi, Wrench } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';
import type {
  AccessPointDevice,
  EquipmentAsset,
  HotspotSite,
  LoadBalancingRule,
  MikroTikRouter,
  Tenant,
} from '../types/mukleinifi';
import { formatRelativeTime } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, TableSearchBar } from './shared/TableShell';

// ============================================================================
// 1. ACCESS POINTS VIEW
// ============================================================================
interface AccessPointsViewProps {
  tenantId: string;
  accessPoints: AccessPointDevice[];
  routers: MikroTikRouter[];
  sites: HotspotSite[];
  onAddAccessPoint: (ap: Omit<AccessPointDevice, 'id' | 'lastSeenAt'>) => void;
  onDeleteAccessPoint: (id: string) => void;
}

export const AccessPointsView: React.FC<AccessPointsViewProps> = ({
  tenantId,
  accessPoints,
  routers,
  sites,
  onAddAccessPoint,
  onDeleteAccessPoint,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [vendorModel, setVendorModel] = useState('');
  const [routerId, setRouterId] = useState(routers[0]?.id || '');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accessPoints.filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.macAddress.toLowerCase().includes(q) ||
        a.ipAddress.toLowerCase().includes(q) ||
        a.vendorModel.toLowerCase().includes(q),
    );
  }, [accessPoints, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !macAddress.trim()) return;
    onAddAccessPoint({
      tenantId,
      routerId: routerId || routers[0]?.id || '',
      siteId: siteId || sites[0]?.id || '',
      name: name.trim(),
      macAddress: macAddress.trim().toUpperCase(),
      ipAddress: ipAddress.trim(),
      vendorModel: vendorModel.trim(),
      clientsCount: 0,
      status: 'Online',
    });
    setName('');
    setMacAddress('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Access Points</h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor UniFi, MikroTik cAP, Omada, and Cambium wireless radios connected behind your hotspot routers
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New access point</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Register Wireless Access Point</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">AP Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Block B Roof Sector"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">MAC Address</label>
              <input
                type="text"
                required
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="74:83:C2:AA:11:22"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Management IP</label>
              <input
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="172.16.40.20"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Vendor / Model</label>
              <input
                type="text"
                value={vendorModel}
                onChange={(e) => setVendorModel(e.target.value)}
                placeholder="e.g. Ubiquiti UniFi AC Mesh"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Upstream MikroTik</label>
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
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save Access Point
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search AP name, MAC, IP or model..."
          rightSlot={<span>{filtered.length} access point(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Wifi} title="No access points" description="Register wireless AP radios to track connected clients and uptime." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">MAC</th>
                  <th className="px-4 py-3 font-medium">IP</th>
                  <th className="px-4 py-3 font-medium">Model</th>
                  <th className="px-4 py-3 font-medium">Router / Site</th>
                  <th className="px-4 py-3 font-medium text-right">Clients</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice(0, perPage).map((a) => {
                  const rtr = routers.find((r) => r.id === a.routerId);
                  const site = sites.find((s) => s.id === a.siteId);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-semibold text-slate-900">{a.name}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-600">{a.macAddress}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-600">{a.ipAddress}</td>
                      <td className="px-4 py-3.5 text-slate-700">{a.vendorModel}</td>
                      <td className="px-4 py-3.5">
                        <div className="text-slate-800">{rtr?.name || 'Router'}</div>
                        <div className="text-[11px] text-slate-500">{site?.name || 'Site'}</div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">{a.clientsCount}</td>
                      <td className="px-4 py-3.5">
                        <div className={`font-semibold ${a.status === 'Online' ? 'text-emerald-700' : 'text-red-600'}`}>
                          {a.status}
                        </div>
                        <div className="text-[11px] text-slate-400">{formatRelativeTime(a.lastSeenAt)}</div>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteAccessPoint(a.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete ${a.name}`}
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
        )}
        <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};

// ============================================================================
// 2. EQUIPMENT INVENTORY VIEW
// ============================================================================
interface EquipmentViewProps {
  tenant: Tenant;
  equipment: EquipmentAsset[];
  sites: HotspotSite[];
  onAddEquipment: (item: Omit<EquipmentAsset, 'id'>) => void;
  onDeleteEquipment: (id: string) => void;
}

export const EquipmentView: React.FC<EquipmentViewProps> = ({
  tenant,
  equipment,
  sites,
  onAddEquipment,
  onDeleteEquipment,
}) => {
  const { formatMoney } = usePrivacy();
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentAsset['category']>('Router');
  const [serialNumber, setSerialNumber] = useState('');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [costUgx, setCostUgx] = useState('450000');
  const [condition, setCondition] = useState<EquipmentAsset['condition']>('Operational');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter(
      (e) =>
        !q ||
        e.name.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.serialNumber.toLowerCase().includes(q),
    );
  }, [equipment, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddEquipment({
      tenantId: tenant.id,
      siteId: siteId || sites[0]?.id || '',
      name: name.trim(),
      category,
      serialNumber: serialNumber.trim() || `SN-${Date.now().toString(36).toUpperCase()}`,
      costUgx: Math.max(0, Number(costUgx) || 0),
      condition,
      purchasedAt: new Date().toISOString().slice(0, 10),
    });
    setName('');
    setSerialNumber('');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Equipment</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track physical ISP hardware inventory: routers, PoE switches, masts, batteries, and spare stock
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New equipment</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Add Hardware Asset</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Asset Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. MikroTik CRS328 PoE Switch"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EquipmentAsset['category'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Router">Router</option>
                <option value="Access Point">Access Point</option>
                <option value="PoE Switch">PoE Switch</option>
                <option value="Antenna / Mast">Antenna / Mast</option>
                <option value="Solar & Battery">Solar &amp; Battery</option>
                <option value="Fiber ONT">Fiber ONT</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Serial Number</label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. HEC0912AB"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deployed Site</label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Cost ({tenant.currency})</label>
              <input
                type="number"
                value={costUgx}
                onChange={(e) => setCostUgx(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Condition</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as EquipmentAsset['condition'])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Operational">Operational</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Spare">Spare</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save Equipment
            </button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search equipment name, serial, category..."
          rightSlot={<span>{filtered.length} hardware item(s)</span>}
        />

        {filtered.length === 0 ? (
          <EmptyTableState icon={Wrench} title="No equipment recorded" description="Add network assets to track serial numbers and site deployment." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Serial</th>
                  <th className="px-4 py-3 font-medium">Site</th>
                  <th className="px-4 py-3 font-medium text-right">Cost</th>
                  <th className="px-4 py-3 font-medium">Condition</th>
                  <th className="px-4 py-3 font-medium">Purchased</th>
                  <th className="px-6 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice(0, perPage).map((item) => {
                  const site = sites.find((s) => s.id === item.siteId);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5 font-semibold text-slate-900">{item.name}</td>
                      <td className="px-4 py-3.5 text-slate-700">{item.category}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-600">{item.serialNumber}</td>
                      <td className="px-4 py-3.5 text-slate-600">{site?.name || 'HQ Store'}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900">
                        {formatMoney(item.costUgx, tenant.currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`font-semibold ${
                            item.condition === 'Operational'
                              ? 'text-emerald-700'
                              : item.condition === 'Maintenance'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {item.condition}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-slate-500">{item.purchasedAt}</td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEquipment(item.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete ${item.name}`}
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
        )}
        <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};

// ============================================================================
// 3. LOAD BALANCING VIEW
// ============================================================================
interface LoadBalancingViewProps {
  tenantId: string;
  routers: MikroTikRouter[];
  rules: LoadBalancingRule[];
  onAddRule: (rule: Omit<LoadBalancingRule, 'id'>) => void;
  onToggleRule: (id: string) => void;
  onOpenRouters: () => void;
}

export const LoadBalancingView: React.FC<LoadBalancingViewProps> = ({
  tenantId,
  routers,
  rules,
  onAddRule,
  onToggleRule,
  onOpenRouters,
}) => {
  const [selectedRouterId, setSelectedRouterId] = useState(routers[0]?.id || '');
  const [ruleSearch, setRuleSearch] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);
  const [ruleName, setRuleName] = useState('Dual Fiber + 5G PCC Failover');
  const [method, setMethod] = useState<LoadBalancingRule['method']>('PCC (Per Connection Classifier)');
  const [wan1, setWan1] = useState('ether1-wan1');
  const [w1, setW1] = useState('2');
  const [wan2, setWan2] = useState('ether2-wan2');
  const [w2, setW2] = useState('1');
  const [checkIp, setCheckIp] = useState('8.8.8.8');

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    return rules.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        r.wan1Interface.toLowerCase().includes(q) ||
        r.wan2Interface.toLowerCase().includes(q),
    );
  }, [ruleSearch, rules]);

  const routerOsScript = `/ip firewall mangle
add action=mark-connection chain=prerouting in-interface=${wan1} new-connection-mark=WAN1_conn passthrough=yes
add action=mark-connection chain=prerouting in-interface=${wan2} new-connection-mark=WAN2_conn passthrough=yes
add action=mark-connection chain=prerouting dst-address-type=!local per-connection-classifier=both-addresses:${Number(w1) + Number(w2)}/0 new-connection-mark=WAN1_conn
add action=mark-connection chain=prerouting dst-address-type=!local per-connection-classifier=both-addresses:${Number(w1) + Number(w2)}/1 new-connection-mark=WAN2_conn
/ip route add check-gateway=ping dst-address=0.0.0.0/0 gateway=${checkIp} routing-table=to_WAN1`;

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(routerOsScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // ignore clipboard permissions error
    }
  };

  if (routers.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Load Balancing</h1>
          <p className="mt-1 text-sm text-slate-500">Multi-WAN PCC, NTH, and failover scripts for MikroTik routers</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-10">
          <EmptyTableState
            icon={ArrowLeftRight}
            title="No MikroTik router linked yet"
            description="Link at least one MikroTik router to configure Multi-WAN PCC load balancing and failover."
            action={
              <button
                type="button"
                onClick={onOpenRouters}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add MikroTik</span>
              </button>
            }
          />
        </div>
      </div>
    );
  }

  const activeRouter = routers.find((r) => r.id === selectedRouterId) || routers[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddRule({
      tenantId,
      routerId: activeRouter.id,
      name: ruleName.trim() || 'Multi-WAN Policy',
      method,
      wan1Interface: wan1,
      wan1Weight: Math.max(1, Number(w1) || 1),
      wan2Interface: wan2,
      wan2Weight: Math.max(1, Number(w2) || 1),
      checkIp,
      enabled: true,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Load Balancing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Combine multiple ISP uplinks (Fiber + Starlink/LTE) with MikroTik PCC/NTH rules and automatic failover
          </p>
        </div>
        <select
          value={activeRouter.id}
          onChange={(e) => setSelectedRouterId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
        >
          {routers.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.host})
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Configure Multi-WAN Rule for {activeRouter.name}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Rule Name</label>
            <input
              type="text"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Balancing Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as LoadBalancingRule['method'])}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
            >
              <option value="PCC (Per Connection Classifier)">PCC (Per Connection Classifier)</option>
              <option value="NTH">NTH Round-Robin</option>
              <option value="Active/Backup Failover">Active/Backup Failover</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ping Watchdog Target</label>
            <input
              type="text"
              value={checkIp}
              onChange={(e) => setCheckIp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">WAN 1 Interface &amp; Weight</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={wan1}
                onChange={(e) => setWan1(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
              <input
                type="number"
                min={1}
                value={w1}
                onChange={(e) => setW1(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 px-2 py-2 font-mono text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">WAN 2 Interface &amp; Weight</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={wan2}
                onChange={(e) => setWan2(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
              <input
                type="number"
                min={1}
                value={w2}
                onChange={(e) => setW2(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 px-2 py-2 font-mono text-sm"
              />
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Add &amp; Generate RouterOS Script
            </button>
          </div>
        </div>
      </form>

      {/* Active Rules + RouterOS Mangle Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Active Policies ({filteredRules.length})</h2>
          </div>
          <TableSearchBar
            value={ruleSearch}
            onChange={setRuleSearch}
            placeholder="Search policy, method, interface..."
            rightSlot={<span>{filteredRules.length} policy(s)</span>}
          />
          {filteredRules.length === 0 ? (
            <EmptyTableState icon={ArrowLeftRight} title="No policies matched" description="Add a Multi-WAN rule above or adjust your search." />
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredRules.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-4 px-6 py-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{r.name}</div>
                    <div className="mt-0.5 text-slate-500">
                      {r.method} · {r.wan1Interface} ({r.wan1Weight}x) + {r.wan2Interface} ({r.wan2Weight}x)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleRule(r.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      r.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {r.enabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-900 p-5 text-xs text-slate-200 font-mono overflow-x-auto">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="text-[11px] uppercase tracking-wider text-teal-400">
              RouterOS v7 /ip firewall mangle Preview
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-sans text-[11px] font-medium text-slate-200 hover:bg-slate-700"
            >
              {copiedScript ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
              <span>{copiedScript ? 'Copied' : 'Copy RouterOS Script'}</span>
            </button>
          </div>
          <pre className="leading-relaxed whitespace-pre-wrap">{routerOsScript}</pre>
        </div>
      </div>
    </div>
  );
};
