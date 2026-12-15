import { ArrowLeft, Eye, EyeOff, LoaderCircle, Signal } from 'lucide-react';
import { useState, type FormEvent } from 'react';

type AccessMode = 'signup' | 'login';

interface AccountAccessPageProps {
  onBack: () => void;
  onCreateAccount: (input: { email: string; firstName: string; lastName: string; password: string }) => Promise<void>;
  onLogin: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onGoogleSignIn?: () => Promise<void>;
}

export function AccountAccessPage({
  onBack,
  onCreateAccount,
  onLogin,
  onResetPassword,
  onGoogleSignIn,
}: AccountAccessPageProps) {
  const [mode, setMode] = useState<AccessMode>('signup');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setIsError(false);
    try {
      if (mode === 'signup') {
        await onCreateAccount({ email: email.trim(), firstName: firstName.trim(), lastName: lastName.trim(), password });
      } else {
        await onLogin(email.trim(), password);
      }
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
      const friendly: Record<string, string> = {
        'auth/email-already-in-use': 'An account already exists for this email. Try logging in.',
        'auth/invalid-credential': 'Email or password is incorrect.',
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/weak-password': 'Use a password with at least 6 characters.',
        'auth/user-not-found': 'No account was found for this email.',
        'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
        'auth/operation-not-allowed': 'Email and password accounts are not enabled for this project.',
      };
      setMessage(friendly[code] || (error instanceof Error ? error.message : 'We could not complete that request. Please try again.'));
      setIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (!email.trim()) {
      setMessage('Enter your email address first, then choose Forgot password.');
      setIsError(true);
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await onResetPassword(email.trim());
      setMessage('Password reset instructions have been sent if an account exists for that email.');
      setIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'We could not send the reset email. Please try again.');
      setIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (!onGoogleSignIn) return;
    setBusy(true);
    setMessage('');
    setIsError(false);
    try {
      await onGoogleSignIn();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Google sign-in was cancelled or failed.');
      setIsError(true);
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: AccessMode) => {
    setMode(next);
    setMessage('');
    setIsError(false);
  };

  const inputClass = 'h-[54px] w-full rounded-lg border border-white/10 bg-[#101c27] px-4 text-base text-white outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-500/20';
  const labelClass = 'mb-2 block text-sm font-medium text-slate-100';

  return (
    <main className="grid min-h-screen bg-[#0d1721] text-white lg:grid-cols-2">
      <section className="relative flex min-h-[250px] flex-col justify-between overflow-hidden bg-navy-900 px-7 py-7 sm:min-h-[320px] sm:px-12 sm:py-10 lg:min-h-screen lg:px-16 lg:py-11">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_18%_80%,rgba(0,155,134,.38),transparent_42%),radial-gradient(ellipse_at_88%_35%,rgba(18,123,130,.22),transparent_42%)]" />
        <div className="absolute -bottom-40 -left-20 h-[480px] w-[850px] -rotate-12 rounded-[50%] border-[18px] border-teal-600/10" />
        <div className="absolute -bottom-28 -left-24 h-[390px] w-[800px] -rotate-12 rounded-[50%] border-[2px] border-teal-300/20" />
        <button type="button" onClick={onBack} className="relative z-10 w-fit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-teal-400" aria-label="Back to Mukleinifi home">
          <img src="/assets/aistudio/mukleinifi-logo-horizontal-dark_c6648f0e.png" alt="Mukleinifi Hotspot Billing" className="h-10 w-auto object-contain sm:h-12" />
        </button>
        <div className="relative z-10 mt-12 max-w-lg lg:mb-3">
          <div className="mb-5 flex h-14 w-14 rotate-[-8deg] items-center justify-center rounded-2xl bg-teal-500/20 text-teal-300 ring-1 ring-inset ring-teal-300/20"><Signal className="h-7 w-7" /></div>
          <p className="text-xl font-medium italic leading-8 text-white sm:text-2xl">Welcome to the future of connectivity.</p>
          <p className="mt-2 text-sm text-slate-300 sm:text-base">Create a Hotspot Operator account to manage MikroTik routers, vouchers, and Mobile Money payouts.</p>
        </div>
      </section>

      <section className="flex min-h-[620px] items-center justify-center px-6 py-10 sm:px-12 lg:min-h-screen lg:px-16">
        <div className="w-full max-w-[530px]">
          <div className="mb-8 flex items-center justify-between gap-4">
            <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white lg:invisible"><ArrowLeft className="h-4 w-4" />Home</button>
            <h1 className="flex-1 text-center text-2xl font-semibold tracking-tight sm:text-3xl">{mode === 'signup' ? 'Create Operator Account' : 'Log in to Mukleinifi'}</h1>
            {mode === 'signup' ? <button type="button" onClick={() => switchMode('login')} className="text-sm font-medium text-slate-200 hover:text-teal-300 sm:text-base">Login</button> : <button type="button" onClick={() => switchMode('signup')} className="text-sm font-medium text-slate-200 hover:text-teal-300 sm:text-base">Sign up</button>}
          </div>

          {onGoogleSignIn && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="flex h-[52px] w-full items-center justify-center gap-3 rounded-lg border border-white/15 bg-white/5 px-5 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 disabled:opacity-60"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-xs font-bold text-slate-900">G</span>
                <span>Continue with Google</span>
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-white/10" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
            </>
          )}

          <form onSubmit={submit} className="space-y-5">
            <div><label htmlFor="account-email" className={labelClass}>Email</label><input id="account-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="john.doe@example.com" className={inputClass} /></div>
            {mode === 'signup' && <div className="grid gap-5 sm:grid-cols-2"><div><label htmlFor="account-first-name" className={labelClass}>First Name</label><input id="account-first-name" autoComplete="given-name" required value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="John" className={inputClass} /></div><div><label htmlFor="account-last-name" className={labelClass}>Last Name</label><input id="account-last-name" autoComplete="family-name" required value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Doe" className={inputClass} /></div></div>}
            <div><label htmlFor="account-password" className={labelClass}>Password</label><div className="relative"><input id="account-password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" className={`${inputClass} pr-12`} /><button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-400 hover:text-white">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button></div></div>
            {mode === 'login' && <div className="-mt-2 text-right"><button type="button" onClick={() => void resetPassword()} disabled={busy} className="text-sm text-slate-300 hover:text-teal-300 disabled:opacity-50">Forgot password?</button></div>}
            {message && <div role={isError ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${isError ? 'border-red-400/30 bg-red-950/30 text-red-200' : 'border-teal-400/30 bg-teal-950/30 text-teal-200'}`}>{message}</div>}
            <button type="submit" disabled={busy} className="flex h-[58px] w-full items-center justify-center rounded-lg bg-teal-brand px-5 text-base font-semibold text-white transition hover:bg-teal-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 disabled:cursor-wait disabled:opacity-65">{busy ? <><LoaderCircle className="mr-2 h-5 w-5 animate-spin" />Please wait…</> : mode === 'signup' ? 'Create Operator Account' : 'Login'}</button>
          </form>

          {mode === 'signup' ? <p className="mt-7 text-center text-xs leading-6 text-slate-400">By creating your account, you agree to Mukleinifi’s <a href="/terms-of-service.html" target="_blank" rel="noreferrer" className="text-teal-300 underline underline-offset-2 hover:text-teal-200">Terms of Service</a> and <a href="/privacy-policy.html" target="_blank" rel="noreferrer" className="text-teal-300 underline underline-offset-2 hover:text-teal-200">Privacy Policy</a>.</p> : <p className="mt-8 text-center text-sm text-slate-300">Don’t have an account? <button onClick={() => switchMode('signup')} className="ml-1 font-semibold text-white hover:text-teal-300">Sign up</button></p>}
        </div>
      </section>
    </main>
  );
}
