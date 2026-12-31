import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { ThemeProvider } from '@/src/components/ThemeContext';
import { MarketingPage } from '@/src/components/MarketingPage';
import { WorkspaceShell } from '@/src/components/workspace/WorkspaceShell';
import type { RecoveryState } from '@/src/components/ResetPasswordPage';
import {
  ensureUserProvisioned,
  logOutUser,
  resendEmailOtpCode,
  signInWithEmail,
  signInWithGoogleIdToken,
  signUpWithEmail,
  supabase,
  testConnection,
  UnconfirmedEmailError,
  verifyEmailOtpCode,
  type AuthUser,
} from '@/src/lib/supabase';
import { resolveJurisdictionFromQuery, type CalculatorCountryCode } from '@/src/lib/taxProfiles';
import type {
  CountryCode,
  CreditWallet,
  CurrencyCode,
  PlanCadence,
  SubscriptionRecord,
  UserProfile,
  UserType,
} from '@/src/types';

// Code-split routes for minimal initial landing bundle
const LazyHelpPage = lazy(() => import('@/src/components/HelpPage'));
const LazyLegalPage = lazy(() => import('@/src/components/LegalPage'));
const LazyFeedbackPage = lazy(() => import('@/src/components/FeedbackPage'));
const LazyResourcesPage = lazy(() => import('@/src/components/ResourcesPage'));
const LazyUserLoginPage = lazy(() => import('@/src/components/UserLoginPage'));
const LazyForgotPasswordPage = lazy(() => import('@/src/components/ForgotPasswordPage'));
const LazyResetPasswordPage = lazy(() => import('@/src/components/ResetPasswordPage'));
const LazyAdminPanel = lazy(() =>
  import('@/src/components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);

type RoutePath =
  | '/'
  | '/tax'
  | '/tax-calculator'
  | '/help'
  | '/feedback'
  | '/resources'
  | '/privacy'
  | '/terms'
  | '/login'
  | '/forgot-password'
  | '/reset-password'
  | '/workspace'
  | '/admin'
  | '/admin/feedback'
  | '/admin/login';

const RECOVERY_SESSION_KEY = 'noryva-password-recovery-active';

function hasRecoveryFlag(): boolean {
  try {
    return window.sessionStorage.getItem(RECOVERY_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function setRecoveryFlag(active: boolean): void {
  try {
    if (active) {
      window.sessionStorage.setItem(RECOVERY_SESSION_KEY, '1');
    } else {
      window.sessionStorage.removeItem(RECOVERY_SESSION_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

function parseRecoveryUrlError(): string | null {
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);
  const searchParams = new URLSearchParams(window.location.search);
  const code = hashParams.get('error_code') || searchParams.get('error_code') || '';
  const err = hashParams.get('error') || searchParams.get('error') || '';
  const desc = hashParams.get('error_description') || searchParams.get('error_description') || '';

  if (!err && !code && !desc) return null;
  const lower = `${code} ${desc}`.toLowerCase();
  if (lower.includes('expired') || lower.includes('otp_expired')) {
    return 'This password reset link has expired. Please request a new reset link below.';
  }
  if (lower.includes('invalid') || lower.includes('access_denied')) {
    return 'This password reset link is invalid or has already been used. Please request a new reset link below.';
  }
  return 'We could not verify this password reset link. Please request a new reset link below.';
}

function resolveRoute(): RoutePath {
  const path = window.location.pathname;
  if (window.location.hash.includes('type=recovery')) return '/reset-password';
  if (path === '/admin/login' || path.startsWith('/admin/login/')) return '/admin/login';
  if (path === '/admin/feedback' || path.startsWith('/admin/feedback/')) return '/admin/feedback';
  if (path === '/admin' || path.startsWith('/admin/')) return '/admin';
  if (path === '/privacy' || path.startsWith('/privacy/')) return '/privacy';
  if (path === '/terms' || path.startsWith('/terms/')) return '/terms';
  if (path === '/feedback' || path.startsWith('/feedback/')) return '/feedback';
  if (path === '/resources' || path.startsWith('/resources/')) return '/resources';
  if (path === '/forgot-password' || path.startsWith('/forgot-password/')) return '/forgot-password';
  if (path === '/reset-password' || path.startsWith('/reset-password/')) return '/reset-password';
  if (path === '/login' || path.startsWith('/login/')) return '/login';
  if (path === '/help' || path.startsWith('/help/')) return '/help';
  if (path === '/workspace' || path.startsWith('/workspace/')) return '/workspace';
  if (path === '/tax-calculator' || path.startsWith('/tax-calculator/')) return '/tax-calculator';
  if (path === '/tax' || path.startsWith('/tax/')) return '/tax';
  return '/';
}

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-[var(--text-primary)]" />
    </div>
  );
}

function NoryvaApp() {
  const [route, setRoute] = useState<RoutePath>(resolveRoute);
  const [queryCountry, setQueryCountry] = useState<CalculatorCountryCode>(() => resolveJurisdictionFromQuery());
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<CreditWallet | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [provisioning, setProvisioning] = useState(false);

  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [forgotEmailPrefill, setForgotEmailPrefill] = useState('');
  const [loginInitialMode, setLoginInitialMode] = useState<'signin' | 'signup'>('signin');
  const [loginInitialEmail, setLoginInitialEmail] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [pendingPlan, setPendingPlan] = useState<PlanCadence | null>(null);
  const [feedbackSource, setFeedbackSource] = useState<'footer' | 'dashboard' | 'web'>('web');
  const [recoveryState, setRecoveryState] = useState<RecoveryState>('checking');
  const [recoveryExpiredMsg, setRecoveryExpiredMsg] = useState<string | null>(null);
  const recoveryActiveRef = useRef(hasRecoveryFlag());

  const navigate = (target: RoutePath) => {
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute(target);
    setQueryCountry(resolveJurisdictionFromQuery());
    if (target !== '/tax' && target !== '/tax-calculator') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  useEffect(() => {
    testConnection();
    const onPop = () => {
      setRoute(resolveRoute());
      setQueryCountry(resolveJurisdictionFromQuery());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    let active = true;
    let recoveryTimeoutId: number | null = null;

    const initialPath = window.location.pathname;
    const isResetRouteInitial =
      initialPath === '/reset-password' ||
      initialPath.startsWith('/reset-password/') ||
      window.location.hash.includes('type=recovery');
    const isConfirmedRedirect = window.location.search.includes('confirmed=1');
    const initialUrlError = isResetRouteInitial ? parseRecoveryUrlError() : null;
    const hasRecoveryTokenInUrl =
      window.location.hash.includes('type=recovery') ||
      (isResetRouteInitial &&
        (window.location.hash.includes('access_token=') ||
          window.location.search.includes('code=')));
    const isOAuthReturn =
      !isConfirmedRedirect &&
      !isResetRouteInitial &&
      (window.location.hash.includes('access_token=') ||
        window.location.search.includes('code=') ||
        window.location.hash.includes('error='));

    const markRecoveryReady = () => {
      if (!active) return;
      if (recoveryTimeoutId !== null) {
        window.clearTimeout(recoveryTimeoutId);
        recoveryTimeoutId = null;
      }
      recoveryActiveRef.current = true;
      setRecoveryFlag(true);
      setRecoveryExpiredMsg(null);
      setRecoveryState('ready');
      setAuthError(null);
      if (window.location.pathname !== '/reset-password' || window.location.hash || window.location.search) {
        window.history.replaceState({}, '', '/reset-password');
      }
      setRoute('/reset-password');
      setAuthReady(true);
    };

    const hydrateUser = async (user: AuthUser | null, event?: string) => {
      if (!active) return;

      const currentPath = window.location.pathname;
      const onResetRoute =
        currentPath === '/reset-password' ||
        currentPath.startsWith('/reset-password/') ||
        window.location.hash.includes('type=recovery');

      // Dedicated PASSWORD_RECOVERY flow: stay on /reset-password, never redirect to /workspace
      if (event === 'PASSWORD_RECOVERY') {
        setAuthUser(user);
        markRecoveryReady();
        return;
      }

      if (onResetRoute) {
        if (initialUrlError) {
          recoveryActiveRef.current = false;
          setRecoveryFlag(false);
          setRecoveryExpiredMsg(initialUrlError);
          setRecoveryState('invalid');
          window.history.replaceState({}, '', '/reset-password');
          setRoute('/reset-password');
          setAuthReady(true);
          return;
        }
        if (user && (recoveryActiveRef.current || hasRecoveryTokenInUrl || hasRecoveryFlag())) {
          setAuthUser(user);
          markRecoveryReady();
          return;
        }
        if (!user && hasRecoveryTokenInUrl) {
          // Wait briefly for Supabase detectSessionInUrl / PKCE exchange to finish
          setRecoveryState('checking');
          if (recoveryTimeoutId === null) {
            recoveryTimeoutId = window.setTimeout(() => {
              if (!active || recoveryActiveRef.current) return;
              setRecoveryFlag(false);
              setRecoveryState('invalid');
              setRecoveryExpiredMsg(
                'This password reset link has expired, was already used, or is incomplete. Please request a new reset link.'
              );
              window.history.replaceState({}, '', '/reset-password');
              setAuthReady(true);
            }, 1500);
          }
          return;
        }
        if (!recoveryActiveRef.current && !hasRecoveryFlag()) {
          setRecoveryState('invalid');
          setRecoveryExpiredMsg(
            'This password reset link is missing, expired, or has already been used. Please request a new reset link.'
          );
        }
        setAuthReady(true);
        return;
      }

      // If arriving from an email confirmation link (?confirmed=1), always sign out and show login banner
      if (isConfirmedRedirect) {
        if (user) {
          await supabase.auth.signOut();
        }
        if (!active) return;
        setAuthUser(null);
        setProfile(null);
        setWallet(null);
        setSubscription(null);
        setPendingVerifyEmail(null);
        setAuthError(null);
        setAuthNotice('Account confirmed. Please log in.');
        window.history.replaceState({}, '', '/login');
        setRoute('/login');
        setAuthReady(true);
        return;
      }

      // If a recovery session is still active in memory, keep user on /reset-password until password is changed
      if (user && recoveryActiveRef.current) {
        setAuthUser(user);
        setRoute('/reset-password');
        setAuthReady(true);
        return;
      }

      // Enforce email confirmation on any restored session for email/password accounts
      if (user && user.app_metadata?.provider === 'email' && !user.email_confirmed_at) {
        await supabase.auth.signOut();
        if (!active) return;
        setAuthUser(null);
        setProfile(null);
        setWallet(null);
        setSubscription(null);
        setPendingVerifyEmail(user.email || null);
        setAuthError('Your email is not confirmed yet. Enter the confirmation code sent to your inbox.');
        setAuthReady(true);
        return;
      }

      setAuthUser(user);
      if (user) {
        setProvisioning(true);
        try {
          const data = await ensureUserProvisioned(user);
          if (!active) return;
          setProfile(data.profile);
          setWallet(data.wallet);
          setSubscription(data.subscription);
          if (isOAuthReturn || event === 'SIGNED_IN') {
            const pathNow = window.location.pathname;
            if (pathNow === '/' || pathNow === '/login' || pathNow.startsWith('/login/')) {
              window.history.replaceState({}, '', '/workspace');
              setRoute('/workspace');
            } else if (window.location.hash.includes('access_token=') || window.location.search.includes('code=')) {
              window.history.replaceState({}, '', pathNow);
            }
          }
        } catch (err) {
          console.error('Failed to load Supabase workspace profile:', err);
        } finally {
          if (active) setProvisioning(false);
        }
      } else {
        setProfile(null);
        setWallet(null);
        setSubscription(null);
      }
      if (active) setAuthReady(true);
    };

    supabase.auth.getSession().then(({ data }) => {
      hydrateUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      hydrateUser(session?.user ?? null, event);
    });

    return () => {
      active = false;
      if (recoveryTimeoutId !== null) window.clearTimeout(recoveryTimeoutId);
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleSignInEmail = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const user = await signInWithEmail(email, password);
      setProvisioning(true);
      const data = await ensureUserProvisioned(user);
      setProfile(data.profile);
      setWallet(data.wallet);
      setSubscription(data.subscription);
      setPendingVerifyEmail(null);
      navigate('/workspace');
    } catch (err) {
      if (err instanceof UnconfirmedEmailError) {
        setPendingVerifyEmail(err.email);
        setAuthError(err.message);
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setAuthError(msg);
    } finally {
      setProvisioning(false);
    }
  };

  const handleSignUpEmail = async (
    email: string,
    password: string,
    prefs: {
      displayName?: string;
      countryCode: CountryCode;
      defaultCurrency: CurrencyCode;
      userType: UserType;
    }
  ): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { user, needsEmailConfirmation } = await signUpWithEmail(email, password, prefs);
      if (needsEmailConfirmation) {
        setPendingVerifyEmail(email.trim());
        setAuthNotice('We sent a confirmation code to your email. Enter it below to activate your account.');
        return true;
      }
      if (user) {
        setProvisioning(true);
        const data = await ensureUserProvisioned(user, prefs);
        setProfile(data.profile);
        setWallet(data.wallet);
        setSubscription(data.subscription);
        navigate('/workspace');
      }
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setAuthError(msg);
      return false;
    } finally {
      setProvisioning(false);
    }
  };

  const handleVerifyEmailCode = async (email: string, code: string): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await verifyEmailOtpCode(email, code);
      setPendingVerifyEmail(null);
      setAuthNotice('Account confirmed. Please log in.');
      navigate('/login');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to verify confirmation code.';
      setAuthError(msg);
      return false;
    }
  };

  const handleResendEmailCode = async (email: string): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await resendEmailOtpCode(email);
      setAuthNotice('A new confirmation code has been sent to your email.');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resend confirmation code.';
      setAuthError(msg);
      return false;
    }
  };

  const handleGoogleCredential = async (
    idToken: string,
    rawNonce: string
  ): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const user = await signInWithGoogleIdToken(idToken, rawNonce);
      setProvisioning(true);
      const data = await ensureUserProvisioned(user);
      setProfile(data.profile);
      setWallet(data.wallet);
      setSubscription(data.subscription);
      setPendingVerifyEmail(null);
      navigate('/workspace');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
      return false;
    } finally {
      setProvisioning(false);
    }
  };

  const handleSignOut = async () => {
    recoveryActiveRef.current = false;
    setRecoveryFlag(false);
    await logOutUser();
    setPendingPlan(null);
    navigate('/');
  };

  const handlePasswordUpdated = async () => {
    recoveryActiveRef.current = false;
    setRecoveryFlag(false);
    await supabase.auth.signOut();
    setAuthUser(null);
    setProfile(null);
    setWallet(null);
    setSubscription(null);
    setPendingVerifyEmail(null);
    setAuthError(null);
    setRecoveryExpiredMsg(null);
    setRecoveryState('invalid');
    setAuthNotice('Password updated. Please log in.');
    window.history.replaceState({}, '', '/login');
    setRoute('/login');
  };

  const handleSelectPlanFromMarketing = (cadence: PlanCadence) => {
    setPendingPlan(cadence);
    if (authUser && profile) {
      navigate('/workspace');
    } else {
      navigate('/login');
    }
  };

  // Isolated Admin Login & Dashboard route (/admin/login, /admin, and /admin/feedback)
  if (route === '/admin' || route === '/admin/login' || route === '/admin/feedback') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyAdminPanel
          initialTab={route === '/admin/feedback' ? 'feedback' : 'overview'}
          onBackToSite={() => navigate('/')}
        />
      </Suspense>
    );
  }

  // Public Legal pages (/privacy and /terms — accessible directly without login)
  if (route === '/privacy' || route === '/terms') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyLegalPage
          page={route === '/privacy' ? 'privacy' : 'terms'}
          onNavigate={(target) => {
            if (target === '/feedback') setFeedbackSource('footer');
            navigate(target);
          }}
        />
      </Suspense>
    );
  }

  // Feedback page (/feedback — accessible directly with or without logging in)
  if (route === '/feedback') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyFeedbackPage
          isAuthenticated={Boolean(authUser && profile)}
          defaultEmail={profile?.email || authUser?.email || ''}
          source={feedbackSource}
          onBackHome={() => navigate('/')}
          onOpenWorkspace={() => navigate(authUser && profile ? '/workspace' : '/login')}
          onOpenPrivacy={() => navigate('/privacy')}
          onOpenTerms={() => navigate('/terms')}
        />
      </Suspense>
    );
  }

  // Draft Resources page (/resources — preview for owner review before public linking)
  if (route === '/resources') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyResourcesPage
          onBackHome={() => navigate('/')}
          onOpenLogin={() => navigate(authUser && profile ? '/workspace' : '/login')}
          onOpenFeedback={() => {
            setFeedbackSource('web');
            navigate('/feedback');
          }}
        />
      </Suspense>
    );
  }

  // Dedicated Help & Onboarding page (/help)
  if (route === '/help') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyHelpPage
          onBackHome={() => navigate('/')}
          onOpenLogin={() => navigate(authUser && profile ? '/workspace' : '/login')}
        />
      </Suspense>
    );
  }

  // Public Forgot Password page (/forgot-password)
  if (route === '/forgot-password') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyForgotPasswordPage
          initialEmail={forgotEmailPrefill}
          onBackHome={() => navigate('/')}
          onBackToLogin={() => {
            setAuthError(null);
            setLoginInitialMode('signin');
            navigate('/login');
          }}
          onCreateAccount={(prefillEmail) => {
            setAuthError(null);
            setAuthNotice(null);
            setLoginInitialMode('signup');
            setLoginInitialEmail(prefillEmail);
            navigate('/login');
          }}
        />
      </Suspense>
    );
  }

  // Public Password Recovery page (/reset-password — never auto-redirects to /workspace)
  if (route === '/reset-password') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyResetPasswordPage
          recoveryState={recoveryState}
          expiredMessage={recoveryExpiredMsg}
          onBackHome={() => navigate('/')}
          onBackToLogin={async () => {
            recoveryActiveRef.current = false;
            setRecoveryFlag(false);
            if (authUser) {
              await supabase.auth.signOut();
              setAuthUser(null);
              setProfile(null);
              setWallet(null);
              setSubscription(null);
            }
            setAuthError(null);
            navigate('/login');
          }}
          onRequestNewLink={async () => {
            recoveryActiveRef.current = false;
            setRecoveryFlag(false);
            if (authUser) {
              await supabase.auth.signOut();
              setAuthUser(null);
              setProfile(null);
              setWallet(null);
              setSubscription(null);
            }
            setAuthError(null);
            setAuthNotice(null);
            navigate('/forgot-password');
          }}
          onPasswordUpdated={handlePasswordUpdated}
        />
      </Suspense>
    );
  }

  // Separate Customer / Member Login page (/login)
  if (route === '/login') {
    if (authUser && profile && wallet && !recoveryActiveRef.current) {
      return (
        <WorkspaceShell
          profile={profile}
          wallet={wallet}
          subscription={subscription}
          pendingPlan={pendingPlan}
          onClearPendingPlan={() => setPendingPlan(null)}
          onProfileChange={setProfile}
          onWalletChange={setWallet}
          onSubscriptionChange={setSubscription}
          onSignOut={handleSignOut}
          onGoHome={() => navigate('/')}
          onGoHelp={() => navigate('/help')}
          onGoFeedback={() => {
            setFeedbackSource('dashboard');
            navigate('/feedback');
          }}
        />
      );
    }
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyUserLoginPage
          onBackHome={() => navigate('/')}
          onSignInEmail={handleSignInEmail}
          onSignUpEmail={handleSignUpEmail}
          onVerifyCode={handleVerifyEmailCode}
          onResendCode={handleResendEmailCode}
          onGoogleCredential={handleGoogleCredential}
          onForgotPassword={(prefill) => {
            setForgotEmailPrefill(prefill);
            setAuthError(null);
            setAuthNotice(null);
            navigate('/forgot-password');
          }}
          onClearFeedback={() => {
            setAuthError(null);
            setAuthNotice(null);
          }}
          initialMode={loginInitialMode}
          initialEmail={loginInitialEmail}
          error={authError}
          notice={authNotice}
          pendingVerifyEmail={pendingVerifyEmail}
          onDismissVerify={() => setPendingVerifyEmail(null)}
        />
      </Suspense>
    );
  }

  // Authenticated Workspace (/workspace)
  if (route === '/workspace') {
    if (recoveryActiveRef.current) {
      return (
        <Suspense fallback={<RouteFallback />}>
          <LazyResetPasswordPage
            recoveryState={recoveryState}
            expiredMessage={recoveryExpiredMsg}
            onBackHome={() => navigate('/')}
            onBackToLogin={async () => {
              recoveryActiveRef.current = false;
              setRecoveryFlag(false);
              if (authUser) {
                await supabase.auth.signOut();
                setAuthUser(null);
                setProfile(null);
                setWallet(null);
                setSubscription(null);
              }
              setAuthError(null);
              navigate('/login');
            }}
            onRequestNewLink={async () => {
              recoveryActiveRef.current = false;
              setRecoveryFlag(false);
              if (authUser) {
                await supabase.auth.signOut();
                setAuthUser(null);
                setProfile(null);
                setWallet(null);
                setSubscription(null);
              }
              setAuthError(null);
              setAuthNotice(null);
              navigate('/forgot-password');
            }}
            onPasswordUpdated={handlePasswordUpdated}
          />
        </Suspense>
      );
    }

    if (!authReady || provisioning) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center gap-3 text-[var(--text-primary)]">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--text-primary)]" />
          <p className="text-sm font-medium">Loading your Noryva workspace...</p>
        </div>
      );
    }

    if (!authUser || !profile || !wallet) {
      return (
        <Suspense fallback={<RouteFallback />}>
          <LazyUserLoginPage
            onBackHome={() => navigate('/')}
            onSignInEmail={handleSignInEmail}
            onSignUpEmail={handleSignUpEmail}
            onVerifyCode={handleVerifyEmailCode}
            onResendCode={handleResendEmailCode}
            onGoogleCredential={handleGoogleCredential}
            onForgotPassword={(prefill) => {
              setForgotEmailPrefill(prefill);
              setAuthError(null);
              setAuthNotice(null);
              navigate('/forgot-password');
            }}
            onClearFeedback={() => {
              setAuthError(null);
              setAuthNotice(null);
            }}
            error={authError}
            notice={authNotice}
            pendingVerifyEmail={pendingVerifyEmail}
            onDismissVerify={() => setPendingVerifyEmail(null)}
          />
        </Suspense>
      );
    }

    return (
      <WorkspaceShell
        profile={profile}
        wallet={wallet}
        subscription={subscription}
        pendingPlan={pendingPlan}
        onClearPendingPlan={() => setPendingPlan(null)}
        onProfileChange={setProfile}
        onWalletChange={setWallet}
        onSubscriptionChange={setSubscription}
        onSignOut={handleSignOut}
        onGoHome={() => navigate('/')}
        onGoHelp={() => navigate('/help')}
        onGoFeedback={() => {
          setFeedbackSource('dashboard');
          navigate('/feedback');
        }}
      />
    );
  }

  // Public Marketing Homepage (/), plus /tax & /tax-calculator direct links (default NG)
  const isTaxRoute = route === '/tax' || route === '/tax-calculator';
  return (
    <MarketingPage
      isAuthenticated={Boolean(authUser && profile)}
      initialCountry={queryCountry}
      scrollToTax={isTaxRoute}
      onOpenLogin={() => {
        setPendingPlan(null);
        setAuthError(null);
        navigate('/login');
      }}
      onOpenHelp={() => navigate('/help')}
      onOpenWorkspace={() => navigate('/workspace')}
      onOpenAdminLogin={() => navigate('/admin/login')}
      onOpenPrivacy={() => navigate('/privacy')}
      onOpenTerms={() => navigate('/terms')}
      onOpenFeedback={() => {
        setFeedbackSource('footer');
        navigate('/feedback');
      }}
      onSelectPlan={handleSelectPlanFromMarketing}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <NoryvaApp />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
