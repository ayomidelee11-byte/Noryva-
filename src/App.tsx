import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Clock, Loader2 } from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { ThemeProvider } from '@/src/components/ThemeContext';
import { MarketingPage } from '@/src/components/MarketingPage';
import { WorkspaceShell } from '@/src/components/workspace/WorkspaceShell';
import type { RecoveryState } from '@/src/components/ResetPasswordPage';
import {
  clearAllUserDrafts,
  clearLastActivity,
  getInactivityRemainingMs,
  getLastActivity,
  INACTIVITY_WARNING_MS,
  loadLastLocationForUser,
  sanitizeInternalPath,
  saveLastLocation,
  setLastActivity,
  subscribeCrossTabActivity,
  type SafeWorkspaceTab,
} from '@/src/lib/sessionState';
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
  updateUserProfile,
  verifyEmailOtpCode,
  type AuthUser,
} from '@/src/lib/supabase';
import { JURISDICTION_LIST, TAX_RULES } from '@/src/lib/taxEngine';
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
  const [queryCountry, setQueryCountry] = useState<CalculatorCountryCode | null>(() => resolveJurisdictionFromQuery());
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
  const [workspaceTab, setWorkspaceTab] = useState<SafeWorkspaceTab>('overview');
  const [inactivitySecondsLeft, setInactivitySecondsLeft] = useState<number | null>(null);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [setupCountry, setSetupCountry] = useState<CountryCode | ''>('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const recoveryActiveRef = useRef(hasRecoveryFlag());
  const inactivityLoggingOutRef = useRef(false);
  const lastActivityWriteRef = useRef(0);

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

      // Pre-provision reopen check: if reopening after 30+ minutes idle, sign out cleanly before workspace renders
      if (
        user &&
        !isOAuthReturn &&
        (!event || event === 'INITIAL_SESSION') &&
        getLastActivity() > 0 &&
        getInactivityRemainingMs() <= 0
      ) {
        clearLastActivity();
        await supabase.auth.signOut().catch(() => undefined);
        if (!active) return;
        setAuthUser(null);
        setProfile(null);
        setWallet(null);
        setSubscription(null);
        setPendingVerifyEmail(null);
        setAuthError(null);
        setAuthNotice('You were signed out due to inactivity.');
        window.history.replaceState({}, '', '/login');
        setRoute('/login');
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
            if (isOAuthReturn) {
              const now = Date.now();
              lastActivityWriteRef.current = now;
              setLastActivity(now, true);
              setInactivitySecondsLeft(null);
            }
            const pathNow = window.location.pathname;
            if (pathNow === '/' || pathNow === '/login' || pathNow.startsWith('/login/')) {
              const saved = loadLastLocationForUser(user.id);
              const resumePath = sanitizeInternalPath(saved?.path) || '/workspace';
              if (saved?.tab) {
                setWorkspaceTab(saved.tab);
              }
              window.history.replaceState({}, '', resumePath);
              setRoute(resumePath as RoutePath);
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

  // Load saved workspace tab whenever an authenticated user hydrates (reload / reopen)
  useEffect(() => {
    if (!authUser?.id || recoveryActiveRef.current) return;
    const saved = loadLastLocationForUser(authUser.id);
    if (saved?.tab) {
      setWorkspaceTab(saved.tab);
    }
  }, [authUser?.id]);

  // Save last safe internal page & workspace tab for the signed-in user
  useEffect(() => {
    if (!authUser?.id || !authReady || recoveryActiveRef.current) return;
    const safePath = sanitizeInternalPath(route);
    if (!safePath) return;
    saveLastLocation(authUser.id, safePath, safePath === '/workspace' ? workspaceTab : undefined);
  }, [authUser?.id, authReady, route, workspaceTab]);

  // 30-minute inactivity auto-logout with 1-minute warning, cross-tab sync, and reopen check
  useEffect(() => {
    if (!authUser || recoveryActiveRef.current) {
      setInactivitySecondsLeft(null);
      inactivityLoggingOutRef.current = false;
      return;
    }

    const triggerTimeoutSignOut = async () => {
      if (inactivityLoggingOutRef.current) return;
      inactivityLoggingOutRef.current = true;
      setInactivitySecondsLeft(null);
      clearLastActivity();
      // Preserve lastLocation & per-user unfinished drafts so they can resume after signing back in
      await supabase.auth.signOut().catch(() => undefined);
      setAuthUser(null);
      setProfile(null);
      setWallet(null);
      setSubscription(null);
      setPendingVerifyEmail(null);
      setAuthError(null);
      setAuthNotice('You were signed out due to inactivity.');
      window.history.replaceState({}, '', '/login');
      setRoute('/login');
      inactivityLoggingOutRef.current = false;
    };

    const evaluateInactivity = () => {
      if (inactivityLoggingOutRef.current) return;
      if (!getLastActivity()) {
        setLastActivity(Date.now(), false);
        setInactivitySecondsLeft(null);
        return;
      }
      const remaining = getInactivityRemainingMs();
      if (remaining <= 0) {
        triggerTimeoutSignOut();
      } else if (remaining <= INACTIVITY_WARNING_MS) {
        setInactivitySecondsLeft(Math.max(1, Math.ceil(remaining / 1000)));
      } else {
        setInactivitySecondsLeft(null);
      }
    };

    // Immediate check handles reopening the tab or browser after 30+ minutes away
    evaluateInactivity();

    const recordUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityWriteRef.current < 4000) return;
      lastActivityWriteRef.current = now;
      setLastActivity(now, true);
      setInactivitySecondsLeft(null);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    for (const evt of events) {
      window.addEventListener(evt, recordUserActivity, { passive: true });
    }
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        evaluateInactivity();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    const unsubscribeCrossTab = subscribeCrossTabActivity(() => {
      setInactivitySecondsLeft(null);
    });

    const intervalId = window.setInterval(evaluateInactivity, 1000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, recordUserActivity);
      }
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      unsubscribeCrossTab();
      window.clearInterval(intervalId);
    };
  }, [authUser?.id]);

  const handleStaySignedIn = () => {
    const now = Date.now();
    lastActivityWriteRef.current = now;
    setLastActivity(now, true);
    setInactivitySecondsLeft(null);
  };

  const resumeAfterLogin = (uid: string) => {
    const now = Date.now();
    lastActivityWriteRef.current = now;
    setLastActivity(now, true);
    setInactivitySecondsLeft(null);

    const saved = loadLastLocationForUser(uid);
    const targetPath = sanitizeInternalPath(saved?.path) || '/workspace';
    if (saved?.tab) {
      setWorkspaceTab(saved.tab);
    } else {
      setWorkspaceTab('overview');
    }
    navigate(targetPath as RoutePath);
  };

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
      resumeAfterLogin(user.id);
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
        resumeAfterLogin(user.id);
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
    rawNonce: string,
    prefs?: { countryCode?: CountryCode; defaultCurrency?: CurrencyCode; userType?: UserType }
  ): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const user = await signInWithGoogleIdToken(idToken, rawNonce);
      setProvisioning(true);
      const data = await ensureUserProvisioned(user, prefs);
      setProfile(data.profile);
      setWallet(data.wallet);
      setSubscription(data.subscription);
      setPendingVerifyEmail(null);
      resumeAfterLogin(user.id);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
      return false;
    } finally {
      setProvisioning(false);
    }
  };

  const handleCompleteCountrySetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !profile) return;
    if (!setupCountry) {
      setSetupError('Please select your country to continue.');
      return;
    }
    setSetupBusy(true);
    setSetupError(null);
    try {
      const derivedCurrency = TAX_RULES[setupCountry].currency;
      await updateUserProfile(authUser.id, {
        countryCode: setupCountry,
        defaultCurrency: derivedCurrency,
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              countryCode: setupCountry,
              defaultCurrency: derivedCurrency,
            }
          : prev
      );
      setSetupCountry('');
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Could not save your country. Please try again.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleSignOut = async () => {
    setSignOutConfirmOpen(false);
    const uid = authUser?.id || profile?.uid || '';
    if (uid) {
      clearAllUserDrafts(uid);
    }
    clearLastActivity();
    setInactivitySecondsLeft(null);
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

  const renderRoute = () => {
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
      if (!profile.countryCode || !profile.defaultCurrency) {
        return (
          <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4">
            <form
              onSubmit={handleCompleteCountrySetup}
              className="w-full max-w-md noryva-card p-6 sm:p-8 space-y-5"
            >
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Select your country
                </h1>
                <p className="text-sm text-[var(--text-secondary)] mt-1.5">
                  We&apos;ll set up your workspace currency and tax rules automatically.
                </p>
              </div>
              <label className="block">
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Country
                </span>
                <select
                  required
                  value={setupCountry}
                  onChange={(e) => {
                    setSetupCountry(e.target.value as CountryCode | '');
                    setSetupError(null);
                  }}
                  className="w-full h-11 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
                >
                  <option value="">Select your country</option>
                  {JURISDICTION_LIST.map((j) => (
                    <option key={j.countryCode} value={j.countryCode}>
                      {j.countryName}
                    </option>
                  ))}
                </select>
                {setupCountry && (
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Currency: <strong className="text-[var(--text-primary)]">{TAX_RULES[setupCountry].currency}</strong>
                  </p>
                )}
              </label>
              {setupError && (
                <div className="p-3 text-xs font-medium text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl">
                  {setupError}
                </div>
              )}
              <button
                type="submit"
                disabled={setupBusy || !setupCountry}
                className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] rounded-full text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {setupBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Continue
              </button>
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(true)}
                className="w-full text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Log out
              </button>
            </form>
          </div>
        );
      }
      return (
        <WorkspaceShell
          profile={profile}
          wallet={wallet}
          subscription={subscription}
          pendingPlan={pendingPlan}
          initialTab={workspaceTab}
          onTabChange={setWorkspaceTab}
          onClearPendingPlan={() => setPendingPlan(null)}
          onProfileChange={setProfile}
          onWalletChange={setWallet}
          onSubscriptionChange={setSubscription}
          onSignOut={() => setSignOutConfirmOpen(true)}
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

    if (!profile.countryCode || !profile.defaultCurrency) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteCountrySetup}
            className="w-full max-w-md noryva-card p-6 sm:p-8 space-y-5"
          >
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Select your country
              </h1>
              <p className="text-sm text-[var(--text-secondary)] mt-1.5">
                We&apos;ll set up your workspace currency and tax rules automatically.
              </p>
            </div>
            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Country
              </span>
              <select
                required
                value={setupCountry}
                onChange={(e) => {
                  setSetupCountry(e.target.value as CountryCode | '');
                  setSetupError(null);
                }}
                className="w-full h-11 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              >
                <option value="">Select your country</option>
                {JURISDICTION_LIST.map((j) => (
                  <option key={j.countryCode} value={j.countryCode}>
                    {j.countryName}
                  </option>
                ))}
              </select>
              {setupCountry && (
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  Currency: <strong className="text-[var(--text-primary)]">{TAX_RULES[setupCountry].currency}</strong>
                </p>
              )}
            </label>
            {setupError && (
              <div className="p-3 text-xs font-medium text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl">
                {setupError}
              </div>
            )}
            <button
              type="submit"
              disabled={setupBusy || !setupCountry}
              className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] rounded-full text-sm font-bold disabled:opacity-60 cursor-pointer"
            >
              {setupBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue
            </button>
            <button
              type="button"
              onClick={() => setSignOutConfirmOpen(true)}
              className="w-full text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Log out
            </button>
          </form>
        </div>
      );
    }

    return (
      <WorkspaceShell
        profile={profile}
        wallet={wallet}
        subscription={subscription}
        pendingPlan={pendingPlan}
        initialTab={workspaceTab}
        onTabChange={setWorkspaceTab}
        onClearPendingPlan={() => setPendingPlan(null)}
        onProfileChange={setProfile}
        onWalletChange={setWallet}
        onSubscriptionChange={setSubscription}
        onSignOut={() => setSignOutConfirmOpen(true)}
        onGoHome={() => navigate('/')}
        onGoHelp={() => navigate('/help')}
        onGoFeedback={() => {
          setFeedbackSource('dashboard');
          navigate('/feedback');
        }}
      />
    );
  }

  // Public Marketing Homepage (/), plus /tax & /tax-calculator direct links (no country preselected)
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
  };

  const showInactivityWarning =
    inactivitySecondsLeft !== null && Boolean(authUser) && !recoveryActiveRef.current;

  return (
    <>
      {renderRoute()}
      {showInactivityWarning && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inactivity-warning-title"
        >
          <div className="w-full max-w-md rounded-[24px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-2xl p-6 sm:p-7 text-[var(--text-primary)]">
            <div className="w-12 h-12 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center mb-4">
              <Clock className="w-6 h-6" />
            </div>
            <h2
              id="inactivity-warning-title"
              className="text-xl font-bold tracking-tight mb-2"
            >
              Still there?
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] mb-6">
              For your security, you will be signed out in{' '}
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                {inactivitySecondsLeft} {inactivitySecondsLeft === 1 ? 'second' : 'seconds'}
              </span>{' '}
              due to inactivity. Your current page and unfinished entries will be saved for when you return.
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button
                type="button"
                onClick={handleSignOut}
                className="px-5 py-2.5 rounded-full text-sm font-semibold border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors cursor-pointer"
              >
                Log out
              </button>
              <button
                type="button"
                onClick={handleStaySignedIn}
                autoFocus
                className="px-6 py-2.5 rounded-full text-sm font-semibold bg-[#CCFF33] text-[#111418] hover:brightness-95 transition-all cursor-pointer"
              >
                Stay signed in
              </button>
            </div>
          </div>
        </div>
      )}
      {signOutConfirmOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-confirm-title"
        >
          <div className="w-full max-w-sm rounded-[24px] bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-2xl p-6 text-[var(--text-primary)] space-y-5">
            <h2
              id="signout-confirm-title"
              className="text-lg font-bold tracking-tight"
            >
              Do you want to sign out?
            </h2>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(false)}
                autoFocus
                className="px-5 py-2.5 rounded-full text-sm font-semibold border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors cursor-pointer"
              >
                Go back
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-6 py-2.5 rounded-full text-sm font-semibold bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity cursor-pointer"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}
    </>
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
