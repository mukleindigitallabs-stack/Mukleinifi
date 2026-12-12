import { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CreditCard,
  Globe,
  LayoutDashboard,
  Menu,
  Package,
  Router,
  Settings,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { CaptivePortalView } from './components/CaptivePortalView';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { PackagesView } from './components/PackagesView';
import { PaymentsView } from './components/PaymentsView';
import { ReportsView } from './components/ReportsView';
import { RoutersView } from './components/RoutersView';
import { SettingsAndAdminView } from './components/SettingsAndAdminView';
import { VouchersView } from './components/VouchersView';
import { useMukleinifiStore } from './store/useMukleinifiStore';

type NavKey =
  | 'dashboard'
  | 'routers'
  | 'packages'
  | 'vouchers'
  | 'customers'
  | 'payments'
  | 'reports'
  | 'portal'
  | 'settings';

const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'routers', label: 'MikroTik & RADIUS', icon: Router },
  { key: 'packages', label: 'Internet Packages', icon: Package },
  { key: 'vouchers', label: 'Vouchers', icon: Ticket },
  { key: 'customers', label: 'Customers', icon: Users },
  { key: 'payments', label: 'Payments', icon: CreditCard },
  { key: 'reports', label: 'Reports', icon: BarChart3 },
  { key: 'portal', label: 'Captive Portal', icon: Globe },
  { key: 'settings', label: 'Settings & Admin', icon: Settings },
];

export default function App() {
  const {
    store,
    currentUser,
    firebaseUser,
    cloudSyncing,
    cloudStatus,
    signInWithGoogle,
    signOutGoogle,
    syncActiveTenantToCloud,
    switchTenant,
    registerOperatorTenant,
    registerRouter,
    testRouterConnectivity,
    syncRouterVouchers,
    disconnectSession,
    createPackage,
    updatePackage,
    deletePackage,
    generateVoucherBatch,
    updateVoucherStatus,
    registerCustomer,
    recordPaymentAndLinkVoucher,
    verifyPendingPayment,
    captivePortalLogin,
    addHotspotSite,
    addStaffMember,
    updateTenantSubscription,
    resetDemoData,
  } = useMukleinifiStore();

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const activeTenant = useMemo(
    () => store.tenants.find((t) => t.id === currentUser.tenantId) || store.tenants[0],
    [currentUser.tenantId, store.tenants],
  );

  // Strict multi-tenant isolation for active workspace
  const tenantSites = useMemo(
    () => store.sites.filter((s) => s.tenantId === activeTenant.id),
    [activeTenant.id, store.sites],
  );
  const tenantRouters = useMemo(
    () => store.routers.filter((r) => r.tenantId === activeTenant.id),
    [activeTenant.id, store.routers],
  );
  const tenantEvents = useMemo(
    () => store.routerEvents.filter((e) => e.tenantId === activeTenant.id),
    [activeTenant.id, store.routerEvents],
  );
  const tenantPackages = useMemo(
    () => store.packages.filter((p) => p.tenantId === activeTenant.id),
    [activeTenant.id, store.packages],
  );
  const tenantBatches = useMemo(
    () => store.voucherBatches.filter((b) => b.tenantId === activeTenant.id),
    [activeTenant.id, store.voucherBatches],
  );
  const tenantVouchers = useMemo(
    () => store.vouchers.filter((v) => v.tenantId === activeTenant.id),
    [activeTenant.id, store.vouchers],
  );
  const tenantCustomers = useMemo(
    () => store.customers.filter((c) => c.tenantId === activeTenant.id),
    [activeTenant.id, store.customers],
  );
  const tenantSessions = useMemo(
    () => store.sessions.filter((s) => s.tenantId === activeTenant.id),
    [activeTenant.id, store.sessions],
  );
  const tenantPayments = useMemo(
    () => store.payments.filter((p) => p.tenantId === activeTenant.id),
    [activeTenant.id, store.payments],
  );
  const tenantRadiusLogs = useMemo(
    () => store.radiusLogs.filter((r) => r.tenantId === activeTenant.id),
    [activeTenant.id, store.radiusLogs],
  );
  const tenantStaff = useMemo(
    () => store.staff.filter((s) => s.tenantId === activeTenant.id),
    [activeTenant.id, store.staff],
  );

  const currentNavLabel = NAV_ITEMS.find((n) => n.key === activeNav)?.label || 'Dashboard';

  const handleNavClick = (key: NavKey) => {
    setActiveNav(key);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-navy-900 text-slate-100 border-r border-navy-800">
        <div className="flex h-16 items-center px-5 border-b border-white/10">
          <img
            src="/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png"
            alt="Mukleinifi Hotspot Billing"
            className="h-9 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="flex w-full items-center justify-between rounded-lg bg-white/6 px-3 py-2.5 text-left hover:bg-white/10 transition-colors"
          >
            <div className="min-w-0 pr-2">
              <div className="truncate text-xs font-semibold text-white">{activeTenant.name}</div>
              <div className="truncate text-[11px] text-slate-300">
                {currentUser.name} · {currentUser.role}
              </div>
            </div>
            <Building2 className="h-4 w-4 shrink-0 text-teal-300" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-navy-900 text-slate-100">
            <div className="flex h-16 items-center justify-between px-5 border-b border-white/10">
              <img
                src="/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png"
                alt="Mukleinifi Hotspot Billing"
                className="h-8 w-auto object-contain"
                referrerPolicy="no-referrer"
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNavClick(item.key)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-slate-900 truncate">{activeTenant.name}</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Switch Operator
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('vouchers')}
              className="hidden sm:inline-flex rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
            >
              Issue Vouchers
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 max-w-7xl w-full mx-auto">
          {activeNav === 'dashboard' && (
            <DashboardView
              tenant={activeTenant}
              routers={tenantRouters}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              sessions={tenantSessions}
              payments={tenantPayments}
              routerEvents={tenantEvents}
              onNavigate={(tab) => setActiveNav(tab as NavKey)}
            />
          )}

          {activeNav === 'routers' && (
            <RoutersView
              tenantId={activeTenant.id}
              routers={tenantRouters}
              sites={tenantSites}
              vouchers={tenantVouchers}
              sessions={tenantSessions}
              routerEvents={tenantEvents}
              radiusLogs={tenantRadiusLogs}
              onRegisterRouter={registerRouter}
              onTestConnectivity={testRouterConnectivity}
              onSyncVouchers={syncRouterVouchers}
              onDisconnectSession={disconnectSession}
            />
          )}

          {activeNav === 'packages' && (
            <PackagesView
              tenant={activeTenant}
              packages={tenantPackages}
              onCreatePackage={createPackage}
              onUpdatePackage={updatePackage}
              onDeletePackage={deletePackage}
            />
          )}

          {activeNav === 'vouchers' && (
            <VouchersView
              tenant={activeTenant}
              vouchers={tenantVouchers}
              batches={tenantBatches}
              packages={tenantPackages}
              sites={tenantSites}
              routers={tenantRouters}
              onGenerateBatch={generateVoucherBatch}
              onUpdateVoucherStatus={updateVoucherStatus}
              onSyncRouterVouchers={syncRouterVouchers}
            />
          )}

          {activeNav === 'customers' && (
            <CustomersView
              tenant={activeTenant}
              customers={tenantCustomers}
              sites={tenantSites}
              vouchers={tenantVouchers}
              payments={tenantPayments}
              sessions={tenantSessions}
              onRegisterCustomer={registerCustomer}
            />
          )}

          {activeNav === 'payments' && (
            <PaymentsView
              tenant={activeTenant}
              payments={tenantPayments}
              packages={tenantPackages}
              sites={tenantSites}
              routers={tenantRouters}
              vouchers={tenantVouchers}
              onRecordPayment={recordPaymentAndLinkVoucher}
              onVerifyPending={verifyPendingPayment}
            />
          )}

          {activeNav === 'reports' && (
            <ReportsView
              tenant={activeTenant}
              routers={tenantRouters}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              payments={tenantPayments}
              customers={tenantCustomers}
              sessions={tenantSessions}
            />
          )}

          {activeNav === 'portal' && (
            <CaptivePortalView
              tenant={activeTenant}
              sites={tenantSites}
              routers={tenantRouters}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              onVoucherLogin={captivePortalLogin}
              onPurchasePackage={recordPaymentAndLinkVoucher}
              onDisconnectSession={disconnectSession}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsAndAdminView
              currentUser={currentUser}
              activeTenant={activeTenant}
              allTenants={store.tenants}
              allRouters={store.routers}
              allPayments={store.payments}
              sites={tenantSites}
              staff={tenantStaff}
              auditLogs={store.auditLogs}
              onAddSite={addHotspotSite}
              onAddStaff={addStaffMember}
              onUpdateSubscription={updateTenantSubscription}
              onSwitchTenant={switchTenant}
              onResetDemoData={resetDemoData}
            />
          )}
        </main>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        tenants={store.tenants}
        activeTenantId={activeTenant.id}
        firebaseUser={firebaseUser}
        cloudSyncing={cloudSyncing}
        cloudStatus={cloudStatus}
        onSignInGoogle={signInWithGoogle}
        onSignOutGoogle={signOutGoogle}
        onSyncToCloud={syncActiveTenantToCloud}
        onSelectTenant={switchTenant}
        onRegisterTenant={registerOperatorTenant}
      />
    </div>
  );
}
