import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { JURISDICTION_LIST } from '@/src/lib/taxEngine';
import { CURRENCY_LIST } from '@/src/lib/currency';
import type { CountryCode, CurrencyCode, UserType } from '@/src/types';

interface UserLoginPageProps {
  onBackHome: () => void;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignUpEmail: (
    email: string,
    password: string,
    prefs: {
      displayName?: string;
      countryCode: CountryCode;
      defaultCurrency: CurrencyCode;
      userType: UserType;
    }
  ) => Promise<void>;
  onContinueWithGoogle: () => Promise<void>;
  error: string | null;
  notice?: string | null;
}

export function UserLoginPage({
  onBackHome,
  onSignInEmail,
  onSignUpEmail,
  onContinueWithGoogle,
  error,
  notice,
}: UserLoginPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [countryCode, setCountryCode] = useState<CountryCode>('NG');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('NGN');
  const [userType, setUserType] = useState<UserType>('freelancer');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoading(true);
    try {
      if (mode === 'signin') {
        await onSignInEmail(email, password);
      } else {
        await onSignUpEmail(email, password, {
          displayName,
          countryCode,
          defaultCurrency,
          userType,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      await onContinueWithGoogle();
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <button type="button" onClick={onBackHome} className="cursor-pointer">
            <BrandMark />
          </button>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[var(--bg-panel)] border border-[var(--border-hairline)] border-t-2 border-t-[#EAB308] rounded-2xl p-7 sm:p-8 space-y-5">
          <div>
            <p className="eyebrow-label mb-1.5">Customer &amp; Member Access</p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {mode === 'signin' ? 'Sign in to Noryva' : 'Create your Noryva account'}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1.5 leading-relaxed">
              Access your multi-currency financial ledger, Tax Analysis spreadsheet, and 60-point free trial workspace.
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-lg bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <label className="block">
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Full Name</span>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Adaobi Okonkwo"
                  className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Email Address</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Password</span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>

            {mode === 'signup' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Country</span>
                    <select
                      value={countryCode}
                      onChange={(e) => {
                        const next = e.target.value as CountryCode;
                        setCountryCode(next);
                        const found = JURISDICTION_LIST.find((j) => j.countryCode === next);
                        if (found) setDefaultCurrency(found.currency);
                      }}
                      className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    >
                      {JURISDICTION_LIST.map((j) => (
                        <option key={j.countryCode} value={j.countryCode}>{j.countryName}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Currency</span>
                    <select
                      value={defaultCurrency}
                      onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                      className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    >
                      {CURRENCY_LIST.map((c) => (
                        <option key={c.code} value={c.code}>{c.code}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Profile Type</span>
                  <select
                    value={userType}
                    onChange={(e) => setUserType(e.target.value as UserType)}
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  >
                    <option value="individual">Individual</option>
                    <option value="freelancer">Freelancer / Independent</option>
                    <option value="entrepreneur">Entrepreneur / Founder</option>
                    <option value="msme">MSME / Small Business</option>
                  </select>
                </label>
              </>
            )}

            {notice && (
              <div className="p-3 text-xs text-[#16A34A] dark:text-[#4ADE80] bg-[#16A34A]/10 border border-[#16A34A]/25 rounded-lg">
                {notice}
              </div>
            )}

            {error && (
              <div className="p-3 text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-11 flex items-center justify-center gap-2 bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-60 text-[#0F172A] text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {mode === 'signin' ? 'Signing in...' : 'Creating account...'}
                </>
              ) : mode === 'signin' ? (
                'Sign In'
              ) : (
                'Create Account & Start Trial'
              )}
            </button>
          </form>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-[var(--border-hairline)]" />
            <span className="text-[11px] text-[var(--text-secondary)]">or</span>
            <div className="flex-1 h-px bg-[var(--border-hairline)]" />
          </div>

          <button
            type="button"
            disabled={loading || googleLoading}
            onClick={handleGoogle}
            className="w-full h-10 flex items-center justify-center gap-2 bg-[var(--bg-canvas)] hover:bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {googleLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Redirecting to Google...
              </>
            ) : (
              'Continue with Google'
            )}
          </button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            Isolated customer authentication &amp; RLS via Supabase
          </p>
        </div>
      </main>
    </div>
  );
}
export default UserLoginPage;
