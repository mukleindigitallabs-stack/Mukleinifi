import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Building2,
  Check,
  ChevronDown,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Globe,
  KeyRound,
  Landmark,
  Link2,
  Lock,
  MapPin,
  Maximize2,
  Megaphone,
  MessageSquare,
  MessagesSquare,
  Palette,
  Phone,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type {
  AuditLog,
  HotspotSite,
  MikroTikRouter,
  OperatorSessionUser,
  PaymentRecord,
  PortalTemplateId,
  SubscriptionPlan,
  SubscriptionStatus,
  Tenant,
  TenantSettings,
} from '../types/mukleinifi';
import { formatRelativeTime, formatUgx } from '../utils/formatters';

export type SettingsTabId =
  | 'general'
  | 'hotspot'
  | 'portal'
  | 'domain'
  | 'loyalty'
  | 'sms'
  | 'whatsapp'
  | 'notifications'
  | 'security'
  | 'sites';

interface SettingsAndAdminViewProps {
  currentUser: OperatorSessionUser;
  activeTenant: Tenant;
  settings: TenantSettings;
  allTenants: Tenant[];
  allRouters: MikroTikRouter[];
  allPayments: PaymentRecord[];
  sites: HotspotSite[];
  auditLogs: AuditLog[];
  initialSubTab?: SettingsTabId;
  onUpdateSettings: (tenantId: string, patch: Partial<TenantSettings>) => void;
  onAddSite: (input: { tenantId: string; name: string; location: string; portalTitle: string; supportPhone: string }) => void;
  onUpdateSubscription: (tenantId: string, plan: SubscriptionPlan, status: SubscriptionStatus) => void;
  onSwitchTenant: (tenantId: string, asSuperAdmin?: boolean) => void;
  onResetDemoData: () => void;
  onOpenCaptivePortal: () => void;
}

const PORTAL_TEMPLATES: Array<{
  id: PortalTemplateId;
  name: string;
  desc: string;
  headerBg: string;
  bodyBg: string;
  cardBg: string;
  accentBg: string;
  textColor: string;
}> = [
  {
    id: 'default',
    name: 'Default',
    desc: 'Clean light theme with gradient header',
    headerBg: 'bg-gradient-to-r from-indigo-500 to-teal-500 text-white',
    bodyBg: 'bg-slate-100',
    cardBg: 'bg-white text-slate-900 border-slate-200',
    accentBg: 'bg-indigo-600 text-white',
    textColor: 'text-slate-600',
  },
  {
    id: 'dark',
    name: 'Dark',
    desc: 'Sleek dark theme with teal accents',
    headerBg: 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white',
    bodyBg: 'bg-slate-950',
    cardBg: 'bg-slate-900 text-slate-100 border-slate-700',
    accentBg: 'bg-emerald-500 text-white',
    textColor: 'text-slate-400',
  },
  {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    desc: 'Elegant dark theme with gold accents',
    headerBg: 'bg-gradient-to-r from-amber-500 to-yellow-600 text-slate-950',
    bodyBg: 'bg-slate-950',
    cardBg: 'bg-slate-900 text-amber-50 border-amber-500/40',
    accentBg: 'bg-amber-500 text-slate-950',
    textColor: 'text-amber-200/80',
  },
  {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    desc: 'Fresh blue theme with clean design',
    headerBg: 'bg-gradient-to-r from-sky-600 to-blue-600 text-white',
    bodyBg: 'bg-sky-50',
    cardBg: 'bg-white text-slate-900 border-sky-200',
    accentBg: 'bg-sky-600 text-white',
    textColor: 'text-slate-500',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    desc: 'Warm gradient theme with coral accents',
    headerBg: 'bg-gradient-to-r from-orange-500 to-rose-500 text-white',
    bodyBg: 'bg-rose-950',
    cardBg: 'bg-rose-900/60 text-white border-orange-400/40',
    accentBg: 'bg-orange-500 text-white',
    textColor: 'text-rose-200',
  },
  {
    id: 'forest',
    name: 'Forest',
    desc: 'Natural green theme inspired by nature',
    headerBg: 'bg-gradient-to-r from-emerald-700 to-green-600 text-white',
    bodyBg: 'bg-emerald-950',
    cardBg: 'bg-emerald-900/70 text-white border-emerald-500/40',
    accentBg: 'bg-emerald-500 text-slate-950',
    textColor: 'text-emerald-200',
  },
  {
    id: 'royal-purple',
    name: 'Royal Purple',
    desc: 'Vibrant violet splash for urban lounges',
    headerBg: 'bg-gradient-to-r from-violet-600 to-purple-600 text-white',
    bodyBg: 'bg-slate-950',
    cardBg: 'bg-slate-900 text-white border-violet-500/40',
    accentBg: 'bg-violet-600 text-white',
    textColor: 'text-violet-200',
  },
  {
    id: 'ruby-rose',
    name: 'Ruby Rose',
    desc: 'Crisp daylight frame with crimson callouts',
    headerBg: 'bg-gradient-to-r from-rose-600 to-pink-600 text-white',
    bodyBg: 'bg-rose-50',
    cardBg: 'bg-white text-slate-900 border-rose-200',
    accentBg: 'bg-rose-600 text-white',
    textColor: 'text-slate-500',
  },
];

function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, '');
  if (digits.length < 7) return phone;
  return `${digits.slice(0, 4)}*******${digits.slice(-3)}`;
}

export const SettingsAndAdminView: React.FC<SettingsAndAdminViewProps> = ({
  currentUser,
  activeTenant,
  settings,
  allTenants,
  allRouters,
  allPayments,
  sites,
  auditLogs,
  initialSubTab,
  onUpdateSettings,
  onAddSite,
  onUpdateSubscription,
  onSwitchTenant,
  onResetDemoData,
  onOpenCaptivePortal,
}) => {
  const [subTab, setSubTab] = useState<SettingsTabId>(initialSubTab || 'general');
  const [showSuperAdmin, setShowSuperAdmin] = useState(currentUser.role === 'SuperAdmin');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Collapsible sections across tabs
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    agentSettings: true,
    tethering: true,
    ads: true,
    freeTrial: true,
    notifMikrotik: true,
    notifPulse: true,
    notifVoucher: true,
    notifExpiry: true,
    notifReminder: true,
    notifPppoe: true,
    notifOtp: true,
  });

  // General / Portal file upload refs
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  // Domain edit state
  const [editingDomain, setEditingDomain] = useState(false);
  const [domainDraft, setDomainDraft] = useState(settings.portalDomainSlug || activeTenant.slug);

  // SMS state
  const [showMamboKey, setShowMamboKey] = useState(false);
  const [ugatextTestResult, setUgatextTestResult] = useState<string | null>(null);

  // Captive portal template preview modal
  const [previewTemplateId, setPreviewTemplateId] = useState<PortalTemplateId | null>(null);

  // Security forms
  const [withdrawalFormMode, setWithdrawalFormMode] = useState<'backup' | 'replace' | null>(null);
  const [withdrawalPhoneInput, setWithdrawalPhoneInput] = useState('');
  const [withdrawalNameInput, setWithdrawalNameInput] = useState('');

  const [showBankForm, setShowBankForm] = useState(false);
  const [bankNameInput, setBankNameInput] = useState(settings.bankName || 'Stanbic Bank Uganda');
  const [bankAcctNoInput, setBankAcctNoInput] = useState(settings.bankAccountNumber || '');
  const [bankAcctNameInput, setBankAcctNameInput] = useState(settings.bankAccountName || activeTenant.ownerName);

  const [show2faModal, setShow2faModal] = useState(false);
  const [totpCode, setTotpCode] = useState('');

  // Sites forms
  const [siteModalMode, setSiteModalMode] = useState<'link' | 'new' | null>(null);
  const [siteName, setSiteName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [sitePhone, setSitePhone] = useState(activeTenant.phone);
  const [linkTargetId, setLinkTargetId] = useState('');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      setShowSuperAdmin(false);
    }
  }, [initialSubTab]);

  useEffect(() => {
    setDomainDraft(settings.portalDomainSlug || activeTenant.slug);
  }, [activeTenant.slug, settings.portalDomainSlug]);

  const patchSetting = (patch: Partial<TenantSettings>, label = 'Settings saved') => {
    onUpdateSettings(activeTenant.id, patch);
    setSavedNotice(label);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleFileUpload = (
    file: File | undefined,
    maxKb: number,
    onLoad: (dataUrl: string) => void,
  ) => {
    if (!file) return;
    if (file.size > maxKb * 1024) {
      setSavedNotice(`File exceeds ${maxKb} KB limit`);
      setTimeout(() => setSavedNotice(null), 2600);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoad(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) return;
    onAddSite({
      tenantId: activeTenant.id,
      name: siteName,
      location: siteLocation || activeTenant.city,
      portalTitle: `${activeTenant.name} — ${siteName}`,
      supportPhone: sitePhone || activeTenant.phone,
    });
    setSiteName('');
    setSiteLocation('');
    setSiteModalMode(null);
    setSavedNotice('New hotspot site added');
    setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleLinkExistingSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkTargetId) return;
    const current = settings.linkedSiteIds || [];
    if (!current.includes(linkTargetId)) {
      patchSetting({ linkedSiteIds: [...current, linkTargetId] }, 'Site linked');
    }
    setLinkTargetId('');
    setSiteModalMode(null);
  };

  const totalMrr = allTenants
    .filter((t) => t.subscriptionStatus === 'Active')
    .reduce((s, t) => s + t.monthlyFeeUgx, 0);

  const portalDomainUrl = `https://${settings.portalDomainSlug || activeTenant.slug}.mukleinifi.ug`;
  const pppoePortalUrl = `${portalDomainUrl}/subscribe`;

  const TABS: Array<{ id: SettingsTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'general', label: 'General Settings', icon: Building2 },
    { id: 'hotspot', label: 'Hotspot', icon: Wifi },
    { id: 'portal', label: 'Captive Portal', icon: Palette },
    { id: 'domain', label: 'Domain', icon: Globe },
    { id: 'loyalty', label: 'Loyalty Programme', icon: Award },
    { id: 'sms', label: 'SMS', icon: MessageSquare },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessagesSquare },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'security', label: 'Security', icon: ShieldCheck },
    { id: 'sites', label: 'Sites', icon: Link2 },
  ];

  const renderSwitch = (
    label: string,
    checked: boolean,
    onChange: (val: boolean) => void,
    hint?: string,
    disabled = false,
  ) => (
    <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-900">{label}</div>
        {hint && <div className="mt-1 text-[11px] leading-relaxed text-slate-500">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
          disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
        } ${checked ? 'bg-teal-600' : 'bg-slate-300'}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-4.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );

  const renderCollapsibleCard = (
    key: string,
    icon: React.ReactNode,
    title: string,
    subtitle: string,
    children: React.ReactNode,
  ) => {
    const isOpen = openSections[key] !== false;
    return (
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection(key)}
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-slate-50/70 transition-colors"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 text-teal-600 shrink-0">{icon}</div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
        {isOpen && <div className="border-t border-slate-100 p-6 space-y-5">{children}</div>}
      </div>
    );
  };

  const previewTemplate = PORTAL_TEMPLATES.find((t) => t.id === previewTemplateId) || null;
  const linkableTenants = allTenants.filter(
    (t) => t.id !== activeTenant.id && !(settings.linkedSiteIds || []).includes(t.id),
  );
  const linkedTenants = allTenants.filter((t) => (settings.linkedSiteIds || []).includes(t.id));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure ISP branding, hotspot voucher rules, captive portal themes, SMS gateways, security, and sites
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              <span>{savedNotice}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowSuperAdmin((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
              showSuperAdmin
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>{showSuperAdmin ? 'Back to Settings' : 'Super Admin Panel'}</span>
          </button>
          <button
            type="button"
            onClick={onResetDemoData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </div>

      {showSuperAdmin ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Registered Operators</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{allTenants.length}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Platform MRR</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatUgx(totalMrr, 'UGX')}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Total Managed Routers</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{allRouters.length}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Gross Hotspot Volume</div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatUgx(allPayments.filter((p) => p.status === 'Confirmed').reduce((s, p) => s + p.amountUgx, 0), 'UGX')}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center gap-2 border-b border-slate-200 px-6 py-4">
              <Shield className="h-4 w-4 text-teal-600" />
              <h2 className="text-base font-semibold text-slate-900">Operator Tenants &amp; Subscriptions</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Operator</th>
                    <th className="px-4 py-3 font-medium">City / Owner</th>
                    <th className="px-4 py-3 font-medium">Routers</th>
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium text-right">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allTenants.map((t) => {
                    const rCount = allRouters.filter((r) => r.tenantId === t.id).length;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="font-semibold text-slate-900">{t.name}</div>
                          <div className="text-[11px] text-slate-500">{t.email}</div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{t.city} · {t.ownerName}</td>
                        <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700">{rCount} / {t.routerQuota}</td>
                        <td className="px-4 py-3.5">
                          <select
                            value={t.plan}
                            onChange={(e) => onUpdateSubscription(t.id, e.target.value as SubscriptionPlan, t.subscriptionStatus)}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="Starter">Starter</option>
                            <option value="Growth">Growth</option>
                            <option value="Enterprise">Enterprise</option>
                          </select>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={t.subscriptionStatus}
                            onChange={(e) => onUpdateSubscription(t.id, t.plan, e.target.value as SubscriptionStatus)}
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                          >
                            <option value="Active">Active</option>
                            <option value="Trial">Trial</option>
                            <option value="Suspended">Suspended</option>
                          </select>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              onSwitchTenant(t.id, false);
                              setShowSuperAdmin(false);
                            }}
                            className="text-xs font-semibold text-teal-700 hover:underline"
                          >
                            Open Tenant
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Platform Audit Logs</h2>
            <div className="divide-y divide-slate-100">
              {auditLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{log.actor}</span>{' '}
                    <span className="text-slate-600">{log.action}</span>{' '}
                    <span className="font-mono text-slate-800">({log.target})</span>
                  </div>
                  <span className="text-slate-400 tabular-nums">{formatRelativeTime(log.timestamp)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 10 Horizontal Sub-tabs */}
          <div className="overflow-x-auto pb-1">
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'bg-white text-teal-700 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ================================================================
              1. GENERAL SETTINGS
          ================================================================ */}
          {subTab === 'general' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Your ISP Branding</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Configure your WiFi business branding and customer support details for {settings.businessName || activeTenant.name}.
                </p>
              </div>

              {/* Your Logo Upload Dropzone */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-700">Your Logo</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div
                    onClick={() => logoInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-6 text-center cursor-pointer hover:border-teal-500 hover:bg-teal-50/30 transition-colors"
                  >
                    {settings.logoDataUrl ? (
                      <div className="flex items-center gap-4">
                        <img
                          src={settings.logoDataUrl}
                          alt="ISP logo preview"
                          className="h-12 w-auto max-w-[180px] object-contain rounded border border-slate-200 bg-white p-1"
                        />
                        <div className="text-left">
                          <div className="text-xs font-semibold text-slate-900">Custom logo uploaded</div>
                          <div className="text-[11px] text-teal-700">Click to replace file</div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Upload className="h-4 w-4 text-slate-400" />
                        <span>
                          Drag &amp; Drop your files or <span className="font-semibold text-teal-700">Browse</span>
                        </span>
                      </div>
                    )}
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      className="hidden"
                      onChange={(e) =>
                        handleFileUpload(e.target.files?.[0], 500, (dataUrl) =>
                          patchSetting({ logoDataUrl: dataUrl }, 'Logo updated'),
                        )
                      }
                    />
                  </div>
                  {settings.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => patchSetting({ logoDataUrl: null }, 'Logo removed')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Upload a JPG, PNG, or SVG logo. Appears on the captive portal login page and vouchers.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Your ISP / WiFi Business Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={settings.businessName}
                    onChange={(e) => patchSetting({ businessName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    This name will appear on vouchers, SMS messages, and the captive portal.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Brand Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={settings.brandColor}
                      onChange={(e) => patchSetting({ brandColor: e.target.value })}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                    />
                    <input
                      type="color"
                      value={settings.brandColor}
                      onChange={(e) => patchSetting({ brandColor: e.target.value })}
                      className="h-9 w-10 rounded-lg border border-slate-300 p-0.5 cursor-pointer"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">Your brand color for the dashboard.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Customer Support Number</label>
                  <input
                    type="text"
                    value={settings.supportPhonePrimary}
                    onChange={(e) => patchSetting({ supportPhonePrimary: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Primary number shown on the captive portal.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Second Support Number (Optional)</label>
                  <input
                    type="text"
                    value={settings.supportPhoneSecondary}
                    onChange={(e) => patchSetting({ supportPhoneSecondary: e.target.value })}
                    placeholder="+256700000000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Additional number shown on the captive portal.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Support Number</label>
                  <input
                    type="text"
                    value={settings.whatsappSupportPhone}
                    onChange={(e) => patchSetting({ whatsappSupportPhone: e.target.value })}
                    placeholder="+256700000000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Customers can tap this to start a WhatsApp chat.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Your Customer Support Email</label>
                  <input
                    type="email"
                    value={settings.supportEmail}
                    onChange={(e) => patchSetting({ supportEmail: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Your customers can email this address for support.</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">PPPoE Subscription Portal</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={pppoePortalUrl}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('pppoe-portal', pppoePortalUrl)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedId === 'pppoe-portal' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Share this link with PPPoE customers to self-renew their subscriptions.
                </p>
              </div>
            </div>
          )}

          {/* ================================================================
              2. HOTSPOT SETTINGS
          ================================================================ */}
          {subTab === 'hotspot' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Hotspot Settings</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Configure your hotspot voucher, reconnect, and pruning rules</p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Customer ID Prefix <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={settings.customerIdPrefix}
                      onChange={(e) => patchSetting({ customerIdPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Prefix for customer IDs (e.g., MK001, MK002). Letters and numbers only.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mobile Money Voucher Code Length <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={settings.mobileMoneyVoucherLength}
                      onChange={(e) => patchSetting({ mobileMoneyVoucherLength: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value={8}>8 characters</option>
                      <option value={9}>9 characters</option>
                      <option value={10}>10 characters</option>
                      <option value={12}>12 characters</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">Mobile money vouchers use at least 8 characters.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Printed Vouchers: Default Length <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={settings.printedVoucherLength}
                      onChange={(e) => patchSetting({ printedVoucherLength: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value={5}>5 characters</option>
                      <option value={6}>6 characters</option>
                      <option value={8}>8 characters</option>
                      <option value={10}>10 characters</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">Default for Create Voucher and Generate Voucher Sheet.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Printed Vouchers: Default Format <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={settings.printedVoucherFormat}
                      onChange={(e) =>
                        patchSetting({ printedVoucherFormat: e.target.value as TenantSettings['printedVoucherFormat'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Alphanumeric (A-Z, 0-9)">Alphanumeric (A-Z, 0-9)</option>
                      <option value="Numeric (0-9)">Numeric (0-9)</option>
                      <option value="Readable Uppercase">Readable Uppercase</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">Default format for manually generated vouchers.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Voucher Generation Style <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={settings.voucherGenerationStyle}
                      onChange={(e) =>
                        patchSetting({ voucherGenerationStyle: e.target.value as TenantSettings['voucherGenerationStyle'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Voucher Studio (new) — pick a print design">Voucher Studio (new) — pick a print design</option>
                      <option value="Classic Thermal Roll">Classic Thermal Roll</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Choose which Generate Vouchers screen your team uses. Batches stay reprintable.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Voucher Code Prefix</label>
                    <input
                      type="text"
                      maxLength={3}
                      value={settings.voucherCodePrefix}
                      onChange={(e) => patchSetting({ voucherCodePrefix: e.target.value.toUpperCase() })}
                      placeholder="e.g., A"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Optional 1 letter prefix added to all voucher codes (e.g., A → A3K7N).</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Prune Inactive Users After</label>
                    <select
                      value={settings.pruneInactiveDays}
                      onChange={(e) => patchSetting({ pruneInactiveDays: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value={0}>Never</option>
                      <option value={7}>7 days</option>
                      <option value={14}>14 days</option>
                      <option value={30}>30 days</option>
                      <option value={60}>60 days</option>
                      <option value={90}>90 days</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">Automatically delete hotspot users inactive for the specified days.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Auto-Reconnect Method</label>
                    <select
                      value={settings.autoReconnectMethod}
                      onChange={(e) =>
                        patchSetting({ autoReconnectMethod: e.target.value as TenantSettings['autoReconnectMethod'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="MAC-Cookie (Recommended)">MAC-Cookie (Recommended)</option>
                      <option value="IP Binding">IP Binding</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      MAC-Cookie keeps users visible in Active tab with auto-reconnect.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Device Remember Duration</label>
                    <select
                      value={settings.deviceRememberDays}
                      onChange={(e) => patchSetting({ deviceRememberDays: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value={7}>7 days</option>
                      <option value={14}>14 days</option>
                      <option value={30}>30 days (Recommended)</option>
                      <option value={60}>60 days</option>
                      <option value={90}>90 days</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      How long MikroTik remembers a device before asking for the voucher again.
                    </p>
                  </div>
                </div>

                {renderSwitch(
                  'Extend gateway fee to customers',
                  settings.extendGatewayFeeToCustomers,
                  (v) => patchSetting({ extendGatewayFeeToCustomers: v }),
                  'Customers pay the package price plus the payment gateway fee, allowing you to receive the full package price. Sales reports continue to show the package price.',
                )}
              </div>

              {/* Agent Settings collapsible card */}
              {renderCollapsibleCard(
                'agentSettings',
                <Users className="h-4 w-4" />,
                'Agent Settings',
                'Configure agent portal access, voucher visibility, and agent voucher reselling in one place.',
                <div className="space-y-4">
                  {renderSwitch(
                    'Enable Agent Portal',
                    settings.enableAgentPortal,
                    (v) => patchSetting({ enableAgentPortal: v }),
                    'When enabled, agents with a PIN can log in at /agent to view their performance dashboard.',
                  )}
                  {renderSwitch(
                    'Enable Agent Reselling',
                    settings.enableAgentReselling,
                    (v) => patchSetting({ enableAgentReselling: v }),
                    'When enabled, agents see a "Buy Vouchers" page in their portal where they can purchase vouchers using mobile money.',
                  )}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3">
                    {renderSwitch(
                      'Sell Vouchers by SMS',
                      settings.sellVouchersBySms,
                      (v) => patchSetting({ sellVouchersBySms: v }),
                      'Allow verified agents to request and vend hotspot voucher codes by sending an SMS command.',
                    )}
                    {settings.sellVouchersBySms && (
                      <div className="max-w-xs pl-1">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">SMS Keyword Prefix</label>
                        <input
                          type="text"
                          value={settings.smsVoucherKeyword || 'BUY'}
                          onChange={(e) => patchSetting({ smsVoucherKeyword: e.target.value.toUpperCase() })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                        />
                      </div>
                    )}
                  </div>
                </div>,
              )}

              {/* PPPoE Self-Registration */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <Radio className="h-4 w-4 mt-0.5 text-teal-600 shrink-0" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">PPPoE Self-Registration</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Allow potential customers to register online for PPPoE internet service. You will review and activate them manually.
                    </p>
                  </div>
                </div>
                {renderSwitch(
                  'Enable Self-Registration',
                  settings.enablePppoeSelfRegistration,
                  (v) => patchSetting({ enablePppoeSelfRegistration: v }),
                  'When enabled, a public registration page is available at /pppoe/register on your domain.',
                )}
              </div>

              {/* Tethering Protection collapsible card */}
              {renderCollapsibleCard(
                'tethering',
                <Shield className="h-4 w-4" />,
                'Tethering Protection',
                'Prevent users from sharing their WiFi connection via mobile hotspot.',
                <div className="space-y-4">
                  {renderSwitch(
                    'Block Tethering/Hotspot Sharing',
                    settings.blockTethering,
                    (v) => patchSetting({ blockTethering: v }),
                    'Detect and block devices that are sharing their internet connection via mobile hotspot.',
                  )}
                  <div className="max-w-md">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Action When Detected</label>
                    <select
                      value={settings.tetheringAction}
                      onChange={(e) =>
                        patchSetting({ tetheringAction: e.target.value as TenantSettings['tetheringAction'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Block Connection">Block Connection</option>
                      <option value="Log Only">Log Activity Only</option>
                      <option value="Throttle Speed">Throttle Speed (256 kbps)</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Choose whether to block tethered devices, throttle TTL=63 traffic, or just log the activity.
                    </p>
                  </div>
                </div>,
              )}
            </div>
          )}

          {/* ================================================================
              3. CAPTIVE PORTAL SETTINGS
          ================================================================ */}
          {subTab === 'portal' && (
            <div className="space-y-6">
              {/* Portal Design */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Portal Design</h2>
                    <p className="text-xs text-slate-500">
                      Adjust the branding and appearance of your customer login page. Scroll down to choose a captive portal template.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenCaptivePortal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <span>Preview Live Captive Portal</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Primary colour override</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Template default"
                        value={settings.portalPrimaryColor}
                        onChange={(e) => patchSetting({ portalPrimaryColor: e.target.value })}
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                      />
                      <input
                        type="color"
                        value={settings.portalPrimaryColor || '#009b86'}
                        onChange={(e) => patchSetting({ portalPrimaryColor: e.target.value })}
                        className="h-9 w-9 rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">Leave empty to use the selected template colour.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Secondary colour override</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Template default"
                        value={settings.portalSecondaryColor}
                        onChange={(e) => patchSetting({ portalSecondaryColor: e.target.value })}
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                      />
                      <input
                        type="color"
                        value={settings.portalSecondaryColor || '#0f172a'}
                        onChange={(e) => patchSetting({ portalSecondaryColor: e.target.value })}
                        className="h-9 w-9 rounded border border-slate-300 p-0.5 cursor-pointer"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">Leave empty to use the selected template colour.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Logo size</label>
                    <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden">
                      <input
                        type="number"
                        min={40}
                        max={120}
                        placeholder="Auto"
                        value={settings.portalLogoSizePx ?? ''}
                        onChange={(e) =>
                          patchSetting({
                            portalLogoSizePx: e.target.value ? Math.min(120, Math.max(40, Number(e.target.value))) : null,
                          })
                        }
                        className="flex-1 px-3 py-2 font-mono text-sm focus:outline-none"
                      />
                      <span className="bg-slate-50 px-3 py-2 text-xs text-slate-500 border-l border-slate-200">px</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">Leave empty to use the template default. Range 40–120px.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Portal font</label>
                    <select
                      value={settings.portalFont}
                      onChange={(e) => patchSetting({ portalFont: e.target.value as TenantSettings['portalFont'] })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Work Sans">Work Sans</option>
                      <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                      <option value="DM Sans">DM Sans</option>
                      <option value="Inter">Inter</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Portal language</label>
                    <select
                      value={settings.portalLanguage}
                      onChange={(e) => patchSetting({ portalLanguage: e.target.value as TenantSettings['portalLanguage'] })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="English">English</option>
                      <option value="Luganda">Luganda</option>
                      <option value="Swahili">Swahili</option>
                      <option value="Runyankole">Runyankole</option>
                    </select>
                  </div>
                </div>

                {/* Portal background upload */}
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-700">Portal background</label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div
                      onClick={() => bgInputRef.current?.click()}
                      className="flex-1 flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 cursor-pointer hover:border-teal-500 hover:bg-teal-50/30 transition-colors"
                    >
                      {settings.portalBackgroundDataUrl ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={settings.portalBackgroundDataUrl}
                            alt="Portal background"
                            className="h-10 w-16 rounded object-cover border border-slate-200"
                          />
                          <span className="text-xs font-semibold text-slate-900">Background uploaded · Click to change</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Upload className="h-4 w-4 text-slate-400" />
                          <span>
                            Drag &amp; Drop your files or <span className="font-semibold text-teal-700">Browse</span>
                          </span>
                        </div>
                      )}
                      <input
                        ref={bgInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) =>
                          handleFileUpload(e.target.files?.[0], 500, (dataUrl) =>
                            patchSetting({ portalBackgroundDataUrl: dataUrl }, 'Portal background updated'),
                          )
                        }
                      />
                    </div>
                    {settings.portalBackgroundDataUrl && (
                      <button
                        type="button"
                        onClick={() => patchSetting({ portalBackgroundDataUrl: null }, 'Background cleared')}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Optional JPG or PNG, maximum 500 KB. Keep it light for fast portal loading.
                  </p>
                </div>
              </div>

              {/* Customer Experience */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Customer Experience</h2>
                  <p className="text-xs text-slate-500">Control what customers can see and do on the captive portal.</p>
                </div>

                {/* Verified ISP attribution box */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Verified ISP attribution</div>
                      <div className="text-[11px] text-slate-500">
                        Show &ldquo;Powered by&rdquo; your verified ISP on the login page, next to the Mukleinifi footer.
                      </div>
                    </div>
                    {settings.ispVerificationStatus === 'Verified' ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                        <Check className="h-3 w-3" />
                        <span>Verified Operator</span>
                      </span>
                    ) : settings.ispVerificationStatus === 'Pending' ? (
                      <button
                        type="button"
                        onClick={() =>
                          patchSetting(
                            { ispVerificationStatus: 'Verified', showVerifiedAttribution: true },
                            'ISP attribution verified',
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
                      >
                        <span>Verification Pending · Approve Demo</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          patchSetting({ ispVerificationStatus: 'Pending' }, 'Verification requested')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Globe className="h-3.5 w-3.5 text-teal-600" />
                        <span>Request verification</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded bg-slate-200/80 px-2 py-0.5 font-medium text-slate-700">
                      <Shield className="h-3 w-3" />
                      <span>
                        {settings.ispVerificationStatus === 'Verified'
                          ? 'Verification approved'
                          : 'Verification required'}
                      </span>
                    </span>
                    <span>
                      {settings.ispVerificationStatus === 'Verified'
                        ? 'Your verified ISP badge is ready to appear on the portal.'
                        : 'Nothing shows on your portal until Mukleinifi verifies your ISP agreement or operator licence.'}
                    </span>
                  </div>

                  {renderSwitch(
                    'Show verified attribution',
                    Boolean(settings.showVerifiedAttribution),
                    (v) => patchSetting({ showVerifiedAttribution: v }),
                    settings.ispVerificationStatus === 'Verified'
                      ? 'Displays your verified ISP badge beside the portal footer.'
                      : 'Locked until your verification is approved and active.',
                    settings.ispVerificationStatus !== 'Verified',
                  )}
                </div>

                {/* 9 Experience toggles */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {renderSwitch('Show Check Usage button', settings.showCheckUsageButton, (v) =>
                    patchSetting({ showCheckUsageButton: v }),
                  )}
                  {renderSwitch('Show packages', settings.showPackages, (v) =>
                    patchSetting({ showPackages: v }),
                  )}
                  {renderSwitch('Allow online purchases', settings.allowOnlinePurchases, (v) =>
                    patchSetting({ allowOnlinePurchases: v }),
                  )}
                  {renderSwitch(
                    'Show "Find your voucher" button',
                    settings.showFindVoucherButton,
                    (v) => patchSetting({ showFindVoucherButton: v }),
                    'Turning this off only hides the button; customers can still log in with their voucher code.',
                  )}
                  {renderSwitch('Show package device limits', settings.showDeviceLimits, (v) =>
                    patchSetting({ showDeviceLimits: v }),
                  )}
                  {renderSwitch(
                    'Show package time',
                    settings.showPackageTime,
                    (v) => patchSetting({ showPackageTime: v }),
                    'Prints how long each package lasts under its name, e.g. "1 Hour".',
                  )}
                  {renderSwitch('Show device MAC', settings.showDeviceMac, (v) =>
                    patchSetting({ showDeviceMac: v }),
                  )}
                  {renderSwitch('Buy for TV or another device', settings.buyForOtherDevice, (v) =>
                    patchSetting({ buyForOtherDevice: v }),
                  )}
                  {renderSwitch('Show feedback button', settings.showFeedbackButton, (v) =>
                    patchSetting({ showFeedbackButton: v }),
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Redirect URL after login</label>
                    <input
                      type="url"
                      value={settings.redirectUrlAfterLogin}
                      onChange={(e) => patchSetting({ redirectUrlAfterLogin: e.target.value })}
                      placeholder="https://www.google.com"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Phone collection on voucher activation <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={settings.phoneCollectionMode}
                      onChange={(e) =>
                        patchSetting({ phoneCollectionMode: e.target.value as TenantSettings['phoneCollectionMode'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Off">Off</option>
                      <option value="Optional">Optional</option>
                      <option value="Required">Required</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Physical voucher location</label>
                  <textarea
                    rows={3}
                    value={settings.physicalVoucherLocations}
                    onChange={(e) => patchSetting({ physicalVoucherLocations: e.target.value })}
                    placeholder={'e.g.\nMain shop, Kireka trading centre\nNear the stage, opposite Shell'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Put one location per line (press Enter between them): the portal shows each on its own row, and folds more than 3 behind a &ldquo;+&rdquo; button. Leave empty to hide this on the portal.
                  </p>
                </div>
              </div>

              {/* Advertisements collapsible card */}
              {renderCollapsibleCard(
                'ads',
                <Megaphone className="h-4 w-4" />,
                'Advertisements',
                'Control advertising shown on the captive portal.',
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {renderSwitch('Enable advertisements', settings.enableAdvertisements, (v) =>
                      patchSetting({ enableAdvertisements: v }),
                    )}
                    {renderSwitch('Autoplay videos', settings.autoplayVideos, (v) =>
                      patchSetting({ autoplayVideos: v }),
                    )}
                    {renderSwitch('Loop advertisements', settings.loopAdvertisements, (v) =>
                      patchSetting({ loopAdvertisements: v }),
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Image display duration</label>
                      <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden">
                        <input
                          type="number"
                          min={2}
                          value={settings.adImageDurationSec}
                          onChange={(e) => patchSetting({ adImageDurationSec: Number(e.target.value) || 10 })}
                          className="flex-1 px-3 py-2 font-mono text-sm focus:outline-none"
                        />
                        <span className="bg-slate-50 px-3 py-2 text-xs text-slate-500 border-l border-slate-200">seconds</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Maximum image size</label>
                      <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden">
                        <input
                          type="number"
                          min={1}
                          value={settings.adMaxImageMb}
                          onChange={(e) => patchSetting({ adMaxImageMb: Number(e.target.value) || 5 })}
                          className="flex-1 px-3 py-2 font-mono text-sm focus:outline-none"
                        />
                        <span className="bg-slate-50 px-3 py-2 text-xs text-slate-500 border-l border-slate-200">MB</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Maximum video size</label>
                      <div className="flex items-center rounded-lg border border-slate-300 overflow-hidden">
                        <input
                          type="number"
                          min={1}
                          value={settings.adMaxVideoMb}
                          onChange={(e) => patchSetting({ adMaxVideoMb: Number(e.target.value) || 30 })}
                          className="flex-1 px-3 py-2 font-mono text-sm focus:outline-none"
                        />
                        <span className="bg-slate-50 px-3 py-2 text-xs text-slate-500 border-l border-slate-200">MB</span>
                      </div>
                    </div>
                  </div>
                </div>,
              )}

              {/* Free Trial collapsible card */}
              {renderCollapsibleCard(
                'freeTrial',
                <Gift className="h-4 w-4" />,
                'Free Trial',
                'Configure the captive portal free-trial experience and limits.',
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {renderSwitch('Enable free trial', settings.enableFreeTrial, (v) =>
                      patchSetting({ enableFreeTrial: v }),
                    )}
                    {renderSwitch('Show when packages are hidden', settings.showTrialWhenPackagesHidden, (v) =>
                      patchSetting({ showTrialWhenPackagesHidden: v }),
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Button text</label>
                      <input
                        type="text"
                        value={settings.freeTrialButtonText}
                        onChange={(e) => patchSetting({ freeTrialButtonText: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Trials per device</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={settings.trialsPerDevice}
                        onChange={(e) => patchSetting({ trialsPerDevice: Number(e.target.value) || 1 })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Free trial mode</label>
                      <select
                        value={settings.freeTrialMode}
                        onChange={(e) => patchSetting({ freeTrialMode: e.target.value as TenantSettings['freeTrialMode'] })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="One click">One click</option>
                        <option value="OTP SMS">OTP SMS</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Button position</label>
                      <select
                        value={settings.freeTrialPosition}
                        onChange={(e) =>
                          patchSetting({ freeTrialPosition: e.target.value as TenantSettings['freeTrialPosition'] })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="Bottom">Bottom</option>
                        <option value="Top">Top</option>
                        <option value="Both">Both</option>
                      </select>
                    </div>
                  </div>
                  {renderSwitch('Allow trial again after a cooldown', settings.allowTrialCooldown, (v) =>
                    patchSetting({ allowTrialCooldown: v }),
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Permanent-block message</label>
                    <textarea
                      rows={2}
                      value={settings.permanentBlockMessage}
                      onChange={(e) => patchSetting({ permanentBlockMessage: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>,
              )}

              {/* Template Gallery */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Template Gallery</h2>
                  <p className="text-xs text-slate-500">Choose a fixed, tested design for your customer login page.</p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {PORTAL_TEMPLATES.map((tpl) => {
                    const selected = settings.portalTemplate === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`rounded-xl border p-3 transition-all ${
                          selected ? 'border-teal-600 ring-2 ring-teal-500/20 bg-teal-50/20' : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {/* Miniature Captive Portal Preview */}
                        <div className={`relative rounded-lg p-2.5 ${tpl.bodyBg} border border-slate-200/50`}>
                          {selected && (
                            <span className="absolute left-2 top-2 z-10 inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-white shadow-xs">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setPreviewTemplateId(tpl.id)}
                            title="Preview full template"
                            className="absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-slate-900"
                          >
                            <Maximize2 className="h-2.5 w-2.5" />
                            <span>Preview</span>
                          </button>

                          <div
                            onClick={() => patchSetting({ portalTemplate: tpl.id }, `Applied ${tpl.name} template`)}
                            className="cursor-pointer rounded-md overflow-hidden shadow-xs"
                          >
                            <div className={`px-3 py-2.5 text-center ${tpl.headerBg}`}>
                              <div className="text-[11px] font-bold truncate">{settings.businessName || activeTenant.name}</div>
                              <div className="text-[9px] opacity-85">Connect to the internet</div>
                            </div>
                            <div className={`p-2.5 space-y-2 border-t ${tpl.cardBg}`}>
                              <div className="h-4 rounded border border-current/15 bg-current/5 px-1.5 flex items-center text-[8px] opacity-60">
                                Enter voucher code
                              </div>
                              <div className={`h-4 rounded text-center text-[8px] font-semibold flex items-center justify-center ${tpl.accentBg}`}>
                                Connect
                              </div>
                              <div className="space-y-1 pt-0.5">
                                <div className="flex items-center justify-between text-[8px]">
                                  <span>Daily</span>
                                  <span className="font-semibold">UGX 1,000</span>
                                </div>
                                <div className="flex items-center justify-between text-[8px]">
                                  <span>1 Week</span>
                                  <span className="font-semibold">UGX 6,000</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => patchSetting({ portalTemplate: tpl.id }, `Applied ${tpl.name} template`)}
                          className="mt-2.5 w-full text-left"
                        >
                          <div className="text-xs font-semibold text-slate-900">{tpl.name}</div>
                          <div className={`mt-0.5 text-[11px] text-slate-500`}>{tpl.desc}</div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              4. DOMAIN
          ================================================================ */}
          {subTab === 'domain' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-start gap-2.5">
                <Globe className="h-4 w-4 mt-0.5 text-teal-600 shrink-0" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Mukleinifi Address</h2>
                  <p className="text-xs text-slate-500">
                    Choose the web address customers use for your WiFi portal and self-service pages.
                  </p>
                </div>
              </div>

              <div className="max-w-xl space-y-3">
                <label className="block text-xs font-medium text-slate-700">Your Mukleinifi Address</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={portalDomainUrl}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('domain-url', portalDomainUrl)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedId === 'domain-url' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Share this address with your customers. It is used for your WiFi portal and self-service pages.
                </p>

                {!editingDomain ? (
                  <button
                    type="button"
                    onClick={() => setEditingDomain(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Change address</span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <label className="block text-xs font-medium text-slate-700">New Subdomain Slug</label>
                    <div className="flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                      <span className="bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500 border-r border-slate-200">
                        https://
                      </span>
                      <input
                        type="text"
                        value={domainDraft}
                        onChange={(e) => setDomainDraft(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                        className="flex-1 px-3 py-2 font-mono text-sm focus:outline-none"
                      />
                      <span className="bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500 border-l border-slate-200">
                        .mukleinifi.ug
                      </span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDomainDraft(settings.portalDomainSlug || activeTenant.slug);
                          setEditingDomain(false);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          patchSetting({ portalDomainSlug: domainDraft || activeTenant.slug }, 'Portal address updated');
                          setEditingDomain(false);
                        }}
                        className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        Save address
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              5. LOYALTY PROGRAMME
          ================================================================ */}
          {subTab === 'loyalty' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Customer Internet Points</h2>
                <p className="text-xs text-slate-500">
                  Customers earn points from qualifying internet purchases and use them only for complete internet packages.
                </p>
              </div>
              <div className="space-y-3 max-w-2xl">
                {renderSwitch('Enable Loyalty Programme', settings.enableLoyaltyProgramme, (v) =>
                  patchSetting({ enableLoyaltyProgramme: v }),
                )}
                {renderSwitch(
                  'Require PIN to check points',
                  settings.requirePinCheckPoints,
                  (v) => patchSetting({ requirePinCheckPoints: v }),
                  'When off, anyone who knows a hotspot customer’s phone number can see their points balance.',
                )}
                {renderSwitch(
                  'Require PIN to redeem hotspot rewards',
                  settings.requirePinRedeemRewards,
                  (v) => patchSetting({ requirePinRedeemRewards: v }),
                  'When off, someone who enters a customer’s phone number on the hotspot can spend that customer’s points and receive a voucher. Account details and PPPoE rewards are unchanged.',
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              6. SMS GATEWAY
          ================================================================ */}
          {subTab === 'sms' && (
            <div className="space-y-6">
              {/* UgaText Credentials Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">UgaText</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">UgaText account email or ID</label>
                    <input
                      type="text"
                      value={settings.ugatextAccount}
                      onChange={(e) => patchSetting({ ugatextAccount: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Use the same account reference for every API key on one UgaText account. Leave blank to keep it.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Approved sender ID</label>
                    <input
                      type="text"
                      value={settings.ugatextSenderId}
                      onChange={(e) => patchSetting({ ugatextSenderId: e.target.value })}
                      placeholder="UGATEXT"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Use UGATEXT unless your custom sender is approved. Tanzania uses UGATEXT.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Client ID</label>
                    <input
                      type="text"
                      value={settings.ugatextClientId || ''}
                      onChange={(e) => patchSetting({ ugatextClientId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Leave blank to keep the saved credential.</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Client Secret</label>
                    <input
                      type="password"
                      value={settings.ugatextClientSecret || ''}
                      onChange={(e) => patchSetting({ ugatextClientSecret: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Leave blank to keep the saved credential.</p>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Account webhook signing secret</label>
                    <input
                      type="password"
                      value={settings.ugatextWebhookSecret || ''}
                      onChange={(e) => patchSetting({ ugatextWebhookSecret: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Leave blank to keep the saved secret. Existing UgaText webhooks share this account secret.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="font-semibold text-slate-900">Delivery callback URL</div>
                  <div className="mt-1 font-mono text-slate-700">
                    {settings.ugatextCredentialsSaved
                      ? `https://api.mukleinifi.ug/v1/webhooks/ugatext/${activeTenant.id}`
                      : 'Save credentials first.'}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Add this URL in UgaText API &amp; Webhooks, select SMS delivery events, then save the account signing secret here.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => patchSetting({ ugatextCredentialsSaved: true }, 'UgaText credentials saved')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Save credentials</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setUgatextTestResult(
                        settings.ugatextAccount || settings.ugatextClientId
                          ? 'UgaText API reachable · Sender ID ready'
                          : 'Enter UgaText Account ID & Client ID first',
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Radio className="h-3.5 w-3.5 text-teal-600" />
                    <span>Check connection</span>
                  </button>
                  {ugatextTestResult && (
                    <span className="text-xs font-medium text-teal-700">{ugatextTestResult}</span>
                  )}
                </div>
              </div>

              {/* SMS Gateway Configuration */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">SMS Gateway Configuration</h2>
                  <p className="text-xs text-slate-500">Configure SMS gateway for sending notifications to customers.</p>
                </div>

                <div className="max-w-xl space-y-4">
                  {renderSwitch(
                    'Enable SMS Notifications',
                    settings.smsEnabled,
                    (v) => patchSetting({ smsEnabled: v }),
                    'Enable sending SMS notifications to customers',
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">SMS Gateway</label>
                    <select
                      value={settings.smsGateway}
                      onChange={(e) => patchSetting({ smsGateway: e.target.value as TenantSettings['smsGateway'] })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="Mambo SMS (Uganda)">Mambo SMS (Uganda)</option>
                      <option value="JulySMS">JulySMS</option>
                      <option value="UgaText">UgaText</option>
                      <option value="Africa's Talking">Africa&apos;s Talking</option>
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      JulySMS is the recommended gateway for Uganda. Africa&apos;s Talking supports 25+ African countries.
                    </p>
                  </div>
                </div>
              </div>

              {/* Mambo SMS Settings */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Mambo SMS Settings</h2>
                  <p className="text-xs text-slate-500">
                    Configure Mambo SMS credentials for Uganda-based SMS delivery (Airtel, MTN &amp; UTL).
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
                  <div className="font-semibold text-slate-900">How to get your API Key</div>
                  <ol className="list-decimal list-inside space-y-0.5 text-slate-600">
                    <li>Create a Mambo SMS account</li>
                    <li>Log in to your Mambo SMS dashboard</li>
                    <li>Go to API Settings (sidebar on desktop, hamburger menu on mobile)</li>
                    <li>Click Generate API Key and copy it below. This key is used for both sending SMS and checking balance.</li>
                  </ol>
                </div>

                <div className="max-w-xl space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      API Key <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showMamboKey ? 'text' : 'password'}
                        value={settings.mamboApiKey || ''}
                        onChange={(e) => patchSetting({ mamboApiKey: e.target.value })}
                        placeholder="Paste the API key generated from your Mambo SMS dashboard"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-10 font-mono text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowMamboKey((p) => !p)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                      >
                        {showMamboKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Sender ID</label>
                    <input
                      type="text"
                      maxLength={11}
                      value={settings.mamboSenderId}
                      onChange={(e) => patchSetting({ mamboSenderId: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Optional — any word or registered Sender ID (max 11 chars). If left empty, your company name will be used.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => patchSetting({ mamboSenderId: settings.mamboSenderId }, 'Mambo SMS settings saved')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Save Settings</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              7. WHATSAPP
          ================================================================ */}
          {subTab === 'whatsapp' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">WhatsApp Configuration</h2>
                <p className="text-xs text-slate-500">Configure WhatsApp messaging for customer notifications.</p>
              </div>
              <div className="max-w-xl space-y-4">
                {renderSwitch(
                  'Enable WhatsApp Notifications',
                  settings.whatsappEnabled,
                  (v) => patchSetting({ whatsappEnabled: v }),
                  'Enable sending notifications via WhatsApp.',
                )}
                {settings.whatsappEnabled && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp Sender Line</label>
                    <input
                      type="text"
                      value={settings.whatsappSupportPhone}
                      onChange={(e) => patchSetting({ whatsappSupportPhone: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Used for PPPoE renewal reminders, voucher delivery receipts, and customer support routing.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              8. NOTIFICATIONS
          ================================================================ */}
          {subTab === 'notifications' && (
            <div className="space-y-4">
              {renderCollapsibleCard(
                'notifMikrotik',
                <Wifi className="h-4 w-4" />,
                'MikroTik Status Notifications',
                'Notifications for MikroTik status changes.',
                renderSwitch(
                  'Enable MikroTik Status Notifications',
                  settings.notifyMikrotikStatus,
                  (v) => patchSetting({ notifyMikrotikStatus: v }),
                  'Get notified when a MikroTik router goes offline or comes back online.',
                ),
              )}

              {renderCollapsibleCard(
                'notifPulse',
                <Bell className="h-4 w-4" />,
                'Business Pulse',
                'Owner alerts when sales are completed. These messages go to your team, not customers.',
                renderSwitch(
                  'Enable Business Pulse',
                  settings.enableBusinessPulse,
                  (v) => patchSetting({ enableBusinessPulse: v }),
                  'Send short sales alerts to owner/admin contacts after successful payments.',
                ),
              )}

              {renderCollapsibleCard(
                'notifVoucher',
                <MessageSquare className="h-4 w-4" />,
                'Voucher and Payment Notifications',
                'Control voucher delivery and the optional payment receipt sent after successful hotspot payments.',
                <div className="space-y-4">
                  {renderSwitch(
                    'Send voucher code by SMS',
                    settings.sendVoucherBySms,
                    (v) => patchSetting({ sendVoucherBySms: v }),
                    'Controls SMS delivery of voucher codes/login credentials after successful payment.',
                  )}
                  {renderSwitch(
                    'Send hotspot credentials message',
                    settings.sendCredentialsMessage,
                    (v) => patchSetting({ sendCredentialsMessage: v }),
                    'Controls hotspot credential messages after online login.',
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Hotspot voucher/credentials message</label>
                    <textarea
                      rows={4}
                      value={settings.credentialsTemplate}
                      onChange={(e) => patchSetting({ credentialsTemplate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Variables: @password, @package_name, @validity, @company_name, @expiry_date, @support_number, @portal_url, @amount
                    </p>
                  </div>
                  {renderSwitch(
                    'Send separate payment receipt SMS',
                    settings.sendSeparateReceiptSms,
                    (v) => patchSetting({ sendSeparateReceiptSms: v }),
                    'Sends a short payment receipt SMS in addition to the voucher/credentials message.',
                  )}
                </div>,
              )}

              {renderCollapsibleCard(
                'notifExpiry',
                <Bell className="h-4 w-4" />,
                'Expiry Notifications',
                'SMS sent when a user package has expired.',
                <div className="space-y-4">
                  {renderSwitch(
                    'Send expiry notifications to hotspot users',
                    settings.sendExpiryNotifications,
                    (v) => patchSetting({ sendExpiryNotifications: v }),
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Hotspot expiry notification</label>
                    <textarea
                      rows={4}
                      value={settings.expiryTemplate}
                      onChange={(e) => patchSetting({ expiryTemplate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Variables: @username, @package_name, @company_name, @expiry_date, @support_number, @portal_url
                    </p>
                  </div>
                </div>,
              )}

              {renderCollapsibleCard(
                'notifReminder',
                <Bell className="h-4 w-4" />,
                'Expiry Reminder Notifications',
                'SMS sent before a user package expires.',
                <div className="space-y-4">
                  {renderSwitch(
                    'Send expiry reminder notifications to hotspot users',
                    settings.sendExpiryReminder,
                    (v) => patchSetting({ sendExpiryReminder: v }),
                    'Send SMS reminder before package expires.',
                  )}
                  <div className="max-w-xs">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Send reminder before expiry</label>
                    <select
                      value={settings.expiryReminderLead}
                      onChange={(e) =>
                        patchSetting({ expiryReminderLead: e.target.value as TenantSettings['expiryReminderLead'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="15 minutes before">15 minutes before</option>
                      <option value="30 minutes before">30 minutes before</option>
                      <option value="1 hour before">1 hour before</option>
                      <option value="3 hours before">3 hours before</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Expiry reminder SMS</label>
                    <textarea
                      rows={5}
                      value={settings.expiryReminderTemplate}
                      onChange={(e) => patchSetting({ expiryReminderTemplate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Variables: @username, @package_name, @company_name, @expiry_date, @hours_left, @support_number, @portal_url
                    </p>
                  </div>
                </div>,
              )}

              {renderCollapsibleCard(
                'notifPppoe',
                <Radio className="h-4 w-4" />,
                'PPPoE Expiry Notifications',
                'Notifications for PPPoE customers (separate from hotspot users). Routed via the channel configured in WhatsApp/SMS Settings.',
                <div className="space-y-4">
                  {renderSwitch(
                    'Send reminder before PPPoE subscription expires',
                    settings.sendPppoeReminder,
                    (v) => patchSetting({ sendPppoeReminder: v }),
                  )}
                  <div className="max-w-xs">
                    <label className="block text-xs font-medium text-slate-700 mb-1">Send PPPoE reminder before expiry</label>
                    <select
                      value={settings.pppoeReminderLead}
                      onChange={(e) =>
                        patchSetting({ pppoeReminderLead: e.target.value as TenantSettings['pppoeReminderLead'] })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="12 hours before">12 hours before</option>
                      <option value="24 hours before">24 hours before</option>
                      <option value="48 hours before">48 hours before</option>
                      <option value="3 days before">3 days before</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">PPPoE expiry reminder message</label>
                    <textarea
                      rows={5}
                      value={settings.pppoeReminderTemplate || ''}
                      onChange={(e) => patchSetting({ pppoeReminderTemplate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Variables: @username, @package_name, @company_name, @expiry_date, @hours_left, @support_number, @renew_url
                    </p>
                  </div>
                  {renderSwitch(
                    'Send notification when PPPoE subscription expires',
                    settings.sendPppoeExpiry,
                    (v) => patchSetting({ sendPppoeExpiry: v }),
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">PPPoE expiry notification message</label>
                    <textarea
                      rows={4}
                      value={settings.pppoeExpiryTemplate || ''}
                      onChange={(e) => patchSetting({ pppoeExpiryTemplate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Variables: @username, @package_name, @company_name, @expiry_date, @support_number, @renew_url
                    </p>
                  </div>
                </div>,
              )}

              {renderCollapsibleCard(
                'notifOtp',
                <KeyRound className="h-4 w-4" />,
                'OTP Verification SMS',
                'SMS sent for free trial phone verification.',
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">OTP verification SMS</label>
                  <textarea
                    rows={4}
                    value={settings.otpSmsTemplate || ''}
                    onChange={(e) => patchSetting({ otpSmsTemplate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Variables: @company_name, @otp_code, @validity
                  </p>
                </div>,
              )}
            </div>
          )}

          {/* ================================================================
              9. SECURITY
          ================================================================ */}
          {subTab === 'security' && (
            <div className="space-y-6">
              {/* Two-Factor Authentication Policy */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Two-Factor Authentication Policy</h2>
                  <p className="text-xs text-slate-500">Configure 2FA requirements for your organization.</p>
                </div>
                <div className="space-y-3 max-w-2xl">
                  {renderSwitch(
                    'Enable 2FA',
                    settings.enable2FA,
                    (v) => patchSetting({ enable2FA: v }),
                    'Allow users to set up two-factor authentication.',
                  )}
                  {renderSwitch(
                    'Require 2FA for all users',
                    settings.require2FAForAll,
                    (v) => patchSetting({ require2FAForAll: v }),
                    'Force all users to set up 2FA before accessing the admin panel.',
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Trust Device Duration (days)</label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={settings.trustDeviceDays}
                      onChange={(e) => patchSetting({ trustDeviceDays: Number(e.target.value) || 30 })}
                      className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">How long a device stays trusted after 2FA verification.</p>
                  </div>
                </div>
              </div>

              {/* Approved Withdrawal Numbers */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="h-4 w-4 mt-0.5 text-teal-600 shrink-0" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Approved Withdrawal Numbers</h2>
                    <p className="text-xs text-slate-500">
                      Partner administrators can approve up to two mobile-money withdrawal numbers.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-medium text-slate-500">Approved numbers</div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">Primary</div>
                      <div className="font-mono text-xs text-slate-700">{maskPhone(settings.primaryWithdrawalPhone)}</div>
                      <div className="text-[11px] uppercase tracking-wide text-slate-500">
                        {settings.primaryWithdrawalName || activeTenant.ownerName}
                      </div>
                    </div>
                    <span className="rounded-md bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Active
                    </span>
                  </div>

                  {settings.backupWithdrawalPhone && (
                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                      <div>
                        <div className="text-xs font-semibold text-slate-900">Backup</div>
                        <div className="font-mono text-xs text-slate-700">{maskPhone(settings.backupWithdrawalPhone)}</div>
                        <div className="text-[11px] uppercase tracking-wide text-slate-500">
                          {settings.backupWithdrawalName || activeTenant.ownerName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => patchSetting({ backupWithdrawalPhone: '', backupWithdrawalName: '' }, 'Backup number removed')}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawalFormMode('backup');
                      setWithdrawalPhoneInput(settings.backupWithdrawalPhone || '+256 ');
                      setWithdrawalNameInput(settings.backupWithdrawalName || activeTenant.ownerName);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{settings.backupWithdrawalPhone ? 'Update Backup Number' : 'Add Backup Number'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawalFormMode('replace');
                      setWithdrawalPhoneInput(settings.primaryWithdrawalPhone);
                      setWithdrawalNameInput(settings.primaryWithdrawalName || activeTenant.ownerName);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Replace Number</span>
                  </button>
                </div>

                {withdrawalFormMode && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 max-w-xl">
                    <div className="text-xs font-semibold text-slate-900">
                      {withdrawalFormMode === 'backup' ? 'Approve Backup Mobile Money Number' : 'Replace Primary Withdrawal Number'}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        value={withdrawalPhoneInput}
                        onChange={(e) => setWithdrawalPhoneInput(e.target.value)}
                        placeholder="+256 772 ..."
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                      />
                      <input
                        type="text"
                        value={withdrawalNameInput}
                        onChange={(e) => setWithdrawalNameInput(e.target.value)}
                        placeholder="Registered account name"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setWithdrawalFormMode(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (withdrawalFormMode === 'backup') {
                            patchSetting(
                              {
                                backupWithdrawalPhone: withdrawalPhoneInput.trim(),
                                backupWithdrawalName: withdrawalNameInput.trim(),
                              },
                              'Backup withdrawal number saved',
                            );
                          } else {
                            patchSetting(
                              {
                                primaryWithdrawalPhone: withdrawalPhoneInput.trim(),
                                primaryWithdrawalName: withdrawalNameInput.trim(),
                              },
                              'Primary withdrawal number replaced',
                            );
                          }
                          setWithdrawalFormMode(null);
                        }}
                        className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Save Number
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bank Transfer Account */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start gap-2.5">
                  <Landmark className="h-4 w-4 mt-0.5 text-teal-600 shrink-0" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Bank Transfer Account</h2>
                    <p className="text-xs text-slate-500">
                      Save one verified bank destination for withdrawals. Bank transfers require administrator approval and may take up to 2 business days to be credited.
                    </p>
                  </div>
                </div>

                <div className="text-xs">
                  <div className="text-slate-500">Status</div>
                  {settings.bankAccountConfigured && settings.bankAccountLabel ? (
                    <div className="mt-1 font-semibold text-slate-900">{settings.bankAccountLabel}</div>
                  ) : (
                    <div className="mt-1 text-slate-600">No bank account has been set up.</div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowBankForm((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{settings.bankAccountConfigured ? 'Update Bank Account' : 'Set Up Bank Account'}</span>
                </button>

                {showBankForm && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 max-w-xl">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        value={bankNameInput}
                        onChange={(e) => setBankNameInput(e.target.value)}
                        placeholder="Bank name (e.g. Stanbic)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={bankAcctNoInput}
                        onChange={(e) => setBankAcctNoInput(e.target.value)}
                        placeholder="Account number"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                      />
                      <input
                        type="text"
                        value={bankAcctNameInput}
                        onChange={(e) => setBankAcctNameInput(e.target.value)}
                        placeholder="Account holder name"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBankForm(false)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!bankAcctNoInput.trim()) return;
                          const masked = `**** ${bankAcctNoInput.trim().slice(-4)}`;
                          patchSetting(
                            {
                              bankAccountConfigured: true,
                              bankName: bankNameInput.trim(),
                              bankAccountNumber: bankAcctNoInput.trim(),
                              bankAccountName: bankAcctNameInput.trim(),
                              bankAccountLabel: `${bankNameInput.trim()} · ${masked} (${bankAcctNameInput.trim()})`,
                            },
                            'Bank settlement account saved',
                          );
                          setShowBankForm(false);
                        }}
                        className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Save Bank Account
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Your Two-Factor Authentication */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Your Two-Factor Authentication</h2>
                  <p className="text-xs text-slate-500">Manage your personal 2FA settings.</p>
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-slate-500">Status</div>
                  <span
                    className={`inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                      settings.personal2FAEnabled
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {settings.personal2FAEnabled ? 'Enabled' : 'Not enabled'}
                  </span>
                </div>

                {settings.personal2FAEnabled ? (
                  <button
                    type="button"
                    onClick={() => patchSetting({ personal2FAEnabled: false }, 'Personal 2FA disabled')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Disable 2FA</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShow2faModal((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Enable 2FA</span>
                  </button>
                )}

                {show2faModal && !settings.personal2FAEnabled && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 max-w-md">
                    <div className="text-xs font-semibold text-slate-900">Set up Authenticator App</div>
                    <div className="text-[11px] text-slate-600">
                      Add secret key <span className="font-mono font-semibold text-slate-900">MUKL-2FA-{activeTenant.slug.slice(0, 4).toUpperCase()}-94XQ</span> to Google Authenticator or Authy, then confirm below.
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        placeholder="6-digit code"
                        className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          patchSetting({ personal2FAEnabled: true }, 'Personal 2FA enabled');
                          setTotpCode('');
                          setShow2faModal(false);
                        }}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Verify &amp; Activate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              10. SITES
          ================================================================ */}
          {subTab === 'sites' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Linked Sites</h2>
                <p className="text-xs text-slate-500">
                  Manage your linked hotspot sites. Switch between sites seamlessly without logging in again.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-xs font-medium text-slate-500">Current Site</div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">{activeTenant.name}</div>
                  <div className="font-mono text-xs text-slate-500">
                    {settings.portalDomainSlug || activeTenant.slug}.mukleinifi.ug
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-medium text-slate-500">Linked Sites</div>
                  {linkedTenants.length === 0 && sites.length <= 1 ? (
                    <div className="text-xs text-slate-500">
                      No linked sites yet. Link an existing site or add a new one.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {sites.map((s) => (
                        <div key={s.id} className="flex items-center justify-between px-4 py-3 text-xs">
                          <div className="flex items-center gap-2.5">
                            <MapPin className="h-3.5 w-3.5 text-teal-600" />
                            <div>
                              <div className="font-semibold text-slate-900">{s.name}</div>
                              <div className="text-slate-500">{s.location} · {s.portalTitle}</div>
                            </div>
                          </div>
                          <span className="font-mono text-slate-600">{s.supportPhone}</span>
                        </div>
                      ))}
                      {linkedTenants.map((lt) => (
                        <div key={lt.id} className="flex items-center justify-between px-4 py-3 text-xs bg-slate-50/50">
                          <div>
                            <div className="font-semibold text-slate-900">{lt.name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{lt.slug}.mukleinifi.ug</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => onSwitchTenant(lt.id, false)}
                              className="font-semibold text-teal-700 hover:underline"
                            >
                              Switch
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchSetting(
                                  { linkedSiteIds: (settings.linkedSiteIds || []).filter((id) => id !== lt.id) },
                                  'Site unlinked',
                                )
                              }
                              className="font-medium text-slate-500 hover:text-rose-600"
                            >
                              Unlink
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSiteModalMode((p) => (p === 'link' ? null : 'link'))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Link Existing Site</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSiteModalMode((p) => (p === 'new' ? null : 'new'))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add New Site</span>
                </button>
              </div>

              {siteModalMode === 'link' && (
                <form onSubmit={handleLinkExistingSite} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 max-w-md">
                  <div className="text-xs font-semibold text-slate-900">Link Existing Operator Site</div>
                  {linkableTenants.length === 0 ? (
                    <div className="text-xs text-slate-500">All available operator workspaces are already linked.</div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <select
                        value={linkTargetId}
                        onChange={(e) => setLinkTargetId(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">Select site to link...</option>
                        {linkableTenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.city})
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        Link
                      </button>
                    </div>
                  )}
                </form>
              )}

              {siteModalMode === 'new' && (
                <form onSubmit={handleAddSite} className="grid grid-cols-1 gap-3 sm:grid-cols-4 pt-3 border-t border-slate-100">
                  <input
                    type="text"
                    required
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    placeholder="New hotspot site name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={siteLocation}
                    onChange={(e) => setSiteLocation(e.target.value)}
                    placeholder="District / Address"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={sitePhone}
                    onChange={(e) => setSitePhone(e.target.value)}
                    placeholder="Support phone"
                    className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Site</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* Template Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <div className="text-xs font-bold text-slate-900">{previewTemplate.name} Preview</div>
                <div className="text-[11px] text-slate-500">{previewTemplate.desc}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplateId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className={`p-5 ${previewTemplate.bodyBg}`}>
              <div className="rounded-xl overflow-hidden shadow-md">
                <div className={`px-4 py-4 text-center ${previewTemplate.headerBg}`}>
                  <div className="text-sm font-bold">{settings.businessName || activeTenant.name}</div>
                  <div className="text-[11px] opacity-90">Connect to the internet</div>
                </div>
                <div className={`p-4 space-y-3 border-t ${previewTemplate.cardBg}`}>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-center opacity-70">
                    Have a voucher?
                  </div>
                  <div className="rounded-lg border border-current/20 px-3 py-2 text-xs opacity-60">
                    Enter voucher code
                  </div>
                  <div className={`rounded-lg py-2 text-center text-xs font-semibold ${previewTemplate.accentBg}`}>
                    Connect
                  </div>
                  <div className="space-y-1.5 pt-2 border-t border-current/10 text-xs">
                    <div className="flex items-center justify-between">
                      <span>Daily · 24h</span>
                      <span className="font-mono font-semibold">UGX 1,000</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Weekly · 7d</span>
                      <span className="font-mono font-semibold">UGX 6,000</span>
                    </div>
                  </div>
                  <div className="pt-2 text-center text-[10px] opacity-70">
                    Need help? Call {settings.supportPhonePrimary}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-3 bg-white">
              <button
                type="button"
                onClick={() => setPreviewTemplateId(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  patchSetting({ portalTemplate: previewTemplate.id }, `Applied ${previewTemplate.name} template`);
                  setPreviewTemplateId(null);
                }}
                className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Use This Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
