import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Calculator,
  Check,
  Clock,
  Download,
  Menu,
  Minus,
  Play,
  PlayCircle,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { FloatingAiFab } from '@/src/components/FloatingAiFab';
import { PLAN_PRICING, type PlanCadence } from '@/src/types';
import { COMPARISON_ROWS, PLAN_CARD_META, PLAN_ORDER } from '@/src/lib/planLimits';
import type { CalculatorCountryCode } from '@/src/lib/taxProfiles';

const LazyDemoWalkthroughModal = lazy(() => import('@/src/components/demo/DemoWalkthroughModal'));
import { ProductShowcaseFrame } from '@/src/components/demo/ProductShowcaseFrame';

interface MarketingPageProps {
  isAuthenticated: boolean;
  initialCountry?: CalculatorCountryCode;
  scrollToTax?: boolean;
  onOpenLogin: () => void;
  onOpenHelp: () => void;
  onOpenWorkspace: () => void;
  onOpenAdminLogin: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onSelectPlan: (cadence: PlanCadence) => void;
}

const HOW_IT_WORKS = [
  {
    icon: Wallet,
    title: '01. Track money',
    text: 'Log income and expenses in Naira or any major currency.',
  },
  {
    icon: Calculator,
    title: '02. Estimate tax',
    text: 'Adapts to any tax year. Nigeria rules by default, switch globally anytime.',
  },
  {
    icon: Download,
    title: '03. Export reports',
    text: 'Download clean Excel, CSV, PDF, or PNG files in one click.',
  },
];

type SectionId = 'home' | 'tax-analysis' | 'pricing';

export function MarketingPage({
  isAuthenticated,
  initialCountry: _initialCountry = 'NG',
  scrollToTax = false,
  onOpenLogin,
  onOpenHelp,
  onOpenWorkspace,
  onOpenAdminLogin,
  onOpenPrivacy,
  onOpenTerms,
  onSelectPlan,
}: MarketingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>(scrollToTax ? 'tax-analysis' : 'home');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  useEffect(() => {
    if (!scrollToTax) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById('tax-analysis');
      if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 60);
    return () => window.clearTimeout(t);
  }, [scrollToTax]);

  const progressBarRef = useRef<HTMLDivElement>(null);
  const heroSentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections: SectionId[] = ['home', 'tax-analysis', 'pricing'];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id as SectionId;
            if (sections.includes(id)) setActiveSection(id);
          }
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );

    sections.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    const sentinel = heroSentinelRef.current;
    const backObserver = new IntersectionObserver(
      ([entry]) => setShowBackToTop(!entry.isIntersecting),
      { threshold: 0 }
    );
    if (sentinel) backObserver.observe(sentinel);

    return () => {
      observer.disconnect();
      backObserver.disconnect();
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio})`;
      }
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateProgress);
    };
    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const navLinkClass = (active: boolean) =>
    `relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      active
        ? 'text-[var(--text-primary)] after:content-[""] after:absolute after:left-0 after:right-0 after:-bottom-1 after:h-[2px] after:bg-[#EAB308]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Crisp White Sticky Header */}
      <header className="sticky top-0 z-40 w-full bg-[var(--bg-header)] backdrop-blur-sm border-b border-[var(--border-hairline)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#home" className="shrink-0 whitespace-nowrap">
            <BrandMark />
          </a>

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            <a href="#tax-analysis" className={navLinkClass(activeSection === 'tax-analysis')}>
              Calculator
            </a>
            <a href="#pricing" className={navLinkClass(activeSection === 'pricing')}>
              Pricing
            </a>
            <button
              type="button"
              onClick={onOpenHelp}
              className="py-1 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Help
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              title="Watch quick demo"
              aria-label="Watch quick demo"
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:border-[#EAB308] hover:text-[#EAB308] transition-colors cursor-pointer shrink-0"
            >
              <PlayCircle className="w-4 h-4" />
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={isAuthenticated ? onOpenWorkspace : onOpenLogin}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthenticated ? 'Workspace' : 'Log In'}
            </button>
          </div>

          <div className="md:hidden flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              aria-label="Watch quick demo"
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:border-[#EAB308] cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-lg cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <div aria-hidden="true" className="h-[2px] w-full bg-transparent overflow-hidden">
          <div
            ref={progressBarRef}
            className="h-full w-full bg-[var(--accent-cobalt)] origin-left will-change-transform"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] px-5 py-3.5 space-y-2">
            <a href="#tax-analysis" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[var(--text-primary)]">
              Calculator
            </a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[var(--text-primary)]">
              Pricing
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setDemoOpen(true);
              }}
              className="flex items-center gap-2 w-full text-left py-2 text-sm font-medium text-[var(--text-primary)] cursor-pointer"
            >
              <PlayCircle className="w-4 h-4 text-[#EAB308]" />
              Watch Demo
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenHelp();
              }}
              className="block w-full text-left py-2 text-sm font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Help
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                isAuthenticated ? onOpenWorkspace() : onOpenLogin();
              }}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[#EAB308] text-[#0F172A] cursor-pointer"
            >
              {isAuthenticated ? 'Open Workspace' : 'Log In'}
            </button>
          </div>
        )}
      </header>

      {/* Band 1: Clean White Hero — Clear Concept in 3 Seconds */}
      <section
        id="home"
        className="w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-6 min-w-0">
            <h1
              className="font-display font-bold leading-[1.1] tracking-tight text-[var(--text-primary)] mb-4"
              style={{ fontSize: 'clamp(2.1rem, 4.0vw, 3.2rem)', textWrap: 'balance' }}
            >
              Track your money.{' '}
              <span className="gold-phrase">Estimate your tax</span>.
            </h1>
            <p className="text-base text-[var(--text-secondary)] leading-relaxed max-w-lg mb-6">
              Simple income tracking, adaptable multi-year tax estimates for Nigeria &amp; global markets, and one-click Excel or PDF exports.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onOpenLogin}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] transition-colors cursor-pointer"
              >
                {isAuthenticated ? 'Open Workspace' : 'Start Free Trial'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#tax-analysis"
                className="inline-flex items-center px-5 py-3 text-sm font-semibold rounded-lg bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--accent-cobalt)] transition-colors"
              >
                Try Calculator
              </a>
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:text-[#EAB308] transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-[#EAB308]/15 border border-[#EAB308]/50 text-[#EAB308] inline-flex items-center justify-center shrink-0">
                  <Play className="w-3 h-3 fill-current ml-0.5" />
                </span>
                Full Tour
              </button>
            </div>
          </div>

          {/* Supabase-Style Clean Light Auto-Looping Product Video Frame */}
          <div className="lg:col-span-6 min-w-0">
            <ProductShowcaseFrame onOpenFullTour={() => setDemoOpen(true)} />
          </div>
        </div>
        <div ref={heroSentinelRef} className="h-px w-full" aria-hidden="true" />
      </section>

      {/* Band 2: Compact 3-Step Overview */}
      <section className="w-full bg-[var(--bg-surface-secondary)] border-b border-[var(--border-hairline)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5 flex items-start gap-3.5"
                >
                  <span className="w-9 h-9 rounded-lg bg-[#EAB308]/12 text-[#CA8A04] dark:text-[#EAB308] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)] mb-1">
                      {item.title}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {item.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Band 3: Tax Calculator — requires sign-up to use 3 free tries */}
      <section id="tax-analysis" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 w-full min-w-0 scroll-mt-20">
        <div className="mb-5">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Multi-jurisdiction tax calculator
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Starts on Nigeria (NGN ₦). Sign up to run 3 free tries (60 points, 20 points per completed calculation).
          </p>
        </div>

        <div className="relative w-full max-w-full min-w-0 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] overflow-hidden">
          {isAuthenticated ? (
            <div className="p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  Your calculator is ready in your workspace
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Open the Tax Centre in your workspace to run calculations using your account&apos;s server-tracked free tries or active plan. Viewing pages, saving records, and failed calculations never use points.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] transition-colors shrink-0 cursor-pointer"
              >
                Open Tax Centre
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <div
                aria-hidden="true"
                className="pointer-events-none select-none opacity-35 blur-[2px] p-6 sm:p-8"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                  <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--text-secondary)]">Declared Income (NGN)</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-1">₦12,000,000</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--text-secondary)]">Reliefs &amp; Adjustments</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-1">₦1,460,000</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--text-secondary)]">Estimated Tax</p>
                    <p className="font-display text-xl font-bold tabular-nums mt-1">₦1,642,000</p>
                  </div>
                </div>
                <div className="h-24 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]" />
              </div>

              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-panel)]/75 backdrop-blur-[1px]">
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] mb-2">
                  Sign up to try your 3 free calculations
                </h3>
                <p className="text-sm text-[var(--text-secondary)] max-w-md mb-5">
                  Create a free account to get 3 free tries (60 points, 20 points per completed tax calculation). Your balance is saved to your account across devices.
                </p>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] transition-colors cursor-pointer"
                >
                  Sign up for 3 free tries
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Band 4: Redesigned Pricing Section */}
      <section id="pricing" className="border-t border-b border-[var(--border-hairline)] bg-[var(--bg-surface-secondary)] py-12 sm:py-14 scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Choose your plan
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-1.5">
              Know your money. Know your tax. Start free with 3 free tries (60 points, 20 points per completed tax calculation).
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-2">
              Secure checkout via Paystack. Plans do not auto-renew—you pay again when a plan ends. Full refund within 7 days of a first purchase on request by email.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {PLAN_ORDER.map((cadence) => {
              const plan = PLAN_PRICING[cadence];
              const meta = PLAN_CARD_META[cadence];
              const featured = cadence === 'yearly';
              return (
                <div
                  key={cadence}
                  className={`relative rounded-2xl p-5 flex flex-col justify-between border transition-colors ${
                    featured
                      ? 'bg-[var(--bg-panel)] border-2 border-[#EAB308] shadow-sm'
                      : 'bg-[var(--bg-panel)] border-[var(--border-hairline)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 min-h-[24px] mb-2">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[var(--text-primary)]">
                        {plan.label}
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        {plan.savingsTag && (
                          <span className="text-[11px] font-semibold text-[#10B981]">
                            {plan.savingsTag}
                          </span>
                        )}
                      </div>
                    </div>

                    {meta.badge && (
                      <div className="mb-2">
                        <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EAB308] text-[#0F172A]">
                          {meta.badge}
                        </span>
                      </div>
                    )}

                    <p className="font-display text-3xl font-bold tabular-nums text-[var(--text-primary)] mb-5">
                      ${plan.priceUsd}{' '}
                      <span className="text-xs font-normal text-[var(--text-secondary)]">
                        / {plan.periodLabel.replace('per ', '')}
                      </span>
                    </p>

                    <ul className="space-y-2.5 mb-6 border-t border-[var(--border-hairline)] pt-4">
                      {meta.features.map((item) => (
                        <li
                          key={item.text}
                          className="flex items-start gap-2 text-xs leading-snug"
                        >
                          {item.comingSoon ? (
                            <Clock
                              aria-hidden="true"
                              className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5"
                            />
                          ) : (
                            <Check
                              aria-hidden="true"
                              className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5"
                            />
                          )}
                          <span
                            className={
                              item.comingSoon
                                ? 'text-[var(--text-secondary)]'
                                : 'text-[var(--text-primary)]'
                            }
                          >
                            {item.text}
                            {item.comingSoon && (
                              <span className="ml-1.5 text-[11px] italic text-[var(--text-secondary)]">
                                Coming soon
                              </span>
                            )}
                            {item.note && (
                              <span className="block text-[11px] text-[var(--text-secondary)] italic mt-0.5">
                                {item.note}
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPlan(cadence)}
                    className={`w-full py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      featured
                        ? 'bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A]'
                        : 'bg-[var(--bg-surface-secondary)] hover:border-[var(--accent-cobalt)] border border-[var(--border-hairline)] text-[var(--text-primary)]'
                    }`}
                  >
                    {meta.ctaLabel}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Plan Comparison Table */}
          <div className="mt-10">
            <div className="mb-4">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Compare plans
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                All features listed on each plan are live today. Limits are enforced on the server.
              </p>
            </div>

            <div className="w-full max-w-full overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
              <table className="w-full min-w-[680px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]">
                    <th className="py-3.5 px-4 text-xs font-semibold text-[var(--text-primary)] w-[36%]">
                      Feature
                    </th>
                    {PLAN_ORDER.map((cadence) => {
                      const plan = PLAN_PRICING[cadence];
                      const isYearly = cadence === 'yearly';
                      return (
                        <th
                          key={cadence}
                          className={`py-3.5 px-3 text-center text-xs font-semibold ${
                            isYearly
                              ? 'bg-[#EAB308]/10 text-[var(--text-primary)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="font-display font-bold">{plan.label}</div>
                          <div className="text-[11px] font-normal text-[var(--text-secondary)] tabular-nums mt-0.5">
                            ${plan.priceUsd} {plan.periodLabel}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-xs">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="hover:bg-[var(--bg-panel-subtle)]/50 transition-colors">
                      <td className="py-3 px-4 text-[var(--text-primary)] font-medium">
                        {row.feature}
                        {row.comingSoon && (
                          <span className="ml-1.5 text-[11px] font-normal italic text-[var(--text-secondary)]">
                            (Coming soon)
                          </span>
                        )}
                      </td>
                      {PLAN_ORDER.map((cadence) => {
                        const val = row[cadence];
                        const isYearly = cadence === 'yearly';
                        return (
                          <td
                            key={cadence}
                            className={`py-3 px-3 text-center tabular-nums ${
                              isYearly ? 'bg-[#EAB308]/6' : ''
                            }`}
                          >
                            {val === true ? (
                              <Check
                                aria-label="Included"
                                className="w-4 h-4 text-[#10B981] mx-auto"
                              />
                            ) : val === false ? (
                              <Minus
                                aria-label="Not included"
                                className="w-4 h-4 text-[var(--border-hairline)] mx-auto"
                              />
                            ) : (
                              <span
                                className={
                                  val === 'Coming soon'
                                    ? 'text-[11px] italic text-[var(--text-secondary)]'
                                    : 'text-[var(--text-primary)] font-medium'
                                }
                              >
                                {val}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Minimal Single-Row Footer */}
      <footer className="bg-[var(--bg-canvas)] py-6 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <BrandMark />
            <a href="#tax-analysis" className="hover:text-[var(--text-primary)]">Calculator</a>
            <a href="#pricing" className="hover:text-[var(--text-primary)]">Pricing</a>
            <button type="button" onClick={() => setDemoOpen(true)} className="hover:text-[var(--text-primary)] cursor-pointer">
              Demo
            </button>
            <button type="button" onClick={onOpenHelp} className="hover:text-[var(--text-primary)] cursor-pointer">
              Help
            </button>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onOpenPrivacy();
              }}
              className="hover:text-[var(--text-primary)]"
            >
              Privacy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onOpenTerms();
              }}
              className="hover:text-[var(--text-primary)]"
            >
              Terms
            </a>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <p>© {new Date().getFullYear()} Noryva</p>
            <button
              type="button"
              onClick={onOpenAdminLogin}
              title="Admin Portal Sign-In"
              aria-label="Open Admin Portal"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#0F172A] hover:bg-[#EAB308] hover:border-[#EAB308] transition-colors cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="fixed bottom-6 left-4 sm:left-6 z-40 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-cobalt)] transition-colors cursor-pointer"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          Top
        </button>
      )}

      <FloatingAiFab onOpenLogin={onOpenLogin} onOpenHelp={onOpenHelp} />

      {demoOpen && (
        <Suspense fallback={null}>
          <LazyDemoWalkthroughModal
            open={demoOpen}
            onClose={() => setDemoOpen(false)}
            isAuthenticated={isAuthenticated}
            onPrimaryAction={isAuthenticated ? onOpenWorkspace : onOpenLogin}
          />
        </Suspense>
      )}
    </div>
  );
}
