import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Copy, ExternalLink, Gift, Loader2, Megaphone, RefreshCw, Search, Smartphone, Star, X } from 'lucide-react';
import type {
  ActiveSession,
  CustomerFeedback,
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  PaymentMethod,
  PaymentRecord,
  PortalAdvertisement,
  Tenant,
  TenantSettings,
  Voucher,
} from '../types/mukleinifi';
import { detectUgandaMobileNetwork, formatDataSize, formatDateTime, formatUgx, formatValidity } from '../utils/formatters';

interface GatewayCapabilitiesResponse {
  primaryProvider: string | null;
  collections?: {
    marzpayConfigured?: boolean;
    mtnConfigured?: boolean;
    airtelConfigured?: boolean;
    anyConfigured?: boolean;
  };
}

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
  }) => Promise<{
    payment: PaymentRecord;
    voucherCode: string | null;
    gatewayConfigured?: boolean;
    paymentLink?: string;
    message?: string | null;
  }>;
  onCheckPaymentStatus?: (paymentId: string) => Promise<{
    status: PaymentRecord['status'];
    voucherCode: string | null;
    message: string;
  }>;
  onDisconnectSession: (sessionId: string) => void;
  onSubmitFeedback: (input: Omit<CustomerFeedback, 'id' | 'createdAt' | 'reviewed'>) => void;
}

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
  onCheckPaymentStatus,
  onDisconnectSession,
  onSubmitFeedback,
}) => {
  const [selectedSiteId, setSelectedSiteId] = useState(sites[0]?.id || '');
  const [portalTab, setPortalTab] = useState<'voucher' | 'buy'>(() => new URLSearchParams(window.location.search).has('packageId') ? 'buy' : 'voucher');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayCapabilitiesResponse | null>(null);

  const [selectedPkgId, setSelectedPkgId] = useState(() => {
    const requestedPackageId = new URLSearchParams(window.location.search).get('packageId');
    return packages.find((pkg) => pkg.id === requestedPackageId && pkg.active)?.id
      || packages.find((pkg) => pkg.active)?.id
      || packages[0]?.id
      || '';
  });
  const [payMethod, setPayMethod] = useState<'MTN Mobile Money' | 'Airtel Money'>('MTN Mobile Money');
  const [phone, setPhone] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [purchasing, setPurchasing] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [pendingPurchase, setPendingPurchase] = useState<{
    payment: PaymentRecord;
    gatewayConfigured: boolean;
    paymentLink?: string;
    message: string;
  } | null>(null);
  const [showUsageLookup, setShowUsageLookup] = useState(false);
  const [showMyVoucherHint, setShowMyVoucherHint] = useState(false);
  const [usageCode, setUsageCode] = useState('');
  const [usageResult, setUsageResult] = useState<Voucher | null>(null);
  const [deviceId] = useState(() => {
    const macParam = new URLSearchParams(window.location.search).get('mac')?.trim();
    return macParam || 'Assigned on router login';
  });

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
  const activeAds = useMemo(() => advertisements.filter((a) => a.active), [advertisements]);

  useEffect(() => {
    let cancelled = false;
    fetch('/v1/payments/gateway-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok) {
          setGatewayStatus(data);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const checkPendingPayment = useCallback(async () => {
    if (!pendingPurchase || !onCheckPaymentStatus) return;
    setCheckingStatus(true);
    try {
      const res = await onCheckPaymentStatus(pendingPurchase.payment.id);
      if (res.status === 'Confirmed' && res.voucherCode) {
        setPendingPurchase(null);
        setCode(res.voucherCode);
        setPurchaseNotice(`Payment confirmed! Voucher ${res.voucherCode} issued and ready.`);
        const loginRes = onVoucherLogin({ tenantId: tenant.id, code: res.voucherCode });
        if (loginRes.ok) {
          setConnectedSession({
            session: loginRes.session,
            pkg: loginRes.pkg,
            voucher: loginRes.voucher,
          });
        } else {
          setError(loginRes.error);
        }
      } else if (res.status === 'Failed') {
        setPendingPurchase(null);
        setError(res.message || 'Mobile money payment failed or was cancelled.');
      } else {
        setPendingPurchase((prev) => (prev ? { ...prev, message: res.message || prev.message } : null));
      }
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'Unable to check payment status right now.');
    } finally {
      setCheckingStatus(false);
    }
  }, [onCheckPaymentStatus, onVoucherLogin, pendingPurchase, tenant.id]);

  useEffect(() => {
    if (!pendingPurchase || !pendingPurchase.gatewayConfigured || !onCheckPaymentStatus) {
      return;
    }
    const timer = window.setInterval(() => {
      void checkPendingPayment();
    }, 4500);
    return () => window.clearInterval(timer);
  }, [checkPendingPayment, onCheckPaymentStatus, pendingPurchase]);

  const handleVoucherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim()) {
      setError('Enter your hotspot voucher code.');
      return;
    }
    const res = onVoucherLogin({ tenantId: tenant.id, code });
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
        phone: phone.trim(),
        customerName: 'Free Trial Guest',
        packageId: targetPkg.id,
        siteId: activeSite?.id || '',
        routerId: siteRouter.id,
      });
      if (!paymentRes.voucherCode) {
        setError('A voucher could not be issued for this free-trial package. Please contact the hotspot operator.');
        return;
      }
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
    setPurchaseNotice(null);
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

      if (paymentRes.payment.status !== 'Confirmed' || !paymentRes.voucherCode) {
        const isConfigured = Boolean(paymentRes.gatewayConfigured);
        setPendingPurchase({
          payment: paymentRes.payment,
          gatewayConfigured: isConfigured,
          paymentLink: paymentRes.paymentLink,
          message:
            paymentRes.message ||
            (isConfigured
              ? `Check your phone (${paymentRes.payment.phone}) and enter your Mobile Money PIN to approve UGX ${paymentRes.payment.amountUgx.toLocaleString()}.`
              : `Payment ${paymentRes.payment.reference} is pending operator confirmation because Mobile Money API credentials are not yet configured.`),
        });
        return;
      }

      setPendingPurchase(null);
      setCode(paymentRes.voucherCode);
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
    } catch (purchaseError) {
      setError(purchaseError instanceof Error ? purchaseError.message : 'Payment could not be started. Please try again.');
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Captive Portal Preview</h1>
          <p className="mt-1 text-sm text-slate-500">{activeSite?.name || tenant.name} · {settings.portalTemplate} template · https://{settings.portalDomainSlug || tenant.slug}.mukleinifi.ug</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-600">Preview site
          <select value={activeSite?.id || ''} onChange={(event) => setSelectedSiteId(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900">
            {sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select>
        </label>
      </div>

      <div className="flex justify-center rounded-2xl bg-slate-950 px-3 py-8 sm:py-10" style={{ backgroundImage: `radial-gradient(ellipse at top, ${settings.portalPrimaryColor || '#0d9488'}30, transparent 55%)` }}>
        <section className="w-full max-w-[370px] overflow-hidden rounded-2xl border border-white/10 bg-[#171020] text-white shadow-2xl shadow-black/50">
          {connectedSession ? <div className="space-y-4 p-5">
            <div className="flex justify-center"><img src={settings.logoDataUrl || '/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png'} alt={settings.businessName || 'Mukleinifi'} className="h-12 max-w-[210px] object-contain" /></div>
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4 text-center"><CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400" /><h2 className="mt-2 text-base font-semibold">You are connected</h2><p className="mt-1 text-xs text-slate-300">{connectedSession.pkg.name} · valid until {formatDateTime(connectedSession.session.expiresAt)}</p><p className="mt-1.5 font-mono text-xs font-bold text-emerald-300">Voucher: {connectedSession.voucher.code}</p></div>
            <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg bg-black/20 p-3"><div className="text-slate-400">Speed</div><div className="mt-1 font-semibold">{connectedSession.pkg.uploadMbps}M / {connectedSession.pkg.downloadMbps}M</div></div><div className="rounded-lg bg-black/20 p-3"><div className="text-slate-400">Data allowance</div><div className="mt-1 font-semibold">{formatDataSize(connectedSession.pkg.dataLimitMb)}</div></div></div>
            <button type="button" onClick={handleDisconnect} className="w-full rounded-lg border border-red-300/30 py-2.5 text-sm font-medium text-red-200 hover:bg-red-500/10">Disconnect</button>
          </div> : <>
            <header className="flex min-h-[132px] flex-col items-center justify-center px-5 py-5 text-center" style={{ background: `linear-gradient(125deg, ${settings.portalPrimaryColor || '#0d9488'}, ${settings.portalSecondaryColor || '#155e75'})` }}>
              <img src={settings.logoDataUrl || '/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png'} alt={settings.businessName || 'Mukleinifi'} style={settings.portalLogoSizePx ? { height: `${Math.min(settings.portalLogoSizePx, 60)}px` } : undefined} className={settings.portalLogoSizePx ? 'max-w-[205px] object-contain' : 'h-12 max-w-[205px] object-contain'} />
              <h2 className="mt-2 text-sm font-bold uppercase tracking-wide">{activeSite?.portalTitle || settings.businessName}</h2>
              <p className="text-[10px] text-white/80">Connect to the internet</p>
            </header>

            <div className="space-y-3 px-3 py-3.5">
              {settings.enableAdvertisements && activeAds[0] && <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2"><Megaphone className="h-4 w-4 shrink-0 text-teal-300" /><div className="min-w-0"><div className="truncate text-[11px] font-semibold">{activeAds[0].title}</div><div className="truncate text-[10px] text-slate-400">{activeAds[0].headline}</div></div></div>}

              <form onSubmit={handleVoucherSubmit} className="space-y-2">
                <label htmlFor="portal-voucher-code" className="block text-center text-[10px] font-semibold tracking-wide text-slate-300">HAVE A VOUCHER?</label>
                <input id="portal-voucher-code" type="text" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Enter voucher code" className="w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2.5 text-xs font-mono uppercase text-white placeholder:text-slate-500 focus:border-teal-400 focus:outline-none" />
                <button type="submit" className="w-full rounded-lg py-2.5 text-xs font-bold text-white shadow-lg" style={{ background: `linear-gradient(100deg, ${settings.portalPrimaryColor || '#0d9488'}, ${settings.portalSecondaryColor || '#155e75'})` }}>Connect</button>
              </form>
              <button type="button" onClick={() => { setShowMyVoucherHint((value) => !value); document.getElementById('portal-voucher-code')?.focus(); }} className="w-full rounded-lg border border-white/25 py-2 text-[11px] font-medium text-slate-100 hover:bg-white/5">My vouchers</button>
              {showMyVoucherHint && <p className="text-center text-[10px] text-slate-400">Enter the voucher code you received by SMS or from the hotspot attendant.</p>}

              <div className="flex items-center justify-center gap-2 rounded-full border border-white/10 bg-black/15 px-3 py-1.5 text-[9px] text-slate-300"><span>Device ID: <span className="font-mono">{deviceId}</span></span><button type="button" aria-label="Copy device ID" onClick={() => void navigator.clipboard?.writeText(deviceId)} className="text-slate-400 hover:text-white"><Copy className="h-3 w-3" /></button></div>
              <div className="text-center text-[9px] text-slate-500">or purchase a package</div>

              {error && <div role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-[10px] text-red-200">{error}</div>}
              {purchaseNotice && <div role="status" className="rounded-lg border border-emerald-300/30 bg-emerald-300/10 px-3 py-2 text-[10px] leading-4 text-emerald-100">{purchaseNotice}</div>}

              {pendingPurchase && (
                <div role="status" className="space-y-2.5 rounded-lg border border-amber-300/30 bg-amber-400/10 p-3 text-[10px] text-amber-100">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      <span>Awaiting Mobile Money Approval</span>
                    </div>
                    <span className="font-mono text-[9px] text-amber-200/80">{pendingPurchase.payment.reference}</span>
                  </div>
                  <p className="leading-4 text-amber-100/90">{pendingPurchase.message}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {onCheckPaymentStatus && (
                      <button
                        type="button"
                        disabled={checkingStatus}
                        onClick={() => void checkPendingPayment()}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-amber-400/30 disabled:opacity-50"
                      >
                        {checkingStatus ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                        <span>{checkingStatus ? 'Checking…' : 'Check Payment Status'}</span>
                      </button>
                    )}
                    {pendingPurchase.paymentLink && (
                      <a
                        href={pendingPurchase.paymentLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-white/10"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open Checkout</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingPurchase(null)}
                      className="ml-auto text-[10px] text-slate-300 underline hover:text-white"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {settings.showPackages && <div className="overflow-hidden rounded-lg border border-white/10 bg-[#21162e]">
                <div className="grid grid-cols-[1fr_68px_48px] border-b border-white/10 px-2.5 py-2 text-[9px] font-semibold uppercase tracking-wide text-slate-400"><span>Package</span><span className="text-center">Price</span><span /></div>
                {visiblePackages.map((pkg, index) => <div key={pkg.id} className="grid grid-cols-[1fr_68px_48px] items-center gap-1 border-b border-white/5 px-2.5 py-2 last:border-0">
                  <div className="min-w-0"><div className="truncate text-[10px] font-semibold text-white">{pkg.name}</div>{index === 0 && <div className="text-[8px] font-bold uppercase tracking-wider text-fuchsia-300">Popular</div>}<div className="text-[8px] text-slate-400">{formatValidity(pkg.validityHours)}{settings.showPackageTime ? ` · ${formatDataSize(pkg.dataLimitMb)}` : ''}</div></div>
                  <span className="text-center text-[9px] font-semibold text-slate-200">{formatUgx(pkg.priceUgx, tenant.currency)}</span>
                  <button type="button" onClick={() => { setSelectedPkgId(pkg.id); setPortalTab('buy'); setError(null); setPurchaseNotice(null); }} className="rounded-md px-1.5 py-1.5 text-[9px] font-bold text-white" style={{ backgroundColor: settings.portalPrimaryColor || '#0d9488' }}>BUY</button>
                </div>)}
                {visiblePackages.length === 0 && <p className="px-3 py-4 text-center text-[10px] text-slate-400">No packages are available right now.</p>}
              </div>}

              {settings.allowOnlinePurchases && portalTab === 'buy' && selectedPkgId && <form onSubmit={handleBuyAndConnect} className="space-y-2 rounded-lg border border-white/10 bg-black/15 p-3">
                <div className="flex items-center justify-between text-[10px] font-semibold"><span>Buy {visiblePackages.find((pkg) => pkg.id === selectedPkgId)?.name || 'package'}</span><button type="button" onClick={() => setPortalTab('voucher')} aria-label="Close purchase form"><X className="h-3.5 w-3.5 text-slate-400" /></button></div>
                <div className="text-[9px] text-slate-400">
                  {gatewayStatus?.collections?.marzpayConfigured
                    ? 'MarzPay collects for both MTN MoMo & Airtel Money — voucher issues automatically once approved.'
                    : gatewayStatus?.collections?.anyConfigured
                    ? 'Instant Mobile Money prompt (MTN MoMo & Airtel Money) — voucher issues automatically once confirmed.'
                    : 'MarzPay supports both MTN MoMo & Airtel Money once configured; payments remain Pending until verified by the operator.'}
                </div>
                <div className="grid grid-cols-2 gap-2">{(['MTN Mobile Money', 'Airtel Money'] as const).map((method) => <button key={method} type="button" onClick={() => setPayMethod(method)} className={`rounded-md border px-2 py-2 text-[9px] font-semibold ${payMethod === method ? 'border-teal-300 bg-teal-500/20 text-white' : 'border-white/10 text-slate-300'}`}>{method === 'MTN Mobile Money' ? 'MTN MoMo' : 'Airtel Money'}</button>)}</div>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(event) => {
                    const nextPhone = event.target.value;
                    setPhone(nextPhone);
                    const detected = detectUgandaMobileNetwork(nextPhone);
                    if (detected) setPayMethod(detected);
                  }}
                  placeholder="0772 / 0752 or +256 7XX XXX XXX"
                  className="w-full rounded-md border border-white/10 bg-black/20 px-3 py-2 text-[10px] text-white placeholder:text-slate-500"
                />
                <input type="text" value={buyerName} onChange={(event) => setBuyerName(event.target.value)} placeholder="Name (optional)" className="w-full rounded-md border border-white/10 bg-black/20 px-3 py-2 text-[10px] text-white placeholder:text-slate-500" />
                <button type="submit" disabled={purchasing} className="w-full rounded-md py-2 text-[10px] font-bold text-white disabled:opacity-50" style={{ backgroundColor: settings.portalPrimaryColor || '#0d9488' }}>{purchasing ? 'Sending prompt…' : `Pay ${formatUgx(visiblePackages.find((pkg) => pkg.id === selectedPkgId)?.priceUgx || 0, tenant.currency)}`}</button>
              </form>}

              {settings.enableFreeTrial && <button type="button" disabled={purchasing} onClick={handleFreeTrial} className="w-full rounded-lg border border-white/15 py-2 text-[10px] text-slate-200"><Gift className="mr-1 inline h-3 w-3" />{settings.freeTrialButtonText}</button>}
              {settings.enablePppoeSelfRegistration && <button type="button" onClick={() => setError('Contact the network operator to register a home subscription.')} className="w-full rounded-lg border border-white/10 px-2 py-2 text-[9px] text-slate-300">Register for a home internet subscription</button>}

              {settings.showCheckUsageButton && <>
                <button type="button" onClick={() => { setShowUsageLookup((value) => !value); setUsageResult(null); }} className="w-full rounded-lg border border-white/20 py-2 text-[10px] font-medium text-white"><Search className="mr-1 inline h-3 w-3" />Check usage</button>
                {showUsageLookup && <div className="space-y-2 rounded-lg border border-white/10 bg-black/15 p-2.5"><div className="flex gap-2"><input value={usageCode} onChange={(event) => setUsageCode(event.target.value.toUpperCase())} placeholder="Voucher code" className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/20 px-2.5 py-2 text-[10px] uppercase text-white" /><button type="button" onClick={() => setUsageResult(vouchers.find((voucher) => voucher.code === usageCode.trim()) || null)} className="rounded-md px-3 text-[10px] font-semibold text-white" style={{ backgroundColor: settings.portalPrimaryColor || '#0d9488' }}>Check</button></div>{usageResult ? <div className="text-[10px] leading-4 text-slate-300">{packages.find((pkg) => pkg.id === usageResult.packageId)?.name || 'Internet package'} · {formatDataSize(usageResult.dataUsedMb)} used · {usageResult.expiresAt ? `expires ${formatDateTime(usageResult.expiresAt)}` : 'not activated yet'}</div> : usageCode && <div className="text-[10px] text-slate-400">No voucher found. Check the code and try again.</div>}</div>}
              </>}

              <details className="rounded-lg border border-white/10 bg-black/10"><summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-[10px] text-slate-300">Connection issues? <ChevronDown className="h-3 w-3" /></summary><div className="px-3 pb-3 text-[9px] leading-4 text-slate-400">Check that Wi-Fi is connected, then re-enter your voucher code. For help, call {activeSite?.supportPhone || settings.supportPhonePrimary || 'the network operator'}.</div></details>

              {settings.showFeedbackButton && <button type="button" onClick={() => { setShowFeedbackBox((value) => !value); setFbSent(false); }} className="w-full rounded-lg px-3 py-2 text-[10px] font-semibold text-white" style={{ backgroundColor: settings.portalPrimaryColor || '#0d9488' }}>Share Feedback</button>}
              {showFeedbackBox && <form onSubmit={(event) => { event.preventDefault(); if (!fbComment.trim()) return; onSubmitFeedback({ tenantId: tenant.id, siteId: activeSite?.id || '', customerName: fbName.trim() || 'Hotspot Guest', phone: phone.trim(), rating: fbRating, comment: fbComment.trim() }); setFbComment(''); setFbSent(true); }} className="space-y-2 rounded-lg border border-white/10 bg-black/20 p-3">
                <div className="flex items-center justify-between"><span className="text-[10px] font-semibold">Rate your Wi-Fi experience</span><div className="flex gap-0.5">{[1, 2, 3, 4, 5].map((rating) => <button key={rating} type="button" aria-label={`${rating} stars`} onClick={() => setFbRating(rating)}><Star className={`h-3.5 w-3.5 ${rating <= fbRating ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`} /></button>)}</div></div>
                <input value={fbName} onChange={(event) => setFbName(event.target.value)} placeholder="Name (optional)" className="w-full rounded-md border border-white/10 bg-black/20 px-2.5 py-2 text-[10px] text-white" /><textarea required rows={2} value={fbComment} onChange={(event) => setFbComment(event.target.value)} placeholder="Your feedback" className="w-full rounded-md border border-white/10 bg-black/20 px-2.5 py-2 text-[10px] text-white" /><button type="submit" className="w-full rounded-md py-2 text-[10px] font-semibold text-white" style={{ backgroundColor: settings.portalPrimaryColor || '#0d9488' }}>{fbSent ? 'Thank you for your feedback' : 'Submit Feedback'}</button>
              </form>}
            </div>
            <footer className="border-t border-white/10 px-4 py-3 text-center text-[9px] leading-4 text-slate-400"><div>{settings.supportPhonePrimary ? `Need help? Call ${settings.supportPhonePrimary}` : 'Need help? Contact the network operator'}</div>{settings.whatsappSupportPhone && <a href={`https://wa.me/${settings.whatsappSupportPhone.replace(/\D/g, '')}`} className="text-teal-300">WhatsApp: {settings.whatsappSupportPhone}</a>}<div className="mt-1 text-[8px] text-slate-500">Powered by Mukleinifi</div></footer>
          </>}
        </section>
      </div>
    </div>
  );
};
