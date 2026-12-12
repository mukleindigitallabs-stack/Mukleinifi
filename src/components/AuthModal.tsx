import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, LogOut, X } from 'lucide-react';
import type { SubscriptionPlan, Tenant } from '../types/mukleinifi';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenants: Tenant[];
  activeTenantId: string;
  firebaseUser: User | null;
  cloudSyncing: boolean;
  cloudStatus: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSyncToCloud: () => Promise<void>;
  onSelectTenant: (tenantId: string, asSuperAdmin?: boolean) => void;
  onRegisterTenant: (input: {
    businessName: string;
    ownerName: string;
    email: string;
    phone: string;
    city: string;
    siteName: string;
    plan: SubscriptionPlan;
  }) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  tenants,
  activeTenantId,
  firebaseUser,
  cloudSyncing,
  cloudStatus,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncToCloud,
  onSelectTenant,
  onRegisterTenant,
}) => {
  const [mode, setMode] = useState<'switch' | 'register'>('switch');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+256 7');
  const [city, setCity] = useState('Kampala');
  const [siteName, setSiteName] = useState('');
  const [plan, setPlan] = useState<SubscriptionPlan>('Growth');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !ownerName.trim() || !email.trim()) {
      setError('Business name, owner name, and email are required.');
      return;
    }
    onRegisterTenant({ businessName, ownerName, email, phone, city, siteName, plan });
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Operator Workspace &amp; Registration</h2>
            <p className="text-xs text-slate-500">Multi-tenant hotspot operator isolation</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {firebaseUser ? (
            <>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {firebaseUser.displayName || firebaseUser.email}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {cloudStatus || 'Connected to Cloud Firestore'}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onSyncToCloud()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>{cloudSyncing ? 'Syncing...' : 'Sync Workspace to Cloud'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOutGoogle()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-xs text-slate-600">
                Sign in with Google to persist tenant records in Cloud Firestore
              </div>
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={() => void onSignInGoogle()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>{cloudSyncing ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            </>
          )}
        </div>

        <div className="border-b border-slate-200 px-6 pt-3">
          <div className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('switch')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'switch' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Switch Operator Account
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register New Operator
            </button>
          </div>
          <div className="h-3" />
        </div>

        {mode === 'switch' ? (
          <div className="p-6 space-y-3 max-h-[55vh] overflow-y-auto">
            {tenants.map((t) => {
              const isSelected = t.id === activeTenantId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onSelectTenant(t.id, false);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ${
                    isSelected
                      ? 'border-teal-600 bg-teal-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{t.name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {t.ownerName} · {t.city}, {t.country} · {t.plan} Plan
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isSelected ? 'text-teal-700' : 'text-slate-500'
                    }`}
                  >
                    {isSelected ? 'Active' : 'Sign in'}
                  </span>
                </button>
              );
            })}

            <div className="pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  onSelectTenant(activeTenantId, true);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-left text-white hover:bg-slate-800 transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold">Mukleinifi Super Administrator</div>
                  <div className="mt-0.5 text-xs text-slate-300">
                    Platform-wide operator oversight, subscriptions, and system health
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-300">Enter Console</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="p-6 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hotspot Business Name</label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Mbarara Express Wi-Fi"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Owner Full Name</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Alex Tumusiime"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Operator Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ops@mbararawifi.ug"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+256 772 000 000"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City / Region</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Kampala"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">First Hotspot Site</label>
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  placeholder="e.g. Central Taxi Park Zone"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">SaaS Subscription Plan</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Starter', 'Growth', 'Enterprise'] as SubscriptionPlan[]).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setPlan(tier)}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      plan === tier ? 'border-teal-600 bg-teal-50/60' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900">{tier}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {tier === 'Starter' ? 'UGX 75,000 · 3 routers' : tier === 'Growth' ? 'UGX 180,000 · 10 routers' : 'UGX 350,000 · 30 routers'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Create Operator Workspace
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
