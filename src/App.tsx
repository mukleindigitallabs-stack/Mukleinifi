import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import {
  Building2,
  ChevronDown,
  Eye,
  EyeOff,
  Headphones,
  LifeBuoy,
  Menu,
  MessageCircle,
  Monitor,
  Phone,
  Router,
  Search,
  Settings,
  Sun,
  Ticket,
  Moon,
  UserRound,
  BookOpen,
  LogOut,
  Users,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { AccountAccessPage } from './components/AccountAccessPage';
import { LandingPage } from './components/LandingPage';
import {
  BillingSubscriptionView,
  InvoicesReceiptsView,
  SubscriptionPaymentHistoryView,
} from './components/BillingModuleViews';
import { CaptivePortalView } from './components/CaptivePortalView';
import {
  AdvertisementsView,
  CampaignsView,
  MessagesView,
  TicketsView,
} from './components/CommunicationModuleViews';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import {
  AccessPointsView,
  EquipmentView,
  LoadBalancingView,
} from './components/DevicesModuleViews';
import {
  ExpensesView,
  FinancialAnalyticsView,
  ReferralsView,
  RevenueHistoryView,
  SaccoSavingsView,
  VoucherAgentsView,
  WithdrawalsView,
} from './components/FinanceModuleViews';
import { PackagesView } from './components/PackagesView';
import { PaymentsView } from './components/PaymentsView';
import { ReportsView } from './components/ReportsView';
import { RoutersView } from './components/RoutersView';
import { SettingsAndAdminView, type SettingsTabId } from './components/SettingsAndAdminView';
import { MyProfileView } from './components/MyProfileView';
import { Sidebar } from './components/Sidebar';
import { SuperAdminConsoleView } from './components/SuperAdminConsoleView';
import { AccessRolesView, SystemUsersView } from './components/SystemAccessViews';
import {
  ActiveUsersView,
  BlockedDevicesView,
  CustomerAnalyticsView,
  ExpiredUsersView,
  FeedbackView,
  IpBindingsView,
  LeadsView,
  LoyaltyPointsView,
  PppoeUsersView,
} from './components/UsersModuleViews';
import { VouchersView } from './components/VouchersView';
import { MENU, SUPERADMIN_MENU_SECTION, getMenuForRole } from './config/sidebarMenu';
import { isBootstrapSuperAdminAddress } from './config/superAdmin';
import { PrivacyProvider, usePrivacy } from './context/PrivacyContext';
import { createDefaultTenantSettings } from './data/seedData';
import { useMukleinifiStore } from './store/useMukleinifiStore';
import { auth } from './firebase';

type AppPage = 'landing' | 'account' | 'workspace';

function AppShell({ page, onPageChange }: { page: AppPage; onPageChange: (page: AppPage) => void }) {
  const {
    store,
    currentUser,
    firebaseUser,
    authReady,
    cloudSyncing,
    cloudStatus,
    adminRegistry,
    signInWithGoogle,
    signOutGoogle,
    refreshAuthSession,
    updateOwnProfile,
    grantSuperAdmin,
    revokeSuperAdmin,
    syncActiveTenantToCloud,
    switchTenant,
    registerOperatorTenant,
    registerRouter,
    createRouterSetupLink,
    getRouterSetupStatus,
    revokeRouterSetupLink,
    markRouterLinked,
    testRouterConnectivity,
    syncRouterVouchers,
    disconnectSession,
    createPackage,
    updatePackage,
    deletePackage,
    generateVoucherBatch,
    assignVouchersToAgent,
    updateVoucherStatus,
    registerCustomer,
    updateCustomerStatus,
    recordPaymentAndLinkVoucher,
    verifyPendingPayment,
    failPendingPayment,
    checkMobileMoneyPaymentStatus,
    captivePortalLogin,
    createIpBinding,
    deleteIpBinding,
    createPppoeUser,
    updatePppoeUser,
    refreshPppoeStatuses,
    blockDevice,
    unblockDevice,
    adjustLoyaltyPoints,
    submitFeedback,
    toggleFeedbackReviewed,
    addLead,
    updateLeadStatus,
    addExpense,
    deleteExpense,
    createVoucherAgent,
    recordAgentSettlement,
    requestWithdrawal,
    refreshWithdrawalStatus,
    connectSacco,
    addSaccoInstruction,
    addSaccoDestination,
    transferToSacco,
    withdrawReferralEarnings,
    addAccessPoint,
    deleteAccessPoint,
    addEquipment,
    deleteEquipment,
    addLoadBalancingRule,
    toggleLoadBalancingRule,
    addAdvertisement,
    toggleAdvertisement,
    sendMessage,
    createCampaign,
    createTicket,
    updateTicketStatus,
    paySubscription,
    logReportDownload,
    updateTenantSettings,
    updateAccessRolePermissions,
    addHotspotSite,
    addStaffMember,
    updateStaffMember,
    updateTenantSubscription,
  } = useMukleinifiStore();

  const { hideAmounts, toggleHideAmounts } = usePrivacy();
  const isSuperAdmin = currentUser.role === 'SuperAdmin';

  const [activeId, setActiveId] = useState<string>('dashboard');
  const [sellPackageId, setSellPackageId] = useState<string | undefined>();
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId | undefined>(undefined);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [onboardingCreateTenant, setOnboardingCreateTenant] = useState(false);
  const [showSuperAdminProfile, setShowSuperAdminProfile] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);

  // Header controls state
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [appearance, setAppearance] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      return (localStorage.getItem('mukleinifi_appearance') as 'light' | 'dark' | 'system') || 'system';
    } catch {
      return 'system';
    }
  });
  const headerRightRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyAppearance = () => {
      document.documentElement.dataset.theme =
        appearance === 'system' ? (media.matches ? 'dark' : 'light') : appearance;
    };
    applyAppearance();
    media.addEventListener('change', applyAppearance);
    return () => media.removeEventListener('change', applyAppearance);
  }, [appearance]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setSupportOpen(false);
        setAvatarMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (headerRightRef.current && !headerRightRef.current.contains(target)) {
        setSupportOpen(false);
        setAvatarMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, []);

  const [onboardingBusiness, setOnboardingBusiness] = useState('');
  const [onboardingPhone, setOnboardingPhone] = useState('');
  const [onboardingCity, setOnboardingCity] = useState('');
  const [onboardingSite, setOnboardingSite] = useState('');
  const [onboardingPlan, setOnboardingPlan] = useState<'Starter' | 'Growth' | 'Enterprise'>('Starter');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const activeTenant = useMemo(
    () => store.tenants.find((t) => t.id === currentUser.tenantId) || store.tenants[0] || null,
    [currentUser.tenantId, store.tenants],
  );

  const activeSettings = useMemo(
    () =>
      activeTenant
        ? store.tenantSettings[activeTenant.id] || createDefaultTenantSettings(activeTenant)
        : null,
    [activeTenant, store.tenantSettings],
  );

  const activeTenantId = activeTenant?.id || '';

  // Strict multi-tenant isolation for active workspace
  const tenantSites = useMemo(
    () => store.sites.filter((s) => s.tenantId === activeTenantId),
    [activeTenantId, store.sites],
  );
  const tenantRouters = useMemo(
    () => store.routers.filter((r) => r.tenantId === activeTenantId),
    [activeTenantId, store.routers],
  );
  const tenantEvents = useMemo(
    () => store.routerEvents.filter((e) => e.tenantId === activeTenantId),
    [activeTenantId, store.routerEvents],
  );
  const tenantPackages = useMemo(
    () => store.packages.filter((p) => p.tenantId === activeTenantId),
    [activeTenantId, store.packages],
  );
  const tenantBatches = useMemo(
    () => store.voucherBatches.filter((b) => b.tenantId === activeTenantId),
    [activeTenantId, store.voucherBatches],
  );
  const tenantVouchers = useMemo(
    () => store.vouchers.filter((v) => v.tenantId === activeTenantId),
    [activeTenantId, store.vouchers],
  );
  const tenantCustomers = useMemo(
    () => store.customers.filter((c) => c.tenantId === activeTenantId),
    [activeTenantId, store.customers],
  );
  const tenantSessions = useMemo(
    () => store.sessions.filter((s) => s.tenantId === activeTenantId),
    [activeTenantId, store.sessions],
  );
  const tenantPayments = useMemo(
    () => store.payments.filter((p) => p.tenantId === activeTenantId),
    [activeTenantId, store.payments],
  );
  const tenantRadiusLogs = useMemo(
    () => store.radiusLogs.filter((r) => r.tenantId === activeTenantId),
    [activeTenantId, store.radiusLogs],
  );
  const tenantStaff = useMemo(
    () => store.staff.filter((s) => s.tenantId === activeTenantId),
    [activeTenantId, store.staff],
  );
  const tenantIpBindings = useMemo(
    () => store.ipBindings.filter((b) => b.tenantId === activeTenantId),
    [activeTenantId, store.ipBindings],
  );
  const tenantPppoeUsers = useMemo(
    () => store.pppoeUsers.filter((u) => u.tenantId === activeTenantId),
    [activeTenantId, store.pppoeUsers],
  );
  const tenantBlockedDevices = useMemo(
    () => store.blockedDevices.filter((d) => d.tenantId === activeTenantId),
    [activeTenantId, store.blockedDevices],
  );
  const tenantLoyaltyTx = useMemo(
    () => store.loyaltyTransactions.filter((t) => t.tenantId === activeTenantId),
    [activeTenantId, store.loyaltyTransactions],
  );
  const tenantFeedbacks = useMemo(
    () => store.feedbacks.filter((f) => f.tenantId === activeTenantId),
    [activeTenantId, store.feedbacks],
  );
  const tenantLeads = useMemo(
    () => store.leads.filter((l) => l.tenantId === activeTenantId),
    [activeTenantId, store.leads],
  );
  const tenantExpenses = useMemo(
    () => store.expenses.filter((e) => e.tenantId === activeTenantId),
    [activeTenantId, store.expenses],
  );
  const tenantAgents = useMemo(
    () => store.voucherAgents.filter((a) => a.tenantId === activeTenantId),
    [activeTenantId, store.voucherAgents],
  );
  const tenantWithdrawals = useMemo(
    () => store.withdrawals.filter((w) => w.tenantId === activeTenantId),
    [activeTenantId, store.withdrawals],
  );
  const tenantReferrals = useMemo(
    () => store.referrals.filter((r) => r.tenantId === activeTenantId),
    [activeTenantId, store.referrals],
  );
  const tenantReferralWithdrawals = useMemo(
    () => store.referralWithdrawals.filter((w) => w.tenantId === activeTenantId),
    [activeTenantId, store.referralWithdrawals],
  );
  const tenantAccessPoints = useMemo(
    () => store.accessPoints.filter((ap) => ap.tenantId === activeTenantId),
    [activeTenantId, store.accessPoints],
  );
  const tenantEquipment = useMemo(
    () => store.equipment.filter((eq) => eq.tenantId === activeTenantId),
    [activeTenantId, store.equipment],
  );
  const tenantLoadBalancing = useMemo(
    () => store.loadBalancingRules.filter((r) => r.tenantId === activeTenantId),
    [activeTenantId, store.loadBalancingRules],
  );
  const tenantAds = useMemo(
    () => store.advertisements.filter((a) => a.tenantId === activeTenantId),
    [activeTenantId, store.advertisements],
  );
  const tenantMessages = useMemo(
    () => store.messages.filter((m) => m.tenantId === activeTenantId),
    [activeTenantId, store.messages],
  );
  const tenantCampaigns = useMemo(
    () => store.campaigns.filter((c) => c.tenantId === activeTenantId),
    [activeTenantId, store.campaigns],
  );
  const tenantTickets = useMemo(
    () => store.tickets.filter((t) => t.tenantId === activeTenantId),
    [activeTenantId, store.tickets],
  );
  const tenantSubPayments = useMemo(
    () => store.subscriptionPayments.filter((p) => p.tenantId === activeTenantId),
    [activeTenantId, store.subscriptionPayments],
  );
  const tenantBillingDocs = useMemo(
    () => store.billingDocuments.filter((d) => d.tenantId === activeTenantId),
    [activeTenantId, store.billingDocuments],
  );
  const tenantReportDownloads = useMemo(
    () => store.reportDownloads.filter((d) => d.tenantId === activeTenantId),
    [activeTenantId, store.reportDownloads],
  );
  const tenantSaccoState = useMemo(
    () => ({
      ...store.saccoState,
      instructions: store.saccoState.instructions.filter((i) => i.tenantId === activeTenantId),
      destinations: store.saccoState.destinations.filter((d) => d.tenantId === activeTenantId),
      transfers: store.saccoState.transfers.filter((t) => t.tenantId === activeTenantId),
    }),
    [activeTenantId, store.saccoState],
  );
  const availableOnlineBalance = useMemo(() => {
    const collected = tenantPayments
      .filter((p) => p.status === 'Confirmed' && p.method !== 'Manual Cash')
      .reduce((sum, p) => sum + p.amountUgx, 0);
    const withdrawn = tenantWithdrawals
      .filter((w) => w.status === 'Completed' || w.status === 'Pending')
      .reduce((sum, w) => sum + w.amountUgx, 0);
    const saccoTransferred = tenantSaccoState.transfers.reduce((sum, t) => sum + t.amountUgx, 0);
    return Math.max(0, collected - withdrawn - saccoTransferred);
  }, [tenantPayments, tenantSaccoState.transfers, tenantWithdrawals]);

  // Live badge counts passed to the Sidebar `counts` prop
  const sidebarCounts = useMemo<Partial<Record<string, number>>>(
    () => ({
      'active-users': tenantSessions.length,
      customers: tenantCustomers.length,
      expired: tenantVouchers.filter((v) => v.status === 'Expired').length,
      'ip-bindings': tenantIpBindings.length,
      'pppoe-users': tenantPppoeUsers.length,
      packages: tenantPackages.filter((p) => p.active).length,
      vouchers: tenantVouchers.filter((v) => v.status === 'Unused').length,
      payments: tenantPayments.filter((p) => p.status === 'Pending').length,
      mikrotik: tenantRouters.length,
      'access-points': tenantAccessPoints.length,
      equipment: tenantEquipment.length,
      messages: tenantMessages.length,
      'support-tickets': tenantTickets.filter((t) => t.status === 'Open').length,
    }),
    [
      tenantAccessPoints.length,
      tenantCustomers.length,
      tenantEquipment.length,
      tenantIpBindings.length,
      tenantMessages.length,
      tenantPackages,
      tenantPayments,
      tenantPppoeUsers.length,
      tenantRouters.length,
      tenantSessions.length,
      tenantTickets,
      tenantVouchers,
    ],
  );

  const roleMenu = useMemo(() => getMenuForRole(currentUser.role), [currentUser.role]);

  useEffect(() => {
    if (!isSuperAdmin && activeId === 'super-admin') {
      setActiveId('dashboard');
    }
  }, [activeId, isSuperAdmin]);

  const activeMenuMeta = useMemo(() => {
    for (const sec of roleMenu) {
      const found = sec.items.find((item) => item.id === activeId);
      if (found) {
        return { item: found, sectionTitle: sec.title || 'Overview' };
      }
    }
    if (isSuperAdmin && activeId === 'super-admin') {
      return {
        item: SUPERADMIN_MENU_SECTION.items[0],
        sectionTitle: SUPERADMIN_MENU_SECTION.title || 'Platform Admin',
      };
    }
    if (activeId === 'profile') {
      return {
        item: { id: 'profile', label: 'My Profile', icon: UserRound },
        sectionTitle: 'Account',
      };
    }
    if (activeId === 'portal' || activeId === 'captive-portal') {
      return {
        item: { id: 'captive-portal', label: 'Captive Portal', icon: MENU[0].items[0].icon },
        sectionTitle: 'Self-Service',
      };
    }
    return { item: MENU[0].items[0], sectionTitle: 'Overview' };
  }, [activeId, isSuperAdmin, roleMenu]);

  const handleNavigate = (id: string) => {
    if (id === 'super-admin' && !isSuperAdmin) {
      setActiveId('dashboard');
      return;
    }
    if (id !== 'settings') {
      setSettingsInitialTab(undefined);
    }
    setActiveId(id);
    setSearchFocused(false);
    setSupportOpen(false);
    setAvatarMenuOpen(false);
  };

  const handleSellPackage = (packageId: string) => {
    setSellPackageId(packageId);
    handleNavigate('payments');
  };

  useEffect(() => {
    if (activeId === 'payments' && sellPackageId) setSellPackageId(undefined);
  }, [activeId, sellPackageId]);

  // Live Global Search index across routes, customers, vouchers, and routers
  const globalSearchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];

    const results: Array<{
      key: string;
      title: string;
      subtitle: string;
      category: string;
      targetId: string;
    }> = [];

    for (const sec of roleMenu) {
      for (const item of sec.items) {
        if (
          item.label.toLowerCase().includes(q) ||
          (sec.title && sec.title.toLowerCase().includes(q))
        ) {
          results.push({
            key: `route-${item.id}`,
            title: item.label,
            subtitle: sec.title || 'Overview',
            category: 'Page',
            targetId: item.id,
          });
        }
      }
    }

    if ('my profile'.includes(q) || 'account'.includes(q)) {
      results.push({
        key: 'route-profile',
        title: 'My Profile',
        subtitle: `${currentUser.name} · Account`,
        category: 'Page',
        targetId: 'profile',
      });
    }

    for (const c of tenantCustomers) {
      if (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.usernameCode || '').toLowerCase().includes(q)
      ) {
        results.push({
          key: `cust-${c.id}`,
          title: c.name,
          subtitle: `${c.phone} · ${c.status || 'Active'}`,
          category: 'Customer',
          targetId: 'customers',
        });
      }
    }

    for (const v of tenantVouchers) {
      if (v.code.toLowerCase().includes(q)) {
        const pkg = tenantPackages.find((p) => p.id === v.packageId);
        results.push({
          key: `vouch-${v.id}`,
          title: v.code,
          subtitle: `${pkg?.name || 'Voucher'} · ${v.status}`,
          category: 'Voucher',
          targetId: 'vouchers',
        });
      }
    }

    for (const r of tenantRouters) {
      if (r.name.toLowerCase().includes(q) || r.host.toLowerCase().includes(q)) {
        results.push({
          key: `rtr-${r.id}`,
          title: r.name,
          subtitle: `${r.host} · ${r.status}`,
          category: 'MikroTik',
          targetId: 'mikrotik',
        });
      }
    }

    for (const p of tenantPackages) {
      if (p.name.toLowerCase().includes(q)) {
        results.push({
          key: `pkg-${p.id}`,
          title: p.name,
          subtitle: `${p.validityHours}h · ${p.downloadMbps} Mbps`,
          category: 'Package',
          targetId: 'packages',
        });
      }
    }

    return results.slice(0, 10);
  }, [globalQuery, roleMenu, tenantCustomers, tenantPackages, tenantRouters, tenantVouchers]);

  if (page === 'landing') {
    return <LandingPage onGetStarted={() => onPageChange('account')} />;
  }

  if (page === 'account') {
    return (
      <AccountAccessPage
        onBack={() => onPageChange('landing')}
        onCreateAccount={async ({ email, firstName, lastName, password }) => {
          const fullName = `${firstName} ${lastName}`.trim();
          const credential = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(credential.user, { displayName: fullName });
          void sendEmailVerification(credential.user).catch(() => undefined);
          onPageChange('workspace');
        }}
        onLogin={async (email, password) => {
          await signInWithEmailAndPassword(auth, email, password);
          onPageChange('workspace');
        }}
        onGoogleSignIn={async () => {
          await signInWithGoogle();
          onPageChange('workspace');
        }}
        onResetPassword={(email) => sendPasswordResetEmail(auth, email)}
      />
    );
  }

  if (!authReady || cloudSyncing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="rounded-2xl border border-slate-200 bg-white px-8 py-6 text-center shadow-sm">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-slate-700">Loading your Mukleinifi workspace…</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <AccountAccessPage
        onBack={() => onPageChange('landing')}
        onCreateAccount={async ({ email, firstName, lastName, password }) => {
          const fullName = `${firstName} ${lastName}`.trim();
          const credential = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(credential.user, { displayName: fullName });
          void sendEmailVerification(credential.user).catch(() => undefined);
          onPageChange('workspace');
        }}
        onLogin={async (email, password) => {
          await signInWithEmailAndPassword(auth, email, password);
          onPageChange('workspace');
        }}
        onGoogleSignIn={async () => {
          await signInWithGoogle();
          onPageChange('workspace');
        }}
        onResetPassword={(email) => sendPasswordResetEmail(auth, email)}
      />
    );
  }

  const needsBootstrapVerification =
    isBootstrapSuperAdminAddress(firebaseUser.email) && !firebaseUser.emailVerified;

  const verificationBanner = needsBootstrapVerification ? (
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="font-semibold">Email verification required for Super Admin privileges</div>
        <div className="text-amber-800">
          Verify <span className="font-mono">{firebaseUser.email}</span> (or sign in with Google) so Firestore rules grant full Super Admin access.
          {verificationMsg ? ` ${verificationMsg}` : ''}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={async () => {
            try {
              await sendEmailVerification(firebaseUser);
              setVerificationMsg('Verification email sent.');
            } catch (err) {
              setVerificationMsg(err instanceof Error ? err.message : 'Unable to send verification email.');
            }
          }}
          className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
        >
          Resend verification email
        </button>
        <button
          type="button"
          onClick={async () => {
            const verified = await refreshAuthSession();
            setVerificationMsg(
              verified
                ? 'Email verified — Super Admin privileges active.'
                : 'Not verified yet. Open the verification link in your inbox first.',
            );
          }}
          className="rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
        >
          Refresh Admin Status
        </button>
      </div>
    </div>
  ) : null;

  if (!activeTenant || !activeSettings) {
    if (isSuperAdmin && !onboardingCreateTenant) {
      return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-8">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">Mukleinifi Platform Super Admin</div>
                <div className="text-xs text-slate-500">
                  Signed in as {currentUser.name} ({firebaseUser.email})
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSuperAdminProfile((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <UserRound className="h-3.5 w-3.5 text-slate-500" />
                  <span>{showSuperAdminProfile ? 'Super Admin Console' : 'My Profile'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOnboardingCreateTenant(true)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Create Own Operator Workspace
                </button>
                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Sign out
                </button>
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 space-y-6">
            {verificationBanner}
            {showSuperAdminProfile ? (
              <MyProfileView
                currentUser={currentUser}
                firebaseUser={firebaseUser}
                activeTenant={null}
                settings={null}
                allTenants={store.tenants}
                cloudStatus={cloudStatus}
                onUpdateProfile={updateOwnProfile}
                onRefreshSession={refreshAuthSession}
                onSignOut={signOutGoogle}
                onBack={() => setShowSuperAdminProfile(false)}
              />
            ) : (
              <SuperAdminConsoleView
                currentUser={currentUser}
                allTenants={store.tenants}
                allRouters={store.routers}
                allPayments={store.payments}
                allWithdrawals={store.withdrawals}
                auditLogs={store.auditLogs}
                adminRegistry={adminRegistry}
                onUpdateSubscription={updateTenantSubscription}
                onSwitchTenant={switchTenant}
                onCreateOperatorTenant={registerOperatorTenant}
                onGrantAdmin={grantSuperAdmin}
                onRevokeAdmin={revokeSuperAdmin}
                onNavigateToWorkspaceView={handleNavigate}
              />
            )}
          </main>
        </div>
      );
    }

    const handleCreateWorkspace = (e: React.FormEvent) => {
      e.preventDefault();
      setOnboardingError(null);
      if (!onboardingBusiness.trim() || onboardingPhone.trim().length < 4) {
        setOnboardingError('Enter a business name and a valid phone number (at least 4 characters).');
        return;
      }
      registerOperatorTenant({
        businessName: onboardingBusiness.trim(),
        ownerName: firebaseUser.displayName || currentUser.name || firebaseUser.email || 'Operator',
        email: firebaseUser.email || currentUser.email || '',
        phone: onboardingPhone.trim(),
        city: onboardingCity.trim() || 'Kampala',
        siteName: onboardingSite.trim() || 'Main Hotspot Site',
        plan: onboardingPlan,
      });
    };

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 gap-4">
        {verificationBanner && <div className="w-full max-w-lg">{verificationBanner}</div>}
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Create Operator Workspace</h1>
              <p className="mt-1 text-xs text-slate-500">
                Signed in as {firebaseUser.email}. Set up your ISP or hotspot business to begin.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setOnboardingCreateTenant(false)}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                >
                  Super Admin Console
                </button>
              )}
              <button
                type="button"
                onClick={() => void signOutGoogle()}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Sign out
              </button>
            </div>
          </div>

          <form onSubmit={handleCreateWorkspace} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business / ISP Name</label>
              <input
                type="text"
                required
                value={onboardingBusiness}
                onChange={(e) => setOnboardingBusiness(e.target.value)}
                placeholder="e.g. Metro Fiber & Wi-Fi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Support / Business Phone</label>
                <input
                  type="tel"
                  required
                  value={onboardingPhone}
                  onChange={(e) => setOnboardingPhone(e.target.value)}
                  placeholder="+256 772 000 000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input
                  type="text"
                  value={onboardingCity}
                  onChange={(e) => setOnboardingCity(e.target.value)}
                  placeholder="Kampala"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">First Hotspot Site</label>
                <input
                  type="text"
                  value={onboardingSite}
                  onChange={(e) => setOnboardingSite(e.target.value)}
                  placeholder="e.g. Central Plaza"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subscription Plan</label>
                <select
                  value={onboardingPlan}
                  onChange={(e) => setOnboardingPlan(e.target.value as 'Starter' | 'Growth' | 'Enterprise')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="Starter">Starter (3 routers)</option>
                  <option value="Growth">Growth (10 routers)</option>
                  <option value="Enterprise">Enterprise (30 routers)</option>
                </select>
              </div>
            </div>
            {onboardingError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {onboardingError}
              </div>
            )}
            <button
              type="submit"
              className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Create Workspace
            </button>
          </form>
        </div>
      </div>
    );
  }

  const avatarInitial =
    (activeTenant.name || currentUser.name || 'M').trim().charAt(0).toUpperCase() || 'M';

  const isInspectingOtherTenant =
    isSuperAdmin && Boolean(activeTenant.ownerUid) && activeTenant.ownerUid !== firebaseUser.uid;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeId={activeId}
        onNavigate={handleNavigate}
        counts={sidebarCounts}
        sections={roleMenu}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        footer={
          <div className="flex w-full items-center justify-between rounded-lg bg-white/6 px-3 py-2.5 text-left">
            <div className="min-w-0 pr-2">
              <div className="truncate text-xs font-semibold text-white">{activeTenant.name}</div>
              <div className="truncate text-[11px] text-slate-300">
                {currentUser.name} · {currentUser.role}
              </div>
            </div>
            <Building2 className="h-4 w-4 shrink-0 text-teal-300" />
          </div>
        }
      />

      {/* Main Content Shell (offset by fixed 300px sidebar on lg+) */}
      <div className="flex-1 lg:pl-[300px] flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-slate-900 truncate">{activeTenant.name}</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">{activeMenuMeta.item.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Global Search */}
            <div ref={searchContainerRef} className="relative hidden md:block w-56 lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Search..."
                aria-label="Global workspace search"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/80 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}

              {searchFocused && globalQuery.trim().length > 0 && (
                <div className="absolute right-0 top-full mt-1.5 w-80 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-30">
                  {globalSearchResults.length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs text-slate-500">
                      No matching pages, customers, vouchers, or routers.
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {globalSearchResults.map((res) => (
                        <button
                          key={res.key}
                          type="button"
                          onClick={() => {
                            handleNavigate(res.targetId);
                            setGlobalQuery('');
                          }}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900">
                              {res.title}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">{res.subtitle}</div>
                          </div>
                          <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {res.category}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Privacy Toggle + Support + Operator Avatar */}
            <div ref={headerRightRef} className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={toggleHideAmounts}
                aria-label={hideAmounts ? 'Show financial amounts' : 'Hide financial amounts'}
                title={hideAmounts ? 'Show financial amounts' : 'Hide financial amounts'}
                className={`rounded-lg border p-2 transition-colors ${
                  hideAmounts
                    ? 'border-teal-200 bg-teal-50 text-teal-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {hideAmounts ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen((p) => !p);
                    setAvatarMenuOpen(false);
                  }}
                  aria-expanded={supportOpen}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LifeBuoy className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Support</span>
                  <ChevronDown className="h-3 w-3 text-slate-400" />
                </button>

                {supportOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg z-30">
                    <div className="px-3 py-2 border-b border-slate-100">
                      <div className="text-xs font-semibold text-slate-900">Mukleinifi Operator Desk</div>
                      <div className="text-[11px] text-slate-500">24/7 MikroTik &amp; MoMo support</div>
                    </div>
                    <div className="mt-1 space-y-0.5 text-xs">
                      <a
                        href={`https://wa.me/${activeSettings.whatsappSupportPhone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setSupportOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">WhatsApp Desk</div>
                          <div className="font-mono text-[11px] text-slate-500 truncate">
                            {activeSettings.whatsappSupportPhone}
                          </div>
                        </div>
                      </a>
                      <a
                        href={`tel:${activeSettings.supportPhonePrimary.replace(/\s+/g, '')}`}
                        onClick={() => setSupportOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                      >
                        <Phone className="h-3.5 w-3.5 text-teal-600" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900">Support Line</div>
                          <div className="font-mono text-[11px] text-slate-500 truncate">
                            {activeSettings.supportPhonePrimary}
                          </div>
                        </div>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleNavigate('mikrotik')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                      >
                        <Router className="h-3.5 w-3.5 text-slate-500" />
                        <span>MikroTik Router Diagnostics</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('support-tickets')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                      >
                        <Ticket className="h-3.5 w-3.5 text-slate-500" />
                        <span>Open Support Ticket</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAvatarMenuOpen((p) => !p);
                    setSupportOpen(false);
                  }}
                  aria-expanded={avatarMenuOpen}
                  aria-label="Operator profile menu"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                >
                  {avatarInitial}
                </button>

                {avatarMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg z-30">
                    <div className="px-3 py-2 border-b border-slate-100 mb-1">
                      <div className="truncate text-xs font-semibold text-slate-900">
                        {firebaseUser.displayName || currentUser.name || 'Operator'}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {firebaseUser.email || currentUser.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('profile')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <UserRound className="h-3.5 w-3.5 text-slate-500" />
                      <span>My Profile</span>
                    </button>
                    <div className="my-1 flex items-center justify-center gap-1 border-y border-slate-100 py-1.5" aria-label="Appearance">
                      {([
                        { id: 'light', label: 'Light appearance', Icon: Sun },
                        { id: 'dark', label: 'Dark appearance', Icon: Moon },
                        { id: 'system', label: 'System appearance', Icon: Monitor },
                      ] as const).map(({ id, label, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          aria-label={label}
                          aria-pressed={appearance === id}
                          onClick={() => {
                            setAppearance(id);
                            try { localStorage.setItem('mukleinifi_appearance', id); } catch { /* Ignore storage errors */ }
                          }}
                          className={`flex h-8 w-10 items-center justify-center rounded-md transition-colors ${appearance === id ? 'bg-teal-50 text-teal-700' : 'text-slate-500 hover:bg-slate-50'}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                    <div className="space-y-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => handleNavigate('settings')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                      >
                        <Settings className="h-3.5 w-3.5 text-slate-500" />
                        <span>Settings</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('system-users')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                      >
                        <Users className="h-3.5 w-3.5 text-slate-500" />
                        <span>System Users</span>
                      </button>
                      <a
                        href="/README.md"
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setAvatarMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-slate-500" />
                        <span>Documentation</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleNavigate('support-tickets')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                      >
                        <Headphones className="h-3.5 w-3.5 text-slate-500" />
                        <span>Contact Support</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarMenuOpen(false);
                          void signOutGoogle();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-slate-700 hover:bg-slate-50"
                      >
                        <LogOut className="h-3.5 w-3.5 text-slate-500" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-8 max-w-7xl w-full mx-auto space-y-6">
          {verificationBanner}

          {isInspectingOtherTenant && activeId !== 'super-admin' && (
            <div className="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-950 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="font-semibold">Super Admin inspecting operator:</span>{' '}
                <span>{activeTenant.name}</span>
              </div>
              <button
                type="button"
                onClick={() => handleNavigate('super-admin')}
                className="self-start rounded-lg bg-teal-700 px-3 py-1 font-semibold text-white hover:bg-teal-800 sm:self-auto"
              >
                Return to Super Admin Console
              </button>
            </div>
          )}

          {activeId === 'super-admin' && isSuperAdmin && (
            <SuperAdminConsoleView
              currentUser={currentUser}
              activeTenantId={activeTenant.id}
              allTenants={store.tenants}
              allRouters={store.routers}
              allPayments={store.payments}
              allWithdrawals={store.withdrawals}
              auditLogs={store.auditLogs}
              adminRegistry={adminRegistry}
              onUpdateSubscription={updateTenantSubscription}
              onSwitchTenant={switchTenant}
              onCreateOperatorTenant={registerOperatorTenant}
              onGrantAdmin={grantSuperAdmin}
              onRevokeAdmin={revokeSuperAdmin}
              onNavigateToWorkspaceView={handleNavigate}
            />
          )}

          {activeId === 'dashboard' && (
            <DashboardView
              tenant={activeTenant}
              routers={tenantRouters}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              sessions={tenantSessions}
              payments={tenantPayments}
              routerEvents={tenantEvents}
              onNavigate={(tab) =>
                handleNavigate(
                  tab === 'routers' ? 'mikrotik' : tab === 'portal' ? 'captive-portal' : tab,
                )
              }
            />
          )}

          {/* Users Section */}
          {activeId === 'active-users' && (
            <ActiveUsersView
              tenant={activeTenant}
              sessions={tenantSessions}
              vouchers={tenantVouchers}
              packages={tenantPackages}
              routers={tenantRouters}
              customers={tenantCustomers}
              onDisconnectSession={disconnectSession}
            />
          )}

          {activeId === 'customers' && (
            <CustomersView
              tenant={activeTenant}
              customers={tenantCustomers}
              sites={tenantSites}
              vouchers={tenantVouchers}
              payments={tenantPayments}
              sessions={tenantSessions}
              onRegisterCustomer={registerCustomer}
              onUpdateCustomerStatus={updateCustomerStatus}
            />
          )}

          {activeId === 'expired' && (
            <ExpiredUsersView
              vouchers={tenantVouchers}
              packages={tenantPackages}
              customers={tenantCustomers}
              onReactivateVoucher={updateVoucherStatus}
            />
          )}

          {activeId === 'ip-bindings' && (
            <IpBindingsView
              tenantId={activeTenant.id}
              bindings={tenantIpBindings}
              routers={tenantRouters}
              onCreateBinding={createIpBinding}
              onDeleteBinding={deleteIpBinding}
            />
          )}

          {activeId === 'pppoe-users' && (
            <PppoeUsersView
              tenantId={activeTenant.id}
              pppoeUsers={tenantPppoeUsers}
              packages={tenantPackages}
              routers={tenantRouters}
              onCreatePppoeUser={createPppoeUser}
              onUpdatePppoeUser={updatePppoeUser}
              onRefreshStatuses={refreshPppoeStatuses}
            />
          )}

          {activeId === 'blocked-devices' && (
            <BlockedDevicesView
              tenantId={activeTenant.id}
              blockedDevices={tenantBlockedDevices}
              routers={tenantRouters}
              onBlockDevice={blockDevice}
              onUnblockDevice={unblockDevice}
            />
          )}

          {activeId === 'loyalty-points' && (
            <LoyaltyPointsView
              tenant={activeTenant}
              customers={tenantCustomers}
              transactions={tenantLoyaltyTx}
              onAdjustPoints={adjustLoyaltyPoints}
            />
          )}

          {activeId === 'feedback' && (
            <FeedbackView
              feedbacks={tenantFeedbacks}
              sites={tenantSites}
              onToggleReviewed={toggleFeedbackReviewed}
            />
          )}

          {activeId === 'leads' && (
            <LeadsView
              tenant={activeTenant}
              leads={tenantLeads}
              sites={tenantSites}
              onAddLead={addLead}
              onUpdateLeadStatus={updateLeadStatus}
            />
          )}

          {activeId === 'users-analytics' && (
            <CustomerAnalyticsView
              tenant={activeTenant}
              customers={tenantCustomers}
              sessions={tenantSessions}
            />
          )}

          {/* Finance Section */}
          {activeId === 'packages' && (
            <PackagesView
              tenant={activeTenant}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              portalDomainSlug={activeSettings.portalDomainSlug}
              onCreatePackage={createPackage}
              onUpdatePackage={updatePackage}
              onDeletePackage={deletePackage}
              onSellPackage={handleSellPackage}
            />
          )}

          {activeId === 'vouchers' && (
            <VouchersView
              tenant={activeTenant}
              vouchers={tenantVouchers}
              batches={tenantBatches}
              packages={tenantPackages}
              sites={tenantSites}
              routers={tenantRouters}
              agents={tenantAgents}
              onGenerateBatch={generateVoucherBatch}
              onAssignVouchersToAgent={assignVouchersToAgent}
              onUpdateVoucherStatus={updateVoucherStatus}
              onSyncRouterVouchers={syncRouterVouchers}
              onOpenHotspotSettings={() => {
                setSettingsInitialTab('hotspot');
                setActiveId('settings');
              }}
            />
          )}

          {activeId === 'payments' && (
            <PaymentsView
              tenant={activeTenant}
              payments={tenantPayments}
              packages={tenantPackages}
              sites={tenantSites}
              routers={tenantRouters}
              vouchers={tenantVouchers}
              initialPackageId={sellPackageId}
              initialShowForm={Boolean(sellPackageId)}
              onRecordPayment={recordPaymentAndLinkVoucher}
              onVerifyPending={verifyPendingPayment}
              onMarkPendingFailed={failPendingPayment}
              onCheckGatewayStatus={checkMobileMoneyPaymentStatus}
            />
          )}

          {activeId === 'expenses' && (
            <ExpensesView
              tenant={activeTenant}
              expenses={tenantExpenses}
              onAddExpense={addExpense}
              onDeleteExpense={deleteExpense}
            />
          )}

          {activeId === 'finance-analytics' && (
            <FinancialAnalyticsView
              tenant={activeTenant}
              payments={tenantPayments}
              expenses={tenantExpenses}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              agents={tenantAgents}
            />
          )}

          {activeId === 'voucher-agents' && (
            <VoucherAgentsView
              tenant={activeTenant}
              agents={tenantAgents}
              onCreateAgent={createVoucherAgent}
              onRecordSettlement={recordAgentSettlement}
            />
          )}

          {activeId === 'revenue-history' && (
            <RevenueHistoryView
              tenant={activeTenant}
              payments={tenantPayments}
              expenses={tenantExpenses}
              packages={tenantPackages}
            />
          )}

          {activeId === 'reports' && (
            <ReportsView
              tenant={activeTenant}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              payments={tenantPayments}
              customers={tenantCustomers}
              agents={tenantAgents}
              reportDownloads={tenantReportDownloads}
              onLogDownload={logReportDownload}
            />
          )}

          {activeId === 'withdrawals' && (
            <WithdrawalsView
              tenant={activeTenant}
              settings={activeSettings}
              payments={tenantPayments}
              withdrawals={tenantWithdrawals}
              defaultPhone={activeSettings.primaryWithdrawalPhone}
              availableBalance={availableOnlineBalance}
              onRequestWithdrawal={requestWithdrawal}
              onRefreshWithdrawalStatus={refreshWithdrawalStatus}
              onOpenWithdrawalSettings={() => {
                setSettingsInitialTab('security');
                setActiveId('settings');
              }}
            />
          )}

          {activeId === 'sacco-savings' && (
            <SaccoSavingsView
              tenant={activeTenant}
              availableBalance={availableOnlineBalance}
              saccoState={tenantSaccoState}
              onConnectSacco={connectSacco}
              onAddInstruction={addSaccoInstruction}
              onAddDestination={addSaccoDestination}
              onTransferToSacco={transferToSacco}
            />
          )}

          {activeId === 'referrals' && (
            <ReferralsView
              tenant={activeTenant}
              referrals={tenantReferrals}
              withdrawals={tenantReferralWithdrawals}
              onWithdrawReferral={withdrawReferralEarnings}
            />
          )}

          {/* Devices Section */}
          {activeId === 'mikrotik' && (
            <RoutersView
              tenantId={activeTenant.id}
              routers={tenantRouters}
              sites={tenantSites}
              vouchers={tenantVouchers}
              sessions={tenantSessions}
              routerEvents={tenantEvents}
              radiusLogs={tenantRadiusLogs}
              onRegisterRouter={registerRouter}
              onCreateRouterSetupLink={createRouterSetupLink}
              onGetRouterSetupStatus={getRouterSetupStatus}
              onRevokeRouterSetupLink={revokeRouterSetupLink}
              onMarkRouterLinked={markRouterLinked}
              onAddSite={addHotspotSite}
              onTestConnectivity={testRouterConnectivity}
              onSyncVouchers={syncRouterVouchers}
              onDisconnectSession={disconnectSession}
            />
          )}

          {activeId === 'access-points' && (
            <AccessPointsView
              tenantId={activeTenant.id}
              accessPoints={tenantAccessPoints}
              routers={tenantRouters}
              sites={tenantSites}
              onAddAccessPoint={addAccessPoint}
              onDeleteAccessPoint={deleteAccessPoint}
            />
          )}

          {activeId === 'equipment' && (
            <EquipmentView
              tenant={activeTenant}
              equipment={tenantEquipment}
              sites={tenantSites}
              onAddEquipment={addEquipment}
              onDeleteEquipment={deleteEquipment}
            />
          )}

          {activeId === 'load-balancing' && (
            <LoadBalancingView
              tenantId={activeTenant.id}
              routers={tenantRouters}
              rules={tenantLoadBalancing}
              onAddRule={addLoadBalancingRule}
              onToggleRule={toggleLoadBalancingRule}
              onOpenRouters={() => handleNavigate('mikrotik')}
            />
          )}

          {/* Communication Section */}
          {activeId === 'advertisements' && (
            <AdvertisementsView
              tenantId={activeTenant.id}
              advertisements={tenantAds}
              onAddAdvertisement={addAdvertisement}
              onToggleAdvertisement={toggleAdvertisement}
            />
          )}

          {activeId === 'messages' && (
            <MessagesView
              tenantId={activeTenant.id}
              messages={tenantMessages}
              customers={tenantCustomers}
              onSendMessage={sendMessage}
            />
          )}

          {activeId === 'campaigns' && (
            <CampaignsView
              tenantId={activeTenant.id}
              campaigns={tenantCampaigns}
              customers={tenantCustomers}
              leads={tenantLeads}
              onCreateCampaign={createCampaign}
            />
          )}

          {activeId === 'support-tickets' && (
            <TicketsView
              tenantId={activeTenant.id}
              tickets={tenantTickets}
              onCreateTicket={createTicket}
              onUpdateTicketStatus={updateTicketStatus}
            />
          )}

          {/* Billing Section */}
          {activeId === 'billing-subscription' && (
            <BillingSubscriptionView
              tenant={activeTenant}
              settings={activeSettings}
              customerPayments={tenantPayments}
              subscriptionPayments={tenantSubPayments}
              onPaySubscription={paySubscription}
              onToggleAutoPay={(enabled) =>
                updateTenantSettings(activeTenant.id, { autoSubscriptionPayment: enabled })
              }
              onViewPaymentHistory={() => handleNavigate('payment-history')}
            />
          )}

          {activeId === 'payment-history' && (
            <SubscriptionPaymentHistoryView
              tenant={activeTenant}
              subscriptionPayments={tenantSubPayments}
            />
          )}

          {activeId === 'invoices-receipts' && (
            <InvoicesReceiptsView
              tenant={activeTenant}
              documents={tenantBillingDocs}
            />
          )}

          {/* Account Profile */}
          {activeId === 'profile' && (
            <MyProfileView
              currentUser={currentUser}
              firebaseUser={firebaseUser}
              activeTenant={activeTenant}
              settings={activeSettings}
              allTenants={store.tenants}
              cloudStatus={cloudStatus}
              onUpdateProfile={updateOwnProfile}
              onRefreshSession={refreshAuthSession}
              onNavigate={handleNavigate}
              onOpenSecuritySettings={() => {
                setSettingsInitialTab('security');
                handleNavigate('settings');
              }}
              onSignOut={signOutGoogle}
            />
          )}

          {/* Settings & Access Control */}
          {activeId === 'settings' && (
            <SettingsAndAdminView
              currentUser={currentUser}
              activeTenant={activeTenant}
              settings={activeSettings}
              allTenants={store.tenants}
              allRouters={store.routers}
              allPayments={store.payments}
              allWithdrawals={store.withdrawals}
              sites={tenantSites}
              auditLogs={store.auditLogs}
              adminRegistry={adminRegistry}
              initialSubTab={settingsInitialTab}
              onUpdateSettings={updateTenantSettings}
              onAddSite={addHotspotSite}
              onUpdateSubscription={updateTenantSubscription}
              onSwitchTenant={switchTenant}
              onCreateOperatorTenant={registerOperatorTenant}
              onGrantAdmin={grantSuperAdmin}
              onRevokeAdmin={revokeSuperAdmin}
              onNavigateToWorkspaceView={handleNavigate}
              onOpenCaptivePortal={() => handleNavigate('captive-portal')}
            />
          )}

          {activeId === 'system-users' && (
            <SystemUsersView
              tenantId={activeTenant.id}
              staff={tenantStaff}
              accessRoles={store.accessRoles}
              onAddStaff={addStaffMember}
              onUpdateStaff={updateStaffMember}
              onOpenAccessRoles={() => handleNavigate('staff-access')}
            />
          )}

          {activeId === 'staff-access' && (
            <AccessRolesView
              staff={tenantStaff}
              roles={store.accessRoles}
              onUpdateRolePermissions={updateAccessRolePermissions}
              onOpenMembers={() => handleNavigate('system-users')}
            />
          )}

          {/* Self-Service Captive Portal Preview */}
          {(activeId === 'portal' || activeId === 'captive-portal') && (
            <CaptivePortalView
              tenant={activeTenant}
              settings={activeSettings}
              sites={tenantSites}
              routers={tenantRouters}
              packages={tenantPackages}
              vouchers={tenantVouchers}
              advertisements={tenantAds}
              onVoucherLogin={captivePortalLogin}
              onPurchasePackage={recordPaymentAndLinkVoucher}
              onCheckPaymentStatus={checkMobileMoneyPaymentStatus}
              onDisconnectSession={disconnectSession}
              onSubmitFeedback={submitFeedback}
            />
          )}
        </main>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        firebaseUser={firebaseUser}
        cloudSyncing={cloudSyncing}
        cloudStatus={cloudStatus}
        onSignInGoogle={signInWithGoogle}
        onSignOutGoogle={signOutGoogle}
        onSyncToCloud={syncActiveTenantToCloud}
        onRegisterTenant={registerOperatorTenant}
      />
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<AppPage>('landing');
  return <PrivacyProvider><AppShell page={page} onPageChange={setPage} /></PrivacyProvider>;
}
