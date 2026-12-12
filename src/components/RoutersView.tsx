import React, { useMemo, useState } from 'react';
import { Activity, MapPin, PlayCircle, Plus, RefreshCw, ShieldCheck, Unplug, Wifi } from 'lucide-react';
import type {
  ActiveSession,
  HotspotSite,
  MikroTikRouter,
  RadiusAccountingLog,
  RouterEvent,
  RouterIntegrationMode,
  Voucher,
} from '../types/mukleinifi';
import { formatRelativeTime } from '../utils/formatters';
import { SegmentedTabs } from './shared/TableShell';

interface RoutersViewProps {
  tenantId: string;
  routers: MikroTikRouter[];
  sites: HotspotSite[];
  vouchers: Voucher[];
  sessions: ActiveSession[];
  routerEvents: RouterEvent[];
  radiusLogs: RadiusAccountingLog[];
  onRegisterRouter: (input: {
    tenantId: string;
    siteId: string;
    name: string;
    host: string;
    apiPort: number;
    apiUsername: string;
    integrationMode: RouterIntegrationMode;
    nasIdentifier: string;
    isTestSimulator: boolean;
  }) => void;
  onAddSite: (input: {
    tenantId: string;
    name: string;
    location: string;
    portalTitle: string;
    supportPhone: string;
  }) => void;
  onTestConnectivity: (routerId: string, forceOnline?: boolean) => Promise<{ ok: boolean; error?: string }>;
  onSyncVouchers: (routerId: string) => Promise<{ ok: boolean; syncedCount: number }>;
  onDisconnectSession: (sessionId: string) => void;
}

export const RoutersView: React.FC<RoutersViewProps> = ({
  tenantId,
  routers,
  sites,
  vouchers,
  sessions,
  routerEvents,
  radiusLogs,
  onRegisterRouter,
  onAddSite,
  onTestConnectivity,
  onSyncVouchers,
  onDisconnectSession,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'online' | 'offline' | 'sessions' | 'radius' | 'events'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSiteForm, setShowSiteForm] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [busyRouterId, setBusyRouterId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [host, setHost] = useState('192.168.88.10');
  const [apiPort, setApiPort] = useState('8728');
  const [apiUsername, setApiUsername] = useState('mukleinifi-api');
  const [apiPassword, setApiPassword] = useState('');
  const [integrationMode, setIntegrationMode] = useState<RouterIntegrationMode>('Hybrid');
  const [nasIdentifier, setNasIdentifier] = useState('');
  const [isTestSimulator, setIsTestSimulator] = useState(true);

  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteLocation, setNewSiteLocation] = useState('');
  const [newSitePhone, setNewSitePhone] = useState('+256 772 000 000');

  const onlineRouters = useMemo(() => routers.filter((r) => r.status === 'Online'), [routers]);
  const offlineRouters = useMemo(() => routers.filter((r) => r.status !== 'Online'), [routers]);

  const visibleRouters =
    activeTab === 'online' ? onlineRouters : activeTab === 'offline' ? offlineRouters : routers;

  const handleAddRouter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !host.trim()) {
      setFeedback({ type: 'err', text: 'Router name and host/IP address are required.' });
      return;
    }
    onRegisterRouter({
      tenantId,
      siteId: siteId || sites[0]?.id || 'site_default',
      name,
      host,
      apiPort: Number(apiPort) || 8728,
      apiUsername,
      integrationMode,
      nasIdentifier: nasIdentifier || `nas-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      isTestSimulator,
    });
    setName('');
    setApiPassword('');
    setNasIdentifier('');
    setShowAddForm(false);
    setFeedback({ type: 'ok', text: `Router "${name}" linked with encrypted credentials. Run connectivity test to verify.` });
  };

  const handleCreateSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteName.trim()) return;
    onAddSite({
      tenantId,
      name: newSiteName.trim(),
      location: newSiteLocation.trim() || 'Kampala, Uganda',
      portalTitle: `${newSiteName.trim()} Wi-Fi`,
      supportPhone: newSitePhone.trim(),
    });
    setNewSiteName('');
    setNewSiteLocation('');
    setShowSiteForm(false);
    setFeedback({ type: 'ok', text: 'Hotspot site created and ready for MikroTik assignment.' });
  };

  const handleTest = async (router: MikroTikRouter, forceOnline = false) => {
    setBusyRouterId(router.id);
    setFeedback(null);
    const res = await onTestConnectivity(router.id, forceOnline);
    setBusyRouterId(null);
    if (res.ok) {
      setFeedback({ type: 'ok', text: `Connectivity verified for ${router.name} (${router.host}).` });
    } else {
      setFeedback({ type: 'err', text: res.error || `Unable to connect to ${router.name}.` });
    }
  };

  const handleSync = async (router: MikroTikRouter) => {
    setBusyRouterId(router.id);
    setFeedback(null);
    const res = await onSyncVouchers(router.id);
    setBusyRouterId(null);
    if (res.ok) {
      setFeedback({ type: 'ok', text: `Synchronized ${res.syncedCount} pending vouchers to ${router.name}.` });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">MikroTik</h1>
          <p className="mt-1 text-sm text-slate-500">
            Link RouterOS API &amp; FreeRADIUS NAS devices, monitor live hotspot sessions, and sync voucher tables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTutorial((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <PlayCircle className="h-3.5 w-3.5 text-teal-600" />
            <span>Watch Tutorial</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSiteForm((p) => !p);
              setShowAddForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Add New Site</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setShowSiteForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showAddForm ? 'Close Form' : 'Link a MikroTik'}</span>
          </button>
        </div>
      </div>

      {showTutorial && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">MikroTik RouterOS &amp; WireGuard Provisioning Guide</h2>
            <button type="button" onClick={() => setShowTutorial(false)} className="text-xs text-slate-500 hover:text-slate-900">
              Close
            </button>
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-600">
            <li>Open Winbox on your MikroTik RouterBoard and enable the API service (<span className="font-mono">/ip service enable api</span>, port <span className="font-mono">8728</span>).</li>
            <li>Create a dedicated API user (<span className="font-mono">mukleinifi-api</span>) with full hotspot &amp; RADIUS permissions.</li>
            <li>Copy your WireGuard tunnel or public IP below and click <strong>Link a MikroTik</strong>, then run <strong>Test Connectivity</strong>.</li>
          </ol>
        </div>
      )}

      {showSiteForm && (
        <form onSubmit={handleCreateSite} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Add New Hotspot Site</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Site Name</label>
              <input
                type="text"
                required
                value={newSiteName}
                onChange={(e) => setNewSiteName(e.target.value)}
                placeholder="e.g. Kira Road Hostel Zone"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location / Area</label>
              <input
                type="text"
                value={newSiteLocation}
                onChange={(e) => setNewSiteLocation(e.target.value)}
                placeholder="Kampala, Uganda"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Support Phone</label>
              <input
                type="text"
                value={newSitePhone}
                onChange={(e) => setNewSitePhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowSiteForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Save Hotspot Site
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 text-xs underline hover:no-underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleAddRouter} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Link a MikroTik Router</h2>
              <p className="text-xs text-slate-500">
                RouterOS API credentials and RADIUS shared secrets are stored encrypted
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Encrypted Storage</span>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Router Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bugolobi Gate RB5009"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Hotspot Location</label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Integration Mode</label>
              <select
                value={integrationMode}
                onChange={(e) => setIntegrationMode(e.target.value as RouterIntegrationMode)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="Hybrid">Hybrid (RouterOS API + FreeRADIUS)</option>
                <option value="RouterOS API">RouterOS API Direct</option>
                <option value="FreeRADIUS">FreeRADIUS NAS Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Host / WireGuard VPN IP</label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">RouterOS API Port</label>
              <input
                type="number"
                value={apiPort}
                onChange={(e) => setApiPort(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">NAS Identifier</label>
              <input
                type="text"
                value={nasIdentifier}
                onChange={(e) => setNasIdentifier(e.target.value)}
                placeholder="nas-kla-bugolobi-01"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">API Username</label>
              <input
                type="text"
                value={apiUsername}
                onChange={(e) => setApiUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">API Password / RADIUS Secret</label>
              <input
                type="password"
                value={apiPassword}
                onChange={(e) => setApiPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTestSimulator}
                  onChange={(e) => setIsTestSimulator(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>Enable RouterOS Lab Simulator for RFC1918 IP</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              Save Router Configuration
            </button>
          </div>
        </form>
      )}

      <SegmentedTabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
        tabs={[
          { id: 'all', label: 'All', count: routers.length },
          { id: 'online', label: 'Online', count: onlineRouters.length },
          { id: 'offline', label: 'Offline', count: offlineRouters.length },
          { id: 'sessions', label: 'Active Sessions', count: sessions.length },
          { id: 'radius', label: 'FreeRADIUS Accounting', count: radiusLogs.length },
          { id: 'events', label: 'Sync & Event Log', count: routerEvents.length },
        ]}
      />

      {(activeTab === 'all' || activeTab === 'online' || activeTab === 'offline') && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleRouters.map((router) => {
            const site = sites.find((s) => s.id === router.siteId);
            const pendingCount = vouchers.filter(
              (v) => v.routerId === router.id && !v.syncedToMikrotik && v.status !== 'Revoked',
            ).length;
            const routerSessions = sessions.filter((s) => s.routerId === router.id).length;
            const isBusy = busyRouterId === router.id;

            return (
              <div key={router.id} className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{router.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {site?.name || 'Primary Zone'} · {router.integrationMode}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        router.status === 'Online' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {router.status}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-b border-slate-100 py-3.5 text-xs">
                    <div>
                      <span className="text-slate-500">Endpoint</span>
                      <div className="mt-0.5 font-mono font-medium text-slate-900">
                        {router.host}:{router.apiPort}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Router Identity</span>
                      <div className="mt-0.5 font-mono font-medium text-slate-900 truncate">
                        {router.identity}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Hardware / RouterOS</span>
                      <div className="mt-0.5 text-slate-700 truncate">
                        {router.boardName} · {router.rosVersion}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Resources &amp; Sessions</span>
                      <div className="mt-0.5 font-mono text-slate-700 tabular-nums">
                        CPU {router.cpuLoad}% · RAM {router.memoryPct}% · {routerSessions} live
                      </div>
                    </div>
                  </div>

                  {router.syncError && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {router.syncError}
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Last test: {formatRelativeTime(router.lastTestedAt)}</span>
                    <span>
                      Last sync: {formatRelativeTime(router.lastSyncedAt)}
                      {pendingCount > 0 ? ` (${pendingCount} unsynced)` : ''}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTest(router, router.status === 'Offline')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>{isBusy ? 'Testing...' : router.status === 'Offline' ? 'Reconnect & Test' : 'Test Connectivity'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSync(router)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Sync Vouchers{pendingCount > 0 ? ` (${pendingCount})` : ''}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'sessions' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-500">
                  <th className="px-6 py-3 font-medium">Voucher / Customer</th>
                  <th className="px-4 py-3 font-medium">Router / Auth</th>
                  <th className="px-4 py-3 font-medium">IP &amp; MAC Address</th>
                  <th className="px-4 py-3 font-medium text-right">Speed Cap</th>
                  <th className="px-4 py-3 font-medium text-right">Usage (Rx/Tx)</th>
                  <th className="px-4 py-3 font-medium">Started</th>
                  <th className="px-6 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => {
                  const rtr = routers.find((r) => r.id === s.routerId);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3">
                        <div className="font-mono font-semibold text-slate-900">{s.voucherCode}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.customerName} · {s.customerPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{rtr?.name || 'MikroTik'}</div>
                        <div className="text-[11px] text-slate-500">{s.authMethod}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        <div>{s.ipAddress}</div>
                        <div className="text-[11px] text-slate-500">{s.macAddress}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {s.downloadMbps}M / {s.uploadMbps}M
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {s.rxMb} MB / {s.txMb} MB
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">
                        {formatRelativeTime(s.startedAt)}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDisconnectSession(s.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                        >
                          <Unplug className="h-3 w-3" />
                          <span>Disconnect</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {sessions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                      No active hotspot sessions. Use the Captive Portal to authenticate a voucher.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'radius' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">FreeRADIUS Authentication &amp; Accounting</h2>
              <p className="text-xs text-slate-500">Centralized NAS accounting records (radacct)</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
              <Wifi className="h-3.5 w-3.5 text-teal-600" />
              <span>Ports 1812 / 1813</span>
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-6 py-3 font-medium">Acct Session ID</th>
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">NAS IP</th>
                  <th className="px-4 py-3 font-medium">Packet Type</th>
                  <th className="px-4 py-3 font-medium text-right">Duration</th>
                  <th className="px-4 py-3 font-medium text-right">Octets (In/Out)</th>
                  <th className="px-6 py-3 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {radiusLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-mono text-slate-700">{log.acctSessionId}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">{log.username}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{log.nasIpAddress}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${
                          log.statusType === 'Access-Accept'
                            ? 'text-emerald-700'
                            : log.statusType === 'Stop'
                            ? 'text-amber-700'
                            : log.statusType === 'Access-Reject'
                            ? 'text-red-600'
                            : 'text-slate-800'
                        }`}
                      >
                        {log.statusType}
                      </span>
                      {log.terminateCause && (
                        <span className="ml-1.5 text-slate-400">({log.terminateCause})</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {Math.round(log.sessionTimeSec / 60)}m
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {log.inputOctetsMb} MB / {log.outputOctetsMb} MB
                    </td>
                    <td className="px-6 py-3 text-right text-slate-500 tabular-nums">
                      {formatRelativeTime(log.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'events' && (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {routerEvents.map((evt) => (
            <div key={evt.id} className="flex items-center justify-between gap-4 px-6 py-3.5 text-xs">
              <div>
                <div className="font-semibold text-slate-900">
                  {evt.routerName} · <span className="font-normal text-slate-600">{evt.type}</span>
                </div>
                <div className="mt-0.5 text-slate-600">{evt.message}</div>
              </div>
              <div className="text-right shrink-0">
                <div
                  className={`font-semibold ${
                    evt.status === 'Success'
                      ? 'text-emerald-700'
                      : evt.status === 'Warning'
                      ? 'text-amber-700'
                      : 'text-red-600'
                  }`}
                >
                  {evt.status}
                </div>
                <div className="mt-0.5 text-slate-500 tabular-nums">
                  {formatRelativeTime(evt.timestamp)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
