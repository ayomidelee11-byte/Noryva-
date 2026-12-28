import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { ThemeProvider } from '@/src/components/ThemeContext';
import { MarketingPage } from '@/src/components/MarketingPage';
import { WorkspaceShell } from '@/src/components/workspace/WorkspaceShell';
import {
  ensureUserProvisioned,
  logOutUser,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  supabase,
  testConnection,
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
const LazyUserLoginPage = lazy(() => import('@/src/components/UserLoginPage'));
const LazyAdminPanel = lazy(() =>
  import('@/src/components/admin/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);

type RoutePath = '/' | '/tax' | '/tax-calculator' | '/help' | '/login' | '/workspace' | '/admin' | '/admin/login';

function resolveRoute(): RoutePath {
  const path = window.location.pathname;
  if (path === '/admin/login' || path.startsWith('/admin/login/')) return '/admin/login';
  if (path === '/admin' || path.startsWith('/admin/')) return '/admin';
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
      <Loader2 className="w-6 h-6 animate-spin text-[#EAB308]" />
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
  const [pendingPlan, setPendingPlan] = useState<PlanCadence | null>(null);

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

    const hydrateUser = async (user: AuthUser | null) => {
      if (!active) return;
      setAuthUser(user);
      if (user) {
        setProvisioning(true);
        try {
          const data = await ensureUserProvisioned(user);
          if (!active) return;
          setProfile(data.profile);
          setWallet(data.wallet);
          setSubscription(data.subscription);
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

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      hydrateUser(session?.user ?? null);
    });

    return () => {
      active = false;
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
      navigate('/workspace');
    } catch (err) {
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
  ) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { user, needsEmailConfirmation } = await signUpWithEmail(email, password, prefs);
      if (needsEmailConfirmation) {
        setAuthNotice('Account created! Check your email to confirm your address, then sign in.');
        return;
      }
      if (user) {
        setProvisioning(true);
        const data = await ensureUserProvisioned(user, prefs);
        setProfile(data.profile);
        setWallet(data.wallet);
        setSubscription(data.subscription);
        navigate('/workspace');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setAuthError(msg);
    } finally {
      setProvisioning(false);
    }
  };

  const handleContinueWithGoogle = async () => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in is not enabled yet in Supabase.';
      setAuthError(msg);
    }
  };

  const handleSignOut = async () => {
    await logOutUser();
    setPendingPlan(null);
    navigate('/');
  };

  const handleSelectPlanFromMarketing = (cadence: PlanCadence) => {
    setPendingPlan(cadence);
    if (authUser && profile) {
      navigate('/workspace');
    } else {
      navigate('/login');
    }
  };

  // Isolated Admin Login & Dashboard route (/admin/login and /admin)
  if (route === '/admin' || route === '/admin/login') {
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyAdminPanel onBackToSite={() => navigate('/')} />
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

  // Separate Customer / Member Login page (/login)
  if (route === '/login') {
    if (authUser && profile && wallet) {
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
        />
      );
    }
    return (
      <Suspense fallback={<RouteFallback />}>
        <LazyUserLoginPage
          onBackHome={() => navigate('/')}
          onSignInEmail={handleSignInEmail}
          onSignUpEmail={handleSignUpEmail}
          onContinueWithGoogle={handleContinueWithGoogle}
          error={authError}
          notice={authNotice}
        />
      </Suspense>
    );
  }

  // Authenticated Workspace (/workspace)
  if (route === '/workspace') {
    if (!authReady || provisioning) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center gap-3 text-[var(--text-primary)]">
          <Loader2 className="w-7 h-7 animate-spin text-[#EAB308]" />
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
            onContinueWithGoogle={handleContinueWithGoogle}
            error={authError}
            notice={authNotice}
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
