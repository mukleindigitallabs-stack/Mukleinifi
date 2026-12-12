import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, LogOut, X } from 'lucide-react';
import type { SubscriptionPlan } from '../types/mukleinifi';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  firebaseUser: User | null;
  cloudSyncing: boolean;
  cloudStatus: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSyncToCloud: () => Promise<void>;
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
  firebaseUser,
  cloudSyncing,
  cloudStatus,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncToCloud,
  onRegisterTenant,
}) => {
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
            <h2 className="text-lg font-semibold text-slate-900">Cloud Backup &amp; Workspace Setup</h2>
            <p className="text-xs text-slate-500">Sync your Mukleinifi tenant data with Cloud Firestore</p>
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

        <form onSubmit={handleRegister} className="p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Register New Hotspot Business</h3>
            <p className="text-xs text-slate-500">Create a dedicated workspace for a new ISP brand</p>
          </div>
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
      </div>
    </div>
  );
};
