import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2, MailCheck, ShieldCheck } from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { useTheme } from '@/src/components/ThemeContext';
import {
  generateGoogleNonce,
  GOOGLE_CLIENT_ID,
  loadGoogleIdentityScript,
} from '@/src/lib/supabase';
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
  ) => Promise<boolean>;
  onVerifyCode: (email: string, code: string) => Promise<boolean>;
  onResendCode: (email: string) => Promise<boolean>;
  onGoogleCredential: (idToken: string, rawNonce: string) => Promise<boolean>;
  onForgotPassword?: (email: string) => void;
  onClearFeedback?: () => void;
  initialMode?: 'signin' | 'signup';
  initialEmail?: string;
  error: string | null;
  notice?: string | null;
  pendingVerifyEmail?: string | null;
  onDismissVerify?: () => void;
}

export function UserLoginPage({
  onBackHome,
  onSignInEmail,
  onSignUpEmail,
  onVerifyCode,
  onResendCode,
  onGoogleCredential,
  onForgotPassword,
  onClearFeedback,
  initialMode = 'signin',
  initialEmail = '',
  error,
  notice,
  pendingVerifyEmail,
  onDismissVerify,
}: UserLoginPageProps) {
  const { theme } = useTheme();
  const [mode, setMode] = useState<'signin' | 'signup' | 'verify'>(
    pendingVerifyEmail ? 'verify' : initialMode
  );
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState(pendingVerifyEmail || initialEmail || '');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [countryCode, setCountryCode] = useState<CountryCode | ''>('');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode | ''>('');
  const [userType, setUserType] = useState<UserType>('freelancer');
  const [localError, setLocalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [gisError, setGisError] = useState<string | null>(null);
  const [gisVersion, setGisVersion] = useState(0);

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const rawNonceRef = useRef<string>('');
  const onGoogleCredentialRef = useRef(onGoogleCredential);
  onGoogleCredentialRef.current = onGoogleCredential;

  useEffect(() => {
    if (pendingVerifyEmail) {
      setEmail(pendingVerifyEmail);
      setOtpCode('');
      setMode('verify');
    }
  }, [pendingVerifyEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setOtpCode('');
    onDismissVerify?.();
    onClearFeedback?.();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'verify') {
      if (!email.trim() || !otpCode.trim()) return;
      setLoading(true);
      try {
        const ok = await onVerifyCode(email, otpCode);
        if (ok) {
          setOtpCode('');
          setPassword('');
          setMode('signin');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) return;
    setLocalError(null);
    if (mode === 'signup') {
      if (!countryCode || !defaultCurrency) {
        setLocalError('Please select your country and currency to continue.');
        return;
      }
    }
    setLoading(true);
    try {
      if (mode === 'signin') {
        await onSignInEmail(email, password);
      } else {
        const needsConfirm = await onSignUpEmail(email, password, {
          displayName,
          countryCode: countryCode as CountryCode,
          defaultCurrency: defaultCurrency as CurrencyCode,
          userType,
        });
        if (needsConfirm) {
          setOtpCode('');
          setMode('verify');
          setResendCooldown(30);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim() || resending || resendCooldown > 0) return;
    setResending(true);
    try {
      const ok = await onResendCode(email);
      if (ok) setResendCooldown(30);
    } finally {
      setResending(false);
    }
  };

  // Initialize Google Identity Services with a fresh SHA-256 nonce and render official button
  useEffect(() => {
    if (mode === 'verify') return;
    let cancelled = false;

    const setupGis = async () => {
      try {
        setGisError(null);
        const [googleId, noncePair] = await Promise.all([
          loadGoogleIdentityScript(),
          generateGoogleNonce(),
        ]);
        if (cancelled || !googleBtnRef.current) return;

        rawNonceRef.current = noncePair.rawNonce;

        googleId.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: noncePair.hashedNonce,
          ux_mode: 'popup',
          context: mode === 'signup' ? 'signup' : 'signin',
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: async (response) => {
            if (!response.credential) {
              setGisError('Google sign-in did not return an ID token. Please try again.');
              setGisVersion((v) => v + 1);
              return;
            }
            const rawNonce = rawNonceRef.current;
            setGoogleLoading(true);
            try {
              const ok = await onGoogleCredentialRef.current(response.credential, rawNonce);
              if (!ok && !cancelled) {
                // Rotate to a fresh single-use nonce on failure
                setGisVersion((v) => v + 1);
              }
            } finally {
              if (!cancelled) setGoogleLoading(false);
            }
          },
        });

        googleBtnRef.current.innerHTML = '';
        const parentWidth = googleBtnRef.current.parentElement?.clientWidth || 280;
        const containerWidth = Math.min(384, Math.max(200, Math.floor(parentWidth)));
        googleId.renderButton(googleBtnRef.current, {
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          type: 'standard',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: containerWidth,
        });
      } catch (err) {
        if (!cancelled) {
          setGisError(
            err instanceof Error ? err.message : 'Unable to load Google Sign-In.'
          );
        }
      }
    };

    setupGis();
    return () => {
      cancelled = true;
    };
  }, [mode, theme, gisVersion]);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <button type="button" onClick={onBackHome} className="cursor-pointer">
            <BrandMark />
          </button>
          <div className="flex items-center gap-2 sm:gap-3">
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

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md min-w-0 noryva-card p-6 sm:p-8 space-y-5 overflow-hidden">
          {mode === 'verify' ? (
            <>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center">
                  <MailCheck className="w-5 h-5" />
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Enter confirmation code
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  We sent a verification code to{' '}
                  <span className="font-semibold text-[var(--text-primary)] break-all">
                    {email || 'your email address'}
                  </span>
                  . Enter it below to confirm your Noryva account.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Email Address
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Confirmation Code
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="123456"
                    className="w-full h-12 px-4 text-center text-xl font-bold tracking-[0.28em] tabular-nums bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
                  />
                </label>

                {notice && (
                  <div className="p-3 text-xs font-medium text-[#111418] bg-[#CCFF33] rounded-2xl">
                    {notice}
                  </div>
                )}

                {error && (
                  <div className="p-3 text-xs font-medium text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || otpCode.length < 6}
                  className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 text-sm font-bold rounded-full transition-opacity cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Confirming...
                    </>
                  ) : (
                    'Confirm Account'
                  )}
                </button>
              </form>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  disabled={resending || resendCooldown > 0}
                  onClick={handleResend}
                  className="font-semibold text-[var(--accent-cobalt)] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                >
                  {resending
                    ? 'Sending code...'
                    : resendCooldown > 0
                      ? `Resend code (${resendCooldown}s)`
                      : 'Resend code'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="eyebrow-label mb-1.5">Customer &amp; Member Access</p>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  {mode === 'signin' ? 'Sign in to Noryva' : 'Create your Noryva account'}
                </h1>
              </div>

              <div className="grid grid-cols-2 p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`py-2 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-[#CCFF33] text-[#111418] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#CCFF33] text-[#111418] shadow-xs'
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
                      placeholder="Your full name"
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

                {mode === 'signin' && onForgotPassword && (
                  <div className="flex justify-end -mt-1">
                    <button
                      type="button"
                      onClick={() => onForgotPassword(email.trim())}
                      className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {mode === 'signup' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Country</span>
                        <select
                          required
                          value={countryCode}
                          onChange={(e) => {
                            const next = e.target.value as CountryCode | '';
                            setCountryCode(next);
                            setLocalError(null);
                            if (next) {
                              const found = JURISDICTION_LIST.find((j) => j.countryCode === next);
                              if (found) setDefaultCurrency(found.currency);
                            }
                          }}
                          className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                        >
                          <option value="">Select your country</option>
                          {JURISDICTION_LIST.map((j) => (
                            <option key={j.countryCode} value={j.countryCode}>{j.countryName}</option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Currency</span>
                        <select
                          required
                          value={defaultCurrency}
                          onChange={(e) => {
                            setDefaultCurrency(e.target.value as CurrencyCode | '');
                            setLocalError(null);
                          }}
                          className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                        >
                          <option value="">Select currency</option>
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
                  <div className="p-3 text-xs font-medium text-[#111418] bg-[#CCFF33] rounded-2xl">
                    {notice}
                  </div>
                )}

                {(localError || error) && (
                  <div className="p-3 text-xs font-medium text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl">
                    {localError || error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 text-sm font-bold rounded-full transition-opacity cursor-pointer"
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

              <div className="space-y-2 w-full min-w-0 overflow-hidden">
                <div className="relative w-full max-w-full flex flex-col items-center justify-center min-h-[44px] overflow-hidden">
                  <div
                    ref={googleBtnRef}
                    className={`w-full max-w-full flex justify-center overflow-hidden ${googleLoading ? 'opacity-50 pointer-events-none' : ''}`}
                  />
                  {googleLoading && (
                    <div className="mt-2 inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-primary)]" />
                      Signing in with Google...
                    </div>
                  )}
                </div>

                {gisError && (
                  <div className="p-2.5 text-xs text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl text-center">
                    {gisError}
                  </div>
                )}
              </div>
            </>
          )}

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
