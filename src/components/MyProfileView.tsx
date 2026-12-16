import React, { useEffect, useState } from 'react';
import { sendEmailVerification, sendPasswordResetEmail, type User } from 'firebase/auth';
import {
  BadgeCheck,
  Building2,
  Calendar,
  Check,
  Clock,
  Copy,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  UserRound,
  Users,
} from 'lucide-react';
import { auth } from '../firebase';
import { apiFetch } from '../services/apiClient';
import type { OperatorSessionUser, Tenant, TenantSettings } from '../types/mukleinifi';

interface MyProfileViewProps {
  currentUser: OperatorSessionUser;
  firebaseUser: User;
  activeTenant: Tenant | null;
  settings: TenantSettings | null;
  allTenants: Tenant[];
  cloudStatus: string | null;
  onUpdateProfile: (displayName: string) => Promise<void>;
  onRefreshSession: () => Promise<boolean>;
  onNavigate?: (viewId: string) => void;
  onOpenSecuritySettings?: () => void;
  onSignOut: () => Promise<void>;
  onBack?: () => void;
}

interface BackendMeUser {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  tenantId: string | null;
  emailVerified: boolean;
  authSource: string;
}

function formatDateTime(raw?: string | null): string {
  if (!raw) return 'Not available';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return 'Not available';
  return dt.toLocaleString('en-UG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatProviderLabel(providerId: string): string {
  if (providerId === 'google.com') return 'Google';
  if (providerId === 'password') return 'Email & Password';
  return providerId;
}

export const MyProfileView: React.FC<MyProfileViewProps> = ({
  currentUser,
  firebaseUser,
  activeTenant,
  settings,
  allTenants,
  cloudStatus,
  onUpdateProfile,
  onRefreshSession,
  onNavigate,
  onOpenSecuritySettings,
  onSignOut,
  onBack,
}) => {
  const effectiveName = (firebaseUser.displayName || currentUser.name || firebaseUser.email || 'Operator').trim();
  const effectiveEmail = (firebaseUser.email || currentUser.email || '').trim();
  const initials = effectiveName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || 'M';

  const providers = firebaseUser.providerData
    .map((p) => p.providerId)
    .filter(Boolean);
  const hasPasswordProvider = providers.includes('password');

  const [displayNameInput, setDisplayNameInput] = useState(effectiveName);
  const [savingName, setSavingName] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [copiedUid, setCopiedUid] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [sendingVerification, setSendingVerification] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [backendMe, setBackendMe] = useState<BackendMeUser | null>(null);

  useEffect(() => {
    setDisplayNameInput(effectiveName);
  }, [effectiveName]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await apiFetch('/api/v1/auth/me');
        if (!resp.ok) return;
        const json = (await resp.json()) as { ok?: boolean; user?: BackendMeUser };
        if (!cancelled && json.ok && json.user) {
          setBackendMe(json.user);
        }
      } catch {
        // Offline or local-only workspace mode
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser.uid, firebaseUser.emailVerified]);

  const handleCopyUid = () => {
    void navigator.clipboard?.writeText(firebaseUser.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveNotice(null);
    setSaveError(null);
    const trimmed = displayNameInput.trim();
    if (trimmed.length < 2) {
      setSaveError('Display name must be at least 2 characters.');
      return;
    }
    setSavingName(true);
    try {
      await onUpdateProfile(trimmed);
      setSaveNotice('Profile details updated.');
      setTimeout(() => setSaveNotice(null), 2600);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to update profile details.');
    } finally {
      setSavingName(false);
    }
  };

  const handleResendVerification = async () => {
    setSendingVerification(true);
    setVerificationNotice(null);
    try {
      await sendEmailVerification(firebaseUser);
      setVerificationNotice(`Verification link sent to ${effectiveEmail}.`);
    } catch (err) {
      setVerificationNotice(err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setSendingVerification(false);
    }
  };

  const handleRefreshVerification = async () => {
    setRefreshingStatus(true);
    setVerificationNotice(null);
    try {
      const verified = await onRefreshSession();
      setVerificationNotice(
        verified
          ? 'Email verified and account status refreshed.'
          : 'Still pending verification. Check your inbox and click the link first.',
      );
    } catch (err) {
      setVerificationNotice(err instanceof Error ? err.message : 'Could not refresh status.');
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!effectiveEmail) return;
    setSendingReset(true);
    setResetNotice(null);
    try {
      await sendPasswordResetEmail(auth, effectiveEmail);
      setResetNotice(`Password reset instructions sent to ${effectiveEmail}.`);
    } catch (err) {
      setResetNotice(err instanceof Error ? err.message : 'Unable to send password reset email.');
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Profile</h1>
          <p className="mt-1 text-sm text-slate-500">
            Your signed-in account details, verification status, assigned workspace, and security actions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-500" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {/* Identity Hero Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="bg-[#081526] px-6 py-6 text-white">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              {firebaseUser.photoURL ? (
                <img
                  src={firebaseUser.photoURL}
                  alt={effectiveName}
                  referrerPolicy="no-referrer"
                  className="h-16 w-16 shrink-0 rounded-2xl border-2 border-teal-400/50 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-teal-400/40 bg-[#009b86] text-xl font-bold text-white">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-xl font-bold text-white">{effectiveName}</h2>
                  <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-teal-300">
                    <Shield className="h-3 w-3" />
                    <span>{currentUser.role}</span>
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate">{effectiveEmail || 'No email on file'}</span>
                  </span>
                  {firebaseUser.emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      <span>Email verified</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Email not verified</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {providers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 sm:justify-end">
                {providers.map((provider) => (
                  <span
                    key={provider}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200"
                  >
                    {formatProviderLabel(provider)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Account Details Grid */}
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <span>User ID</span>
              <button
                type="button"
                onClick={handleCopyUid}
                className="inline-flex items-center gap-1 text-[11px] font-semibold normal-case text-teal-700 hover:text-teal-800"
              >
                {copiedUid ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedUid ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="mt-1.5 truncate font-mono text-xs font-medium text-slate-900" title={firebaseUser.uid}>
              {firebaseUser.uid}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span>Account Created</span>
            </div>
            <div className="mt-1.5 text-xs font-semibold text-slate-900">
              {formatDateTime(firebaseUser.metadata.creationTime)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span>Last Sign-In</span>
            </div>
            <div className="mt-1.5 text-xs font-semibold text-slate-900">
              {formatDateTime(firebaseUser.metadata.lastSignInTime)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <span>Access Scope</span>
            </div>
            <div className="mt-1.5 text-xs font-semibold text-slate-900">
              {currentUser.role === 'SuperAdmin'
                ? `Platform SuperAdmin · ${allTenants.length} workspace(s)`
                : activeTenant
                  ? activeTenant.name
                  : 'Workspace pending setup'}
            </div>
          </div>
        </div>
      </div>

      {/* Email Verification Alert when unverified */}
      {!firebaseUser.emailVerified && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-semibold">Verify your email address</div>
            <div className="mt-0.5 text-amber-800">
              Your email <span className="font-mono">{effectiveEmail}</span> is not yet verified.
              {verificationNotice ? ` ${verificationNotice}` : ''}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={sendingVerification}
              onClick={handleResendVerification}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
            >
              {sendingVerification ? 'Sending…' : 'Resend verification email'}
            </button>
            <button
              type="button"
              disabled={refreshingStatus}
              onClick={handleRefreshVerification}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-3 w-3 ${refreshingStatus ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
          </div>
        </div>
      )}

      {/* Two-column Details: Workspace Info & Edit Profile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Edit Display Name & Account Security */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-teal-50 p-2 text-teal-700">
              <UserRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Personal Details</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Update how your name appears across audit logs, team views, and operator dashboards.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="profile-display-name" className="block text-xs font-semibold text-slate-700">
                Full Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                maxLength={120}
                placeholder="Your full name"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-email-readonly" className="block text-xs font-semibold text-slate-700">
                Email Address
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                value={effectiveEmail}
                readOnly
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
              />
            </div>

            {saveError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {saveError}
              </div>
            )}
            {saveNotice && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                <span>{saveNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={savingName}
                className="rounded-lg bg-[#009b86] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008271] disabled:opacity-60"
              >
                {savingName ? 'Saving…' : 'Save Name'}
              </button>

              {hasPasswordProvider && effectiveEmail && (
                <button
                  type="button"
                  disabled={sendingReset}
                  onClick={handleSendPasswordReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                  <span>{sendingReset ? 'Sending…' : 'Send Password Reset Email'}</span>
                </button>
              )}
            </div>

            {resetNotice && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                {resetNotice}
              </div>
            )}
          </form>
        </div>

        {/* Active Workspace & Session Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Workspace &amp; Session Info</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Your current hotspot organization, contact phone, and active synchronization status.
              </p>
            </div>
          </div>

          {activeTenant ? (
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Workspace</dt>
                <dd className="font-semibold text-slate-900 text-right">{activeTenant.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Owner / Contact</dt>
                <dd className="font-medium text-slate-900 text-right">{activeTenant.ownerName}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="inline-flex items-center gap-1 text-slate-500">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Contact Phone</span>
                </dt>
                <dd className="font-mono font-medium text-slate-900 text-right">
                  {settings?.primaryWithdrawalPhone || activeTenant.phone || 'Not set'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="inline-flex items-center gap-1 text-slate-500">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Location &amp; Currency</span>
                </dt>
                <dd className="font-medium text-slate-900 text-right">
                  {activeTenant.city}, {activeTenant.country} ({activeTenant.currency})
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Plan &amp; Quota</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {activeTenant.plan} · {activeTenant.subscriptionStatus} ({activeTenant.routerQuota} routers)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-slate-500">Sync &amp; API Session</dt>
                <dd className="font-medium text-slate-700 text-right">
                  {backendMe ? `API Verified (${backendMe.authSource})` : cloudStatus || 'Cloud workspace active'}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              No operator workspace is currently selected.
              {backendMe ? ` Backend session verified (${backendMe.authSource}).` : ''}
            </div>
          )}

          {onNavigate && (
            <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-3.5 w-3.5 text-slate-500" />
                <span>Business Settings</span>
              </button>
              {onOpenSecuritySettings && (
                <button
                  type="button"
                  onClick={onOpenSecuritySettings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Shield className="h-3.5 w-3.5 text-slate-500" />
                  <span>Security &amp; Payouts</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('system-users')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5 text-slate-500" />
                <span>System Users</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
