import React, { useEffect, useMemo, useState } from 'react';
import { Activity, CheckCircle2, Copy, Loader2, MapPin, PlayCircle, Plus, RefreshCw, Unplug, Wifi } from 'lucide-react';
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
  }) => Promise<MikroTikRouter>;
  onCreateRouterSetupLink: (router: MikroTikRouter) => Promise<string>;
  onGetRouterSetupStatus: (tenantId: string, routerId: string) => Promise<{ linked: boolean; linkedAt: string | null }>;
  onRevokeRouterSetupLink: (tenantId: string, routerId: string) => Promise<void>;
  onMarkRouterLinked: (routerId: string, linkedAt: string | null) => void;
  onAddSite: (input: {
    tenantId: string;
    name: string;
    location: string;
    portalTitle: string;
    supportPhone: string;
  }) => void;
  onTestConnectivity: (routerId: string, forceOnline?: boolean) => Promise<{ ok: boolean; error?: string; simulated?: boolean }>;
  onSyncVouchers: (routerId: string) => Promise<{ ok: boolean; syncedCount: number; error?: string }>;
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
  onCreateRouterSetupLink,
  onGetRouterSetupStatus,
  onRevokeRouterSetupLink,
  onMarkRouterLinked,
  onAddSite,
  onTestConnectivity,
  onSyncVouchers,
  onDisconnectSession,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'online' | 'offline' | 'sessions' | 'radius' | 'events'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [setupStep, setSetupStep] = useState<1 | 2 | 3>(1);
  const [showSiteForm, setShowSiteForm] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [busyRouterId, setBusyRouterId] = useState<string | null>(null);
  const [setupLink, setSetupLink] = useState<{ routerId: string; tenantId: string; routerName: string; command: string } | null>(null);
  const [setupLinkStatus, setSetupLinkStatus] = useState<'waiting' | 'linked' | 'timed-out'>('waiting');
  const [setupLinkLinkedAt, setSetupLinkLinkedAt] = useState<string | null>(null);
  const [setupLinkError, setSetupLinkError] = useState<string | null>(null);
  const [setupLinkBusyRouterId, setSetupLinkBusyRouterId] = useState<string | null>(null);
  const [setupCommandCopied, setSetupCommandCopied] = useState(false);
  const [registeringRouter, setRegisteringRouter] = useState(false);
  const [setupPollAttempt, setSetupPollAttempt] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [siteId, setSiteId] = useState(sites[0]?.id || '');
  const [host, setHost] = useState('');
  const [apiPort, setApiPort] = useState('8729');
  const [apiUsername, setApiUsername] = useState('mukleinifi-api');
  const [integrationMode, setIntegrationMode] = useState<RouterIntegrationMode>('Hybrid');
  const [nasIdentifier, setNasIdentifier] = useState('');
  const [isTestSimulator, setIsTestSimulator] = useState(false);

  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteLocation, setNewSiteLocation] = useState('');
  const [newSitePhone, setNewSitePhone] = useState('+256 772 000 000');

  const onlineRouters = useMemo(() => routers.filter((r) => r.status === 'Online'), [routers]);
  const offlineRouters = useMemo(() => routers.filter((r) => r.status !== 'Online'), [routers]);

  const visibleRouters =
    activeTab === 'online' ? onlineRouters : activeTab === 'offline' ? offlineRouters : routers;

  const handlePrepareRouterLink = async (router: MikroTikRouter) => {
    if (router.isTestSimulator) {
      setFeedback({ type: 'err', text: 'A terminal setup command is only available for a physical MikroTik router.' });
      return;
    }

    setSetupLinkBusyRouterId(router.id);
    setSetupLinkError(null);
    try {
      const command = await onCreateRouterSetupLink(router);
      setSetupLink({ routerId: router.id, tenantId: router.tenantId, routerName: router.name, command });
      setSetupLinkStatus('waiting');
      setSetupLinkLinkedAt(null);
      setSetupPollAttempt((attempt) => attempt + 1);
      setFeedback({ type: 'ok', text: `Setup command ready for ${router.name}. Paste it into the router terminal.` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to create a secure router setup command.';
      setSetupLinkError(message);
      setFeedback({ type: 'err', text: message });
    } finally {
      setSetupLinkBusyRouterId(null);
    }
  };

  const handleAddRouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (setupStep !== 3) return;
    if (!name.trim()) {
      setFeedback({ type: 'err', text: 'Router name is required.' });
      return;
    }
    if (sites.length === 0) {
      setFeedback({ type: 'err', text: 'Create a hotspot site before saving a router.' });
      return;
    }
    const parsedPort = Number(apiPort);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setFeedback({ type: 'err', text: 'Enter a valid TCP port between 1 and 65535.' });
      return;
    }
    setRegisteringRouter(true);
    const routerName = name.trim();
    try {
      const router = await onRegisterRouter({
        tenantId,
        siteId: sites.find((site) => site.id === siteId)?.id || sites[0].id,
        name: routerName,
        host: host.trim(),
        apiPort: parsedPort,
        apiUsername,
        integrationMode,
        nasIdentifier: nasIdentifier || `nas-${routerName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        isTestSimulator,
      });
      setName('');
      setNasIdentifier('');
      setIsTestSimulator(false);
      setShowAddForm(false);
      setSetupStep(1);
      if (router.isTestSimulator) {
        setFeedback({ type: 'ok', text: `Router simulator "${routerName}" saved.` });
      } else {
        await handlePrepareRouterLink(router);
      }
    } catch (error) {
      setFeedback({ type: 'err', text: error instanceof Error ? error.message : 'Unable to save the router.' });
    } finally {
      setRegisteringRouter(false);
    }
  };

  const handleCopySetupCommand = async () => {
    if (!setupLink) return;
    try {
      await navigator.clipboard.writeText(setupLink.command);
      setSetupCommandCopied(true);
      window.setTimeout(() => setSetupCommandCopied(false), 1800);
    } catch {
      setSetupLinkError('Clipboard access is unavailable. Select and copy the command from the box.');
    }
  };

  const handleRevokeRouterLink = async (router: MikroTikRouter) => {
    const confirmed = window.confirm(`Revoke the Mukleinifi link for ${router.name}? The router will stop checking in. Its local scheduler will need to be removed from the router terminal.`);
    if (!confirmed) return;
    setSetupLinkBusyRouterId(router.id);
    try {
      await onRevokeRouterSetupLink(router.tenantId, router.id);
      onMarkRouterLinked(router.id, null);
      if (setupLink?.routerId === router.id) setSetupLink(null);
      setFeedback({ type: 'ok', text: `Link revoked for ${router.name}. Remove the Mukleinifi heartbeat scheduler and script from its RouterOS terminal.` });
    } catch (error) {
      setFeedback({ type: 'err', text: error instanceof Error ? error.message : `Unable to revoke the link for ${router.name}.` });
    } finally {
      setSetupLinkBusyRouterId(null);
    }
  };

  useEffect(() => {
    if (!setupLink || setupLinkStatus === 'linked' || setupLinkStatus === 'timed-out') return;
    let active = true;
    let timer: number | undefined;
    let attempts = 0;

    const checkRouterLink = async () => {
      try {
        const status = await onGetRouterSetupStatus(setupLink.tenantId, setupLink.routerId);
        if (active && status.linked && status.linkedAt) {
          setSetupLinkStatus('linked');
          setSetupLinkLinkedAt(status.linkedAt);
          onMarkRouterLinked(setupLink.routerId, status.linkedAt);
          return;
        }
      } catch {
        // Keep waiting while the router applies the pasted setup command.
      }

      attempts += 1;
      if (!active) return;
      if (attempts >= 36) {
        setSetupLinkStatus('timed-out');
        return;
      }
      timer = window.setTimeout(() => void checkRouterLink(), 5000);
    };

    void checkRouterLink();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [onGetRouterSetupStatus, onMarkRouterLinked, setupLink?.tenantId, setupLink?.routerId, setupLinkStatus, setupPollAttempt]);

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
    if (!router.host.trim()) {
      setFeedback({ type: 'err', text: 'Add a management IP or VPN address before testing RouterOS API reachability.' });
      return;
    }
    setBusyRouterId(router.id);
    setFeedback(null);
    const res = await onTestConnectivity(router.id, forceOnline);
    setBusyRouterId(null);
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: res.simulated
          ? `Lab simulator responded for ${router.name} (${router.host}).`
          : `${router.name} TCP endpoint ${router.host}:${router.apiPort} is reachable. RouterOS authentication was not tested.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.error || `Unable to connect to ${router.name}.` });
    }
  };

  const handleSync = async (router: MikroTikRouter) => {
    setBusyRouterId(router.id);
    setFeedback(null);
    try {
      const res = await onSyncVouchers(router.id);
      if (res.ok) {
        setFeedback({ type: 'ok', text: `Synchronized ${res.syncedCount} pending vouchers to ${router.name}.` });
      } else {
        setFeedback({ type: 'err', text: res.error || `Voucher sync is unavailable for ${router.name}.` });
      }
    } catch (error) {
      setFeedback({ type: 'err', text: error instanceof Error ? error.message : `Unable to sync vouchers to ${router.name}.` });
    } finally {
      setBusyRouterId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">MikroTik</h1>
          <p className="mt-1 text-sm text-slate-500">
            Pair routers with one terminal command using outbound HTTPS. Live RouterOS management and voucher provisioning require a separate API or RADIUS connection.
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
              if (showAddForm) setSetupStep(1);
              setShowAddForm(!showAddForm);
              setShowSiteForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showAddForm ? 'Close Setup' : 'Setup Router'}</span>
          </button>
        </div>
      </div>

      {showTutorial && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">MikroTik Network Setup Guide</h2>
            <button type="button" onClick={() => setShowTutorial(false)} className="text-xs text-slate-500 hover:text-slate-900">
              Close
            </button>
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-600">
            <li>Use <strong>Setup Router</strong> and paste its generated command into the RouterOS terminal. The command installs a verified HTTPS heartbeat, so the router can pair from behind NAT without exposing a management port.</li>
            <li>For direct RouterOS management later, enable API-SSL on TCP <span className="font-mono">8729</span> with a trusted TLS certificate, create a least-privilege account, and keep API/REST access behind a VPN or source allowlist.</li>
            <li>The terminal link confirms the router can check in to Mukleinifi. It does not authenticate to RouterOS or provision subscribers and vouchers.</li>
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
              <h2 className="text-base font-semibold text-slate-900">Setup Router: {name.trim() || 'New router'}</h2>
              <p className="text-xs text-slate-500">Register the router and generate a one-command outbound link for its RouterOS terminal.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4 text-[11px]">
            {(['Router Network', 'Configuration Method', 'Service Setup'] as const).map((label, index) => {
              const number = (index + 1) as 1 | 2 | 3;
              const active = setupStep === number;
              const complete = setupStep > number;
              return (
                <div key={label} className="flex items-center gap-2">
                  {index > 0 && <span className="text-slate-300">›</span>}
                  <button
                    type="button"
                    disabled={!complete && !active}
                    onClick={() => setSetupStep(number)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium ${active ? 'bg-navy-900 text-white' : complete ? 'text-teal-700' : 'text-slate-400'}`}
                  >
                    <span className={`flex h-4 w-4 items-center justify-center rounded text-[10px] ${active ? 'bg-white/15' : complete ? 'bg-teal-50' : 'bg-slate-100'}`}>{complete ? '✓' : number}</span>
                    {label}
                  </button>
                </div>
              );
            })}
          </div>

          {setupStep === 1 && (
            <section className="space-y-4" aria-labelledby="router-access-heading">
              <div>
                <h3 id="router-access-heading" className="text-sm font-semibold text-slate-900">1. Router Network</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">The setup command links from the router over outbound HTTPS, so a private router behind NAT can check in without exposing its management service.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Management IP / VPN Address <span className="font-normal text-slate-400">(optional)</span></label>
                  <input type="text" value={host} onChange={(e) => setHost(e.target.value)} placeholder="Only needed for direct API tests" className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">RouterOS API-SSL Port <span className="font-normal text-slate-400">(future API access)</span></label>
                  <input type="number" min="1" max="65535" required value={apiPort} onChange={(e) => setApiPort(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none" />
                </div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
                Pairing uses verified HTTPS on TCP 443 and does not open RouterOS API ports. RouterOS device mode must allow Fetch and Scheduler for recurring check-ins; if either is blocked, MikroTik requires physical confirmation to enable it. For future live management, use API-SSL on 8729 or HTTPS REST through www-ssl with a trusted certificate; keep it behind a VPN or allowlist and leave plain API/HTTP disabled.
              </div>
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-xs text-slate-700">
                <input type="checkbox" checked={isTestSimulator} onChange={(e) => setIsTestSimulator(e.target.checked)} className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-600" />
                <span><strong>Use RouterOS Lab Simulator</strong><br /><span className="text-slate-500">Test with a private or local address without contacting a physical router.</span></span>
              </label>
            </section>
          )}

          {setupStep === 2 && (
            <section className="space-y-4" aria-labelledby="router-method-heading">
              <div>
                <h3 id="router-method-heading" className="text-sm font-semibold text-slate-900">2. Configuration Method</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">Choose how this router is intended to integrate with Mukleinifi.</p>
              </div>
              <div className="grid gap-3">
                {([
                  { id: 'Hybrid', title: 'RouterOS API + FreeRADIUS', detail: 'Use secure RouterOS management for device status and configuration, plus RADIUS for hotspot and PPP authentication and accounting.' },
                  { id: 'RouterOS API', title: 'RouterOS API over TLS', detail: 'Use API-SSL (8729) or HTTPS REST through www-ssl (usually 443) for device status and management.' },
                  { id: 'FreeRADIUS', title: 'FreeRADIUS NAS', detail: 'Let a central RADIUS server authenticate hotspot and PPPoE users and record their sessions.' },
                ] as const).map((option) => (
                  <label key={option.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${integrationMode === option.id ? 'border-teal-600 bg-teal-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                    <input type="radio" name="router-integration-mode" value={option.id} checked={integrationMode === option.id} onChange={() => setIntegrationMode(option.id)} className="mt-0.5 accent-teal-700" />
                    <span><span className="block text-xs font-semibold text-slate-900">{option.title}</span><span className="mt-1 block text-[11px] text-slate-500">{option.detail}</span></span>
                  </label>
                ))}
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600">The selected method is saved with the router. The terminal heartbeat confirms outbound pairing; the API connectivity check verifies TCP reachability only and does not authenticate to RouterOS or configure RADIUS. Configure a restricted management user and trusted TLS certificate before enabling live operations.</div>
            </section>
          )}

          {setupStep === 3 && (
            <section className="space-y-4" aria-labelledby="router-service-heading">
              <div>
                <h3 id="router-service-heading" className="text-sm font-semibold text-slate-900">3. Service Setup</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">Save the router to generate a secure setup command for its terminal.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Router Name</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bugolobi Gate RB5009" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hotspot Location</label>
                  <select value={siteId || sites[0]?.id || ''} onChange={(e) => setSiteId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none">
                    {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">NAS Identifier</label>
                  <input type="text" value={nasIdentifier} onChange={(e) => setNasIdentifier(e.target.value)} placeholder="nas-kla-bugolobi-01" className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">RouterOS API Username <span className="font-normal text-slate-400">(future management)</span></label>
                  <input type="text" value={apiUsername} onChange={(e) => setApiUsername(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none" />
                </div>
              </div>
              {sites.length === 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">Create a hotspot site with Add New Site before saving this router.</div>}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                <div className="font-semibold text-slate-800">Connection summary</div>
                <div className="mt-2 font-mono">{host ? `${host}:${apiPort}` : 'Management endpoint not configured'}</div>
                <div className="mt-1">{integrationMode} · {sites.find((site) => site.id === siteId)?.name || sites[0]?.name || 'No site selected'}</div>
              </div>
            </section>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button type="button" onClick={() => setupStep === 1 ? setShowAddForm(false) : setSetupStep((setupStep - 1) as 1 | 2 | 3)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">{setupStep === 1 ? 'Cancel' : 'Back'}</button>
            {setupStep < 3 ? (
              <button type="button" onClick={() => {
                if (setupStep === 1) {
                  const port = Number(apiPort);
                  if (!Number.isInteger(port) || port < 1 || port > 65535) {
                    setFeedback({ type: 'err', text: 'Enter a valid RouterOS API port from 1 to 65535.' });
                    return;
                  }
                }
                setFeedback(null);
                setSetupStep((setupStep + 1) as 2 | 3);
              }} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">Continue</button>
            ) : (
              <button type="submit" disabled={sites.length === 0 || registeringRouter} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50">{registeringRouter ? 'Saving router…' : 'Save Router'}</button>
            )}
          </div>
        </form>
      )}

      {setupLink && (
        <section className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm" aria-labelledby="router-terminal-link-heading">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                {setupLinkStatus === 'linked' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Loader2 className="h-4 w-4 animate-spin text-teal-700" />}
                <h2 id="router-terminal-link-heading" className="text-sm font-semibold text-slate-900">Link {setupLink.routerName} from its RouterOS terminal</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-600">Copy this single command, paste it into the router terminal as a RouterOS administrator, and press Enter. The installer adds an outbound HTTPS heartbeat without opening a router management port.</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => { const router = routers.find((item) => item.id === setupLink.routerId); if (router) void handleRevokeRouterLink(router); }} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">Revoke Link</button>
              <button type="button" onClick={() => setSetupLink(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">Close</button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <textarea readOnly rows={3} value={setupLink.command} onFocus={(event) => event.currentTarget.select()} aria-label="MikroTik RouterOS terminal command" className="min-w-0 flex-1 resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-[11px] leading-5 text-slate-800" />
            <button type="button" onClick={() => void handleCopySetupCommand()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800">
              {setupCommandCopied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {setupCommandCopied ? 'Copied' : 'Copy terminal command'}
            </button>
          </div>

          {setupLinkStatus === 'linked' ? (
            <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              Router heartbeat received{setupLinkLinkedAt ? ` ${formatRelativeTime(setupLinkLinkedAt)}` : ''}. Mukleinifi will keep receiving an outbound check-in every five minutes.
            </p>
          ) : setupLinkStatus === 'timed-out' ? (
            <div className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <span>No check-in yet. Confirm the router can reach the internet over HTTPS, then check again.</span>
              <button type="button" onClick={() => { setSetupLinkStatus('waiting'); setSetupPollAttempt((attempt) => attempt + 1); }} className="font-semibold underline">Check again</button>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500">Waiting for the router’s first check-in. Keep this page open while you paste the command.</p>
          )}

          {setupLinkError && <p className="mt-2 text-xs text-red-700">{setupLinkError}</p>}
          <p className="mt-3 text-[11px] leading-5 text-slate-500">This pairs the router and confirms its heartbeat. The router-only token can write this router’s heartbeat record and can be revoked here. RouterOS API management and subscriber provisioning still require a separate secure API or RADIUS connection.</p>
        </section>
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
            const apiStatusLabel = router.status === 'Online' && !router.isTestSimulator
              ? 'Port Reachable'
              : router.linkedAt
                ? !router.host ? 'API Not Configured' : router.lastTestedAt ? 'API Unreachable' : 'API Not Tested'
                : router.status;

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
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          router.status === 'Online' ? 'text-emerald-700' : router.linkedAt ? 'text-slate-500' : 'text-red-600'
                        }`}
                      >
                        {apiStatusLabel}
                      </span>
                      {router.linkedAt && <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">Paired</span>}
                      {router.isTestSimulator && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Simulator</span>}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-b border-slate-100 py-3.5 text-xs">
                    <div>
                      <span className="text-slate-500">Endpoint</span>
                      <div className="mt-0.5 font-mono font-medium text-slate-900">
                        {router.host ? `${router.host}:${router.apiPort}` : 'Not configured'}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Router Identity</span>
                      <div className="mt-0.5 font-mono font-medium text-slate-900 truncate">
                        {router.identity}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Probe result / RouterOS</span>
                      <div className="mt-0.5 text-slate-700 truncate">
                        {router.boardName} · {router.rosVersion}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Resources &amp; Sessions</span>
                      <div className="mt-0.5 font-mono text-slate-700 tabular-nums">
                        {router.isTestSimulator ? `CPU ${router.cpuLoad}% · RAM ${router.memoryPct}% · ${routerSessions} live` : `Metrics unavailable · ${routerSessions} app sessions`}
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
                  {!router.isTestSimulator && <button type="button" disabled={setupLinkBusyRouterId === router.id} onClick={() => void handlePrepareRouterLink(router)} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50 whitespace-nowrap"><Copy className="h-3.5 w-3.5" /><span>{setupLinkBusyRouterId === router.id ? 'Preparing…' : 'Get Setup Command'}</span></button>}
                  {router.linkedAt && <button type="button" disabled={setupLinkBusyRouterId === router.id} onClick={() => void handleRevokeRouterLink(router)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap"><Unplug className="h-3.5 w-3.5" /><span>Revoke Link</span></button>}
                  <button
                    type="button"
                    disabled={isBusy || !router.host.trim()}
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
