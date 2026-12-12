import React, { useMemo, useState } from 'react';
import { CheckCircle2, ShieldCheck, Smartphone, Wifi } from 'lucide-react';
import type {
  ActiveSession,
  HotspotSite,
  InternetPackage,
  MikroTikRouter,
  PaymentMethod,
  PaymentRecord,
  Tenant,
  Voucher,
} from '../types/mukleinifi';
import { formatDataSize, formatDateTime, formatUgx, formatValidity } from '../utils/formatters';

interface CaptivePortalViewProps {
  tenant: Tenant;
  sites: HotspotSite[];
  routers: MikroTikRouter[];
  packages: InternetPackage[];
  vouchers: Voucher[];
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
}

export const CaptivePortalView: React.FC<CaptivePortalViewProps> = ({
  tenant,
  sites,
  routers,
  packages,
  vouchers,
  onVoucherLogin,
  onPurchasePackage,
  onDisconnectSession,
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

  const [connectedSession, setConnectedSession] = useState<{
    session: ActiveSession;
    pkg: InternetPackage;
    voucher: Voucher;
  } | null>(null);

  const activeSite = sites.find((s) => s.id === selectedSiteId) || sites[0];
  const activePackages = useMemo(() => packages.filter((p) => p.active), [packages]);
  const readyVouchers = useMemo(
    () => vouchers.filter((v) => v.status === 'Unused' && v.syncedToMikrotik).slice(0, 4),
    [vouchers],
  );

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

  const handleBuyAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const pkgId = selectedPkgId || activePackages[0]?.id;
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Hotspot Captive Portal
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live customer Wi-Fi splash screen connected to {tenant.name} vouchers and mobile-money billing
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
        {/* Captive Portal Interactive Device View */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-5">
            <img
              src="/assets/aistudio/mukleinifi-logo-horizontal_af7652dd.png"
              alt="Mukleinifi Hotspot Billing"
              className="h-9 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="text-right">
              <div className="text-xs font-semibold text-slate-900">
                {activeSite?.portalTitle || tenant.name}
              </div>
              <div className="text-[11px] text-slate-500">{activeSite?.location || tenant.city}</div>
            </div>
          </div>

          {connectedSession ? (
            <div className="py-6 space-y-6">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-semibold text-emerald-950">
                    Connected to {activeSite?.portalTitle || tenant.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-emerald-800">
                    Voucher <span className="font-mono font-semibold">{connectedSession.voucher.code}</span> authenticated via{' '}
                    {connectedSession.session.authMethod}. Internet access is active.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 text-xs">
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="text-slate-500">Package</div>
                  <div className="mt-1 font-semibold text-slate-900">{connectedSession.pkg.name}</div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="text-slate-500">Allocated Speed</div>
                  <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                    {connectedSession.pkg.downloadMbps} Mbps / {connectedSession.pkg.uploadMbps} Mbps
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="text-slate-500">Valid Until</div>
                  <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                    {formatDateTime(connectedSession.session.expiresAt)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="text-slate-500">Assigned IP</div>
                  <div className="mt-1 font-mono text-slate-900">{connectedSession.session.ipAddress}</div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="text-slate-500">Device MAC</div>
                  <div className="mt-1 font-mono text-slate-900">{connectedSession.session.macAddress}</div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <div className="text-slate-500">Data Allowance</div>
                  <div className="mt-1 font-mono text-slate-900">
                    {formatDataSize(connectedSession.pkg.dataLimitMb)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">
                  Help desk: {activeSite?.supportPhone || tenant.phone}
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
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {portalTab === 'voucher' ? (
                <form onSubmit={handleVoucherSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Voucher Code</label>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="e.g. MKD-6150"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Voucher PIN (if required)
                    </label>
                    <input
                      type="password"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="4-digit PIN"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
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
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-2">Select Internet Package</label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {activePackages.map((pkg) => {
                        const isSelected = (selectedPkgId || activePackages[0]?.id) === pkg.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => setSelectedPkgId(pkg.id)}
                            className={`rounded-lg border p-3 text-left transition-colors ${
                              isSelected ? 'border-teal-600 bg-teal-50/50' : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900">{pkg.name}</span>
                              <span className="font-mono text-xs font-bold text-teal-700 tabular-nums">
                                {formatUgx(pkg.priceUgx, tenant.currency)}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">
                              {pkg.downloadMbps} Mbps · {formatValidity(pkg.validityHours)} · {formatDataSize(pkg.dataLimitMb)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Money Provider</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['MTN Mobile Money', 'Airtel Money'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setPayMethod(m)}
                            className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                              payMethod === m
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {m === 'MTN Mobile Money' ? 'MTN MoMo' : 'Airtel Money'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                      <input
                        type="text"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+256 772 123 456"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Your Name (Optional)</label>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g. Samuel K."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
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

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                  <span>RADIUS &amp; RouterOS Protected</span>
                </span>
                <span>Support: {activeSite?.supportPhone || tenant.phone}</span>
              </div>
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
                      <div className="text-[11px] text-slate-500">
                        {pkg?.name || 'Hotspot Pass'}
                      </div>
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
              When a customer signs in here, Mukleinifi activates the voucher&apos;s validity timer, creates an active MikroTik session, and records a FreeRADIUS accounting <span className="font-mono">Access-Accept</span> event.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
