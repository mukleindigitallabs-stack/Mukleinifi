import React, { useMemo, useState } from 'react';
import { CheckCircle2, Gift, Megaphone, ShieldCheck, Smartphone, Star, Wifi } from 'lucide-react';
import type {
  ActiveSession,
  CustomerFeedback,
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  PaymentMethod,
  PaymentRecord,
  PortalAdvertisement,
  PortalTemplateId,
  Tenant,
  TenantSettings,
  Voucher,
} from '../types/mukleinifi';
import { formatDataSize, formatDateTime, formatUgx, formatValidity } from '../utils/formatters';

interface CaptivePortalViewProps {
  tenant: Tenant;
  settings: TenantSettings;
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  packages: InternetPackage[];
  vouchers: Voucher[];
  advertisements: PortalAdvertisement[];
  onVoucherLogin: (input: {
    tenantId: string;
    code: string;
    password?: string;
  }) => { ok: true; session: ActiveSession; pkg: InternetPackage; voucher: Voucher } | { ok: false; error: string };
  onPurchasePackage: (input: {
    tenantId: string;
    method: PaymentMethod;
    phone: string;
    customerName: string;
    packageId: string;
    siteId: string;
    routerId: string;
  }) => Promise<{ payment: PaymentRecord; voucherCode: string }>;
  onDisconnectSession: (sessionId: string) => void;
  onSubmitFeedback: (input: Omit<CustomerFeedback, 'id' | 'createdAt' | 'reviewed'>) => void;
}

const THEME_STYLES: Record<PortalTemplateId, { card: string; heading: string; sub: string; border: string }> = {
  default: { card: 'bg-white border-slate-200', heading: 'text-slate-900', sub: 'text-slate-500', border: 'border-slate-100' },
  dark: { card: 'bg-slate-900 border-slate-700 text-slate-100', heading: 'text-white', sub: 'text-slate-400', border: 'border-slate-800' },
  'midnight-gold': { card: 'bg-slate-950 border-amber-500/40 text-slate-100', heading: 'text-amber-300', sub: 'text-slate-400', border: 'border-slate-800' },
  'ocean-blue': { card: 'bg-sky-950 border-sky-500/40 text-white', heading: 'text-sky-100', sub: 'text-sky-300', border: 'border-sky-900' },
  sunset: { card: 'bg-rose-950 border-orange-400/40 text-white', heading: 'text-orange-200', sub: 'text-rose-200/80', border: 'border-rose-900' },
  forest: { card: 'bg-emerald-950 border-emerald-500/40 text-white', heading: 'text-emerald-100', sub: 'text-emerald-300', border: 'border-emerald-900' },
  'royal-purple': { card: 'bg-slate-950 border-violet-500/40 text-white', heading: 'text-violet-200', sub: 'text-slate-400', border: 'border-violet-900' },
  'ruby-rose': { card: 'bg-white border-rose-200 text-slate-900', heading: 'text-rose-950', sub: 'text-slate-500', border: 'border-rose-100' },
};

export const CaptivePortalView: React.FC<CaptivePortalViewProps> = ({
  tenant,
  settings,
  sites,
  routers,
  packages,
  vouchers,
  advertisements,
  onVoucherLogin,
  onPurchasePackage,
  onDisconnectSession,
  onSubmitFeedback,
}) => {
  const [selectedSiteId, setSelectedSiteId] = useState(sites[0]?.id || '');
  const [portalTab, setPortalTab] = useState<'voucher' | 'buy'>('voucher');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [selectedPkgId, setSelectedPkgId] = useState(packages.find((p) => p.active)?.id || packages[0]?.id || '');
  const [payMethod, setPayMethod] = useState<'MTN Mobile Money' | 'Airtel Money'>('MTN Mobile Money');
  const [phone, setPhone] = useState('+256 772 ');
  const [buyerName, setBuyerName] = useState('');
  const [purchasing, setPurchasing] = useState(false);

  const [showFeedbackBox, setShowFeedbackBox] = useState(false);
  const [fbName, setFbName] = useState('');
  const [fbRating, setFbRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [fbSent, setFbSent] = useState(false);

  const [connectedSession, setConnectedSession] = useState<{
    session: ActiveSession;
    pkg: InternetPackage;
    voucher: Voucher;
  } | null>(null);

  const activeSite = sites.find((s) => s.id === selectedSiteId) || sites[0];
  const visiblePackages = useMemo(
    () =>
      packages.filter((p) => {
        const vis = p.visibility || (p.active ? 'Active' : 'Disabled');
        return p.active && vis === 'Active' && !p.isFreeTrial;
      }),
    [packages],
  );
  const freeTrialPkg = useMemo(() => packages.find((p) => p.isFreeTrial && p.active), [packages]);
  const readyVouchers = useMemo(
    () => vouchers.filter((v) => v.status === 'Unused' && v.syncedToMikrotik).slice(0, 4),
    [vouchers],
  );
  const activeAds = useMemo(() => advertisements.filter((a) => a.active), [advertisements]);
  const theme = THEME_STYLES[settings.portalTemplate] || THEME_STYLES.default;
  const isDarkTheme =
    settings.portalTemplate !== 'default' &&
    settings.portalTemplate !== 'ocean-blue' &&
    settings.portalTemplate !== 'ruby-rose';

  const handleVoucherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim()) {
      setError('Enter your hotspot voucher code.');
      return;
    }
    const res = onVoucherLogin({ tenantId: tenant.id, code, password: pin });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setConnectedSession({ session: res.session, pkg: res.pkg, voucher: res.voucher });
  };

  const handleFreeTrial = async () => {
    const targetPkg = freeTrialPkg || visiblePackages[0];
    const siteRouter = routers.find((r) => r.siteId === activeSite?.id) || routers[0];
    if (!targetPkg || !siteRouter) return;
    setPurchasing(true);
    try {
      const paymentRes = await onPurchasePackage({
        tenantId: tenant.id,
        method: 'Manual Cash',
        phone: '+256 700 000 000',
        customerName: 'Free Trial Guest',
        packageId: targetPkg.id,
        siteId: activeSite?.id || '',
        routerId: siteRouter.id,
      });
      const loginRes = onVoucherLogin({ tenantId: tenant.id, code: paymentRes.voucherCode });
      if (loginRes.ok) {
        setConnectedSession({
          session: loginRes.session,
          pkg: loginRes.pkg,
          voucher: loginRes.voucher,
        });
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleBuyAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const pkgId = selectedPkgId || visiblePackages[0]?.id;
    const siteRouter = routers.find((r) => r.siteId === activeSite?.id) || routers[0];
    if (!pkgId || !siteRouter || !phone.trim()) {
      setError('Please enter a valid mobile-money phone number.');
      return;
    }
    setPurchasing(true);
    try {
      const paymentRes = await onPurchasePackage({
        tenantId: tenant.id,
        method: payMethod,
        phone,
        customerName: buyerName || 'Mobile Money Guest',
        packageId: pkgId,
        siteId: activeSite?.id || '',
        routerId: siteRouter.id,
      });

      const loginRes = onVoucherLogin({ tenantId: tenant.id, code: paymentRes.voucherCode });
      if (loginRes.ok) {
        setConnectedSession({
          session: loginRes.session,
          pkg: loginRes.pkg,
          voucher: loginRes.voucher,
        });
      } else {
        setError(loginRes.error);
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleDisconnect = () => {
    if (connectedSession) {
      onDisconnectSession(connectedSession.session.id);
      setConnectedSession(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Hotspot Captive Portal</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live customer splash screen · Template: <span className="font-semibold capitalize">{settings.portalTemplate}</span> ·{' '}
            <span className="font-mono text-xs">https://{settings.portalDomainSlug || tenant.slug}.mukleinifi.ug</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Preview Site:</label>
          <select
            value={activeSite?.id || ''}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className={`lg:col-span-7 rounded-2xl border p-6 sm:p-8 ${theme.card}`}>
          <div className={`flex items-center justify-between border-b pb-5 ${theme.border}`}>
            <img
              src={
                settings.logoDataUrl
                  ? settings.logoDataUrl
                  : isDarkTheme
                    ? '/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png'
                    : '/assets/aistudio/mukleinifi-logo-horizontal_af7652dd.png'
              }
              alt={settings.businessName || 'Mukleinifi Hotspot Billing'}
              style={settings.portalLogoSizePx ? { height: `${settings.portalLogoSizePx}px` } : undefined}
              className={settings.portalLogoSizePx ? 'w-auto object-contain' : 'h-9 w-auto object-contain'}
              referrerPolicy="no-referrer"
            />
            <div className="text-right">
              <div className={`text-xs font-semibold ${theme.heading}`}>
                {activeSite?.portalTitle || settings.businessName}
              </div>
              <div className={`text-[11px] ${theme.sub}`}>{activeSite?.location || tenant.city}</div>
            </div>
          </div>

          {settings.enableAdvertisements && activeAds.length > 0 && !connectedSession && (
            <div className="mt-4 rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 py-3 flex items-center gap-3">
              <Megaphone className="h-4 w-4 text-teal-500 shrink-0" />
              <div className="text-xs">
                <div className={`font-semibold ${theme.heading}`}>{activeAds[0].title}</div>
                <div className={theme.sub}>{activeAds[0].headline}</div>
              </div>
            </div>
          )}

          {connectedSession ? (
            <div className="py-6 space-y-6">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-emerald-950">
                    Connected to {activeSite?.portalTitle || settings.businessName}
                  </h2>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    Voucher <span className="font-mono font-semibold">{connectedSession.voucher.code}</span> authenticated via{' '}
                    {connectedSession.session.authMethod}. Internet access is active.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 text-xs">
                <div className={`rounded-lg border p-3.5 ${theme.border}`}>
                  <div className={theme.sub}>Package</div>
                  <div className={`mt-1 font-semibold ${theme.heading}`}>{connectedSession.pkg.name}</div>
                </div>
                <div className={`rounded-lg border p-3.5 ${theme.border}`}>
                  <div className={theme.sub}>Allocated Speed</div>
                  <div className={`mt-1 font-mono font-semibold tabular-nums ${theme.heading}`}>
                    {connectedSession.pkg.downloadMbps}M / {connectedSession.pkg.uploadMbps}M
                  </div>
                </div>
                <div className={`rounded-lg border p-3.5 ${theme.border}`}>
                  <div className={theme.sub}>Valid Until</div>
                  <div className={`mt-1 font-mono font-semibold tabular-nums ${theme.heading}`}>
                    {formatDateTime(connectedSession.session.expiresAt)}
                  </div>
                </div>
                <div className={`rounded-lg border p-3.5 ${theme.border}`}>
                  <div className={theme.sub}>Assigned IP</div>
                  <div className={`mt-1 font-mono ${theme.heading}`}>{connectedSession.session.ipAddress}</div>
                </div>
                <div className={`rounded-lg border p-3.5 ${theme.border}`}>
                  <div className={theme.sub}>Device MAC</div>
                  <div className={`mt-1 font-mono ${theme.heading}`}>{connectedSession.session.macAddress}</div>
                </div>
                <div className={`rounded-lg border p-3.5 ${theme.border}`}>
                  <div className={theme.sub}>Data Allowance</div>
                  <div className={`mt-1 font-mono ${theme.heading}`}>
                    {formatDataSize(connectedSession.pkg.dataLimitMb)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className={`text-xs ${theme.sub}`}>
                  Help desk: {activeSite?.supportPhone || settings.supportPhonePrimary}
                </span>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Log Out &amp; Disconnect
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-6 space-y-5">
              <div className="inline-flex w-full rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setPortalTab('voucher');
                    setError(null);
                  }}
                  className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    portalTab === 'voucher' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Login with Voucher
                </button>
                {settings.allowOnlinePurchases && (
                  <button
                    type="button"
                    onClick={() => {
                      setPortalTab('buy');
                      setError(null);
                    }}
                    className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      portalTab === 'buy' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Buy Package (Mobile Money)
                  </button>
                )}
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {portalTab === 'voucher' ? (
                <form onSubmit={handleVoucherSubmit} className="space-y-4">
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${theme.heading}`}>Voucher Code</label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="e.g. MKD-6150"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className={`block text-xs font-medium mb-1 ${theme.heading}`}>Voucher PIN (if required)</label>
                    <input
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="4-digit PIN"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 transition-colors"
                  >
                    Connect to Internet
                  </button>
                </form>
              ) : (
                <form onSubmit={handleBuyAndConnect} className="space-y-4">
                  {settings.showPackages && (
                    <div>
                      <label className={`block text-xs font-medium mb-2 ${theme.heading}`}>Select Internet Package</label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {visiblePackages.map((pkg) => {
                          const isSelected = (selectedPkgId || visiblePackages[0]?.id) === pkg.id;
                          return (
                            <button
                              key={pkg.id}
                              type="button"
                              onClick={() => setSelectedPkgId(pkg.id)}
                              className={`rounded-lg border p-3 text-left transition-colors bg-white text-slate-900 ${
                                isSelected ? 'border-teal-600 ring-2 ring-teal-500/20' : 'border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">{pkg.name}</span>
                                <span className="font-mono text-xs font-bold text-teal-700 tabular-nums">
                                  {formatUgx(pkg.priceUgx, tenant.currency)}
                                </span>
                              </div>
                              <div className="mt-1 text-[11px] text-slate-500">
                                {pkg.downloadMbps} Mbps · {settings.showPackageTime ? formatValidity(pkg.validityHours) : ''} · {formatDataSize(pkg.dataLimitMb)}
                                {settings.showDeviceLimits ? ` · ${pkg.deviceLimit} device` : ''}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className={`block text-xs font-medium mb-1 ${theme.heading}`}>Mobile Money Provider</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['MTN Mobile Money', 'Airtel Money'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPayMethod(m)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                              payMethod === m
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {m === 'MTN Mobile Money' ? 'MTN MoMo' : 'Airtel Money'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className={`block text-xs font-medium mb-1 ${theme.heading}`}>Mobile Number</label>
                      <input
                        type="text"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className={`block text-xs font-medium mb-1 ${theme.heading}`}>Your Name (Optional)</label>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g. Samuel K."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={purchasing}
                    className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {purchasing ? 'Verifying Mobile Money...' : `Pay with ${payMethod} & Connect`}
                  </button>
                </form>
              )}

              {settings.enableFreeTrial && (
                <button
                  type="button"
                  disabled={purchasing}
                  onClick={handleFreeTrial}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 px-4 py-2 text-xs font-semibold text-teal-600 hover:bg-teal-500/20"
                >
                  <Gift className="h-3.5 w-3.5" />
                  <span>{settings.freeTrialButtonText}</span>
                </button>
              )}

              {settings.physicalVoucherLocations?.trim() && (
                <div className={`rounded-lg border px-3.5 py-2.5 text-[11px] ${theme.border} ${theme.sub}`}>
                  <div className={`font-semibold mb-1 ${theme.heading}`}>Where to buy physical vouchers:</div>
                  <ul className="space-y-0.5">
                    {settings.physicalVoucherLocations
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .slice(0, 3)
                      .map((loc) => (
                        <li key={loc}>• {loc}</li>
                      ))}
                  </ul>
                </div>
              )}

              <div className={`flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-[11px] ${theme.border} ${theme.sub}`}>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-500" />
                  <span>
                    {settings.ispVerificationStatus === 'Verified' && settings.showVerifiedAttribution
                      ? `Powered by ${settings.businessName} · Verified ISP`
                      : 'RADIUS & RouterOS Protected'}
                  </span>
                </span>
                <div className="flex items-center gap-3">
                  {settings.showFeedbackButton && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowFeedbackBox((p) => !p);
                        setFbSent(false);
                      }}
                      className="underline hover:no-underline font-medium text-teal-600"
                    >
                      Leave Feedback
                    </button>
                  )}
                  <span>Support: {activeSite?.supportPhone || settings.supportPhonePrimary}</span>
                </div>
              </div>

              {showFeedbackBox && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!fbComment.trim()) return;
                    onSubmitFeedback({
                      tenantId: tenant.id,
                      siteId: activeSite?.id || '',
                      customerName: fbName.trim() || 'Hotspot Guest',
                      phone: phone.trim() || '+256 700 000 000',
                      rating: fbRating,
                      comment: fbComment.trim(),
                    });
                    setFbComment('');
                    setFbSent(true);
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-slate-900"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">Rate Your Wi-Fi Experience</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" onClick={() => setFbRating(n)}>
                          <Star
                            className={`h-4 w-4 ${n <= fbRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={fbName}
                    onChange={(e) => setFbName(e.target.value)}
                    placeholder="Your name (optional)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <textarea
                    rows={2}
                    required
                    value={fbComment}
                    onChange={(e) => setFbComment(e.target.value)}
                    placeholder="Tell us about speed or connection quality..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <div className="flex items-center justify-between">
                    {fbSent ? <span className="text-xs font-medium text-emerald-700">Thank you! Feedback recorded.</span> : <span />}
                    <button type="submit" className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white">
                      Submit Feedback
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Operator Test Helper Sidebar */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Wifi className="h-4 w-4 text-teal-600" />
              <span>Available Unused Vouchers for Testing</span>
            </div>
            <p className="text-xs text-slate-500">
              Click any synchronized unused voucher below to pre-fill the Captive Portal login and test first-login activation.
            </p>
            <div className="space-y-2 pt-1">
              {readyVouchers.map((v) => {
                const pkg = packages.find((p) => p.id === v.packageId);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setPortalTab('voucher');
                      setCode(v.code);
                      setPin(v.password);
                      setError(null);
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left hover:border-teal-600 hover:bg-teal-50/40 transition-colors"
                  >
                    <div>
                      <div className="font-mono text-xs font-semibold text-slate-900">
                        {v.code} · PIN {v.password}
                      </div>
                      <div className="text-[11px] text-slate-500">{pkg?.name || 'Hotspot Pass'}</div>
                    </div>
                    <span className="text-xs font-medium text-teal-700">Use</span>
                  </button>
                );
              })}
              {readyVouchers.length === 0 && (
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
                  No unused synced vouchers available. Generate vouchers in the Vouchers tab first.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Smartphone className="h-4 w-4 text-slate-500" />
              <span>Portal Integration Notes</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Template, advertisements, free trial mode, and feedback submission here reflect your live{' '}
              <strong>Settings → Captive Portal</strong> configuration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
