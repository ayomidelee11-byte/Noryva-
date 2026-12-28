import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Check,
  Compass,
  Eye,
  Menu,
  Play,
  PlayCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { FloatingAiFab } from '@/src/components/FloatingAiFab';
import { PLAN_PRICING, type PlanCadence } from '@/src/types';
import type { CalculatorCountryCode } from '@/src/lib/taxProfiles';

const LazyTaxAnalysisSheet = lazy(() => import('@/src/components/TaxAnalysisSheet'));
const LazyDemoWalkthroughModal = lazy(() => import('@/src/components/demo/DemoWalkthroughModal'));

interface MarketingPageProps {
  isAuthenticated: boolean;
  initialCountry?: CalculatorCountryCode;
  scrollToTax?: boolean;
  onOpenLogin: () => void;
  onOpenHelp: () => void;
  onOpenWorkspace: () => void;
  onOpenAdminLogin: () => void;
  onSelectPlan: (cadence: PlanCadence) => void;
}

const BENTO_WORKSPACE_WEBP = '/src/assets/images/bento_global_workspace.webp';
const BENTO_TAX_WEBP = '/src/assets/images/bento_tax_clarity.webp';
const PLAN_ORDER: PlanCadence[] = ['weekly', 'monthly', 'quarterly', 'yearly'];

type SectionId = 'home' | 'mission-vision' | 'tax-analysis';

export function MarketingPage({
  isAuthenticated,
  initialCountry = 'NG',
  scrollToTax = false,
  onOpenLogin,
  onOpenHelp,
  onOpenWorkspace,
  onOpenAdminLogin,
  onSelectPlan,
}: MarketingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>(scrollToTax ? 'tax-analysis' : 'home');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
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

  // Active-section highlighting & Back-to-Top visibility via IntersectionObserver (no continuous scroll reads!)
  useEffect(() => {
    const sections: SectionId[] = ['home', 'mission-vision', 'tax-analysis'];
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
      ([entry]) => {
        setShowBackToTop(!entry.isIntersecting);
      },
      { threshold: 0 }
    );
    if (sentinel) backObserver.observe(sentinel);

    return () => {
      observer.disconnect();
      backObserver.disconnect();
    };
  }, []);

  // Lightweight GPU-composited scroll progress bar via transform: scaleX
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
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Sticky Top Navigation Bar — 3 zones + 2px Electric Cobalt scroll progress bar */}
      <header className="sticky top-0 z-40 bg-[var(--bg-header)] border-b border-[var(--border-hairline)]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#home" className="shrink-0 whitespace-nowrap">
            <BrandMark />
          </a>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
            <a href="#home" className={navLinkClass(activeSection === 'home')}>
              Home
            </a>
            <a href="#tax-analysis" className={navLinkClass(activeSection === 'tax-analysis')}>
              Tax Analysis
            </a>
            <a href="#mission-vision" className={navLinkClass(activeSection === 'mission-vision')}>
              Mission &amp; Vision
            </a>
            <button
              type="button"
              onClick={onOpenHelp}
              className="py-1 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Help
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              title="Watch interactive walkthrough"
              aria-label="Watch interactive walkthrough"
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

          <div className="md:hidden flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              title="Watch demo walkthrough"
              aria-label="Watch demo walkthrough"
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:border-[#EAB308] hover:text-[#EAB308] transition-colors cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="p-2 text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-lg cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* 2px Electric Cobalt Scroll Progress Bar */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-transparent overflow-hidden"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full bg-[var(--accent-cobalt)] origin-left will-change-transform"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] px-6 py-4 space-y-2.5">
            <a href="#home" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[var(--text-primary)]">
              Home
            </a>
            <a href="#tax-analysis" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[var(--text-primary)]">
              Tax Analysis
            </a>
            <a href="#mission-vision" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[var(--text-primary)]">
              Mission &amp; Vision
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
              Demo Walkthrough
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

      {/* Hero Section — Seamless Right-Hand CSS Background Layer + Directional Scrim */}
      <section
        id="home"
        className="relative overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
      >
        <div
          aria-hidden="true"
          className="hero-bg-layer absolute inset-y-0 right-0 w-full lg:w-[68%] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="hero-scrim-overlay absolute inset-0 pointer-events-none"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-6 py-14 lg:py-20">
          <div className="max-w-2xl">
            <p className="eyebrow-label mb-4">
              Global Financial Intelligence &amp; Tax Platform
            </p>
            <h1
              className="font-display font-bold leading-[1.08] mb-6"
              style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.75rem)', textWrap: 'balance' }}
            >
              <span className="hero-headline-gradient">Financial clarity, built for </span>
              <span className="gold-phrase">the world</span>
              <span className="hero-headline-gradient">.</span>
            </h1>
            <p className="text-base lg:text-lg text-[var(--text-secondary)] leading-relaxed max-w-xl mb-8">
              Track multi-currency income and expenses, model liabilities live in an Excel-style tax grid, and ask guided AI questions grounded strictly in your records.
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onOpenLogin}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAuthenticated ? 'Open Workspace' : 'Start 60-Point Free Trial'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#tax-analysis"
                className="inline-flex items-center px-6 py-3.5 text-sm font-semibold rounded-lg bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--accent-cobalt)] transition-colors whitespace-nowrap shrink-0"
              >
                Try Tax Analysis Grid
              </a>
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[var(--text-primary)] hover:text-[#EAB308] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-[#EAB308]/15 border border-[#EAB308]/45 text-[#EAB308] inline-flex items-center justify-center shrink-0">
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </span>
                Watch Demo
              </button>
            </div>

            <p className="mt-6 text-xs text-[var(--text-secondary)] tabular-nums">
              Nigeria Primary (NGN ₦ · 2026 NTA 2025) · UK · CA · CN · US · Export to .xlsx, .csv, .pdf &amp; .png
            </p>
          </div>
        </div>
        <div ref={heroSentinelRef} className="h-px w-full" aria-hidden="true" />
      </section>

      {/* Mission & Vision Split Section */}
      <section id="mission-vision" className="max-w-7xl mx-auto px-6 py-12 w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] border-t-2 border-t-[#EAB308] rounded-xl p-8">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-9 h-9 rounded-lg bg-[var(--bg-panel-subtle)] text-[#EAB308] flex items-center justify-center">
                <Compass className="w-4 h-4" />
              </span>
              <p className="eyebrow-label">Our Mission</p>
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] mb-3">
              Make financial and tax analysis fast, transparent, and accessible.
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              We strip away brittle spreadsheets and opaque tax estimators so individuals, freelancers, and MSMEs can see exact taxable bases, deductions, and net cash flow in seconds—across every currency they earn in.
            </p>
          </article>

          <article className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] border-t-2 border-t-[#EAB308] rounded-xl p-8">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-9 h-9 rounded-lg bg-[var(--bg-panel-subtle)] text-[#EAB308] flex items-center justify-center">
                <Eye className="w-4 h-4" />
              </span>
              <p className="eyebrow-label">Our Vision</p>
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--text-primary)] mb-3">
              Empower smarter everyday financial decisions worldwide.
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              A calm, global workspace where every operator has trustworthy numbers, versioned compliance schedules, and disciplined AI guidance—ready to plan ahead instead of scrambling at year-end.
            </p>
          </article>
        </div>
      </section>

      {/* Code-Split Interactive Tax Analysis Spreadsheet Module */}
      <section id="tax-analysis" className="max-w-7xl mx-auto px-6 pb-14 w-full scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="eyebrow-label mb-2">Live Tax Analysis</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Excel-style precision, right in your browser.
            </h2>
          </div>
          <p className="text-sm text-[var(--text-secondary)] max-w-md">
            Starts on Nigeria&rsquo;s 2026 rules by default—switch between NG, UK, CA, CN, and US, adjust reliefs, and export live formulas to `.xlsx` or `.csv`.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-80 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
              Loading Tax Analysis Grid...
            </div>
          }
        >
          <LazyTaxAnalysisSheet initialCountry={initialCountry} />
        </Suspense>
      </section>

      {/* Below-the-fold Lazy Media Bento Strip */}
      <section className="max-w-7xl mx-auto px-6 pb-14 w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden flex flex-col">
            <img
              src={BENTO_WORKSPACE_WEBP}
              alt="Clean organized financial workspace desk"
              loading="lazy"
              width={1000}
              height={750}
              referrerPolicy="no-referrer"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 flex-1 bg-[var(--bg-periwinkle)]/35 dark:bg-[var(--bg-panel)]">
              <p className="eyebrow-label mb-1.5 text-[#1D35D8] dark:text-[#60A5FA]">Multi-Currency Workspace</p>
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)] mb-2">
                Connected Income &amp; Expense Ledgers
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Keep accounting categories cleanly separated from tax deductibility, filter entries instantly, and export formatted PDF or PNG reports.
              </p>
            </div>
          </div>

          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden flex flex-col">
            <img
              src={BENTO_TAX_WEBP}
              alt="Neatly arranged financial archive folders on desk"
              loading="lazy"
              width={1000}
              height={750}
              referrerPolicy="no-referrer"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 flex-1 bg-[var(--bg-lavender)]/45 dark:bg-[var(--bg-panel)]">
              <p className="eyebrow-label mb-1.5 text-[#7C3AED] dark:text-[#A78BFA]">Nigeria Primary · 8 Jurisdictions</p>
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)] mb-2">
                Versioned Rules &amp; Compliance Calendar
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Anchored on Nigeria (NGN ₦ · NTA 2025) with guided estimates across UK, Canada, China, US, Germany, Kenya, and South Africa.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="border-t border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] py-14">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className="eyebrow-label mb-2">Pricing Plans</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Start with 60 free trial points.
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-2.5 leading-relaxed">
              Active subscriptions unlock full access to all platform features during the billing period.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLAN_ORDER.map((cadence) => {
              const plan = PLAN_PRICING[cadence];
              const featured = cadence === 'yearly';
              return (
                <div
                  key={cadence}
                  className={`rounded-xl p-6 flex flex-col justify-between border ${
                    featured
                      ? 'bg-[var(--bg-panel-subtle)] border-[#EAB308]'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">{plan.label}</h3>
                      {plan.savingsTag && (
                        <span className="text-xs font-semibold text-[#10B981]">{plan.savingsTag}</span>
                      )}
                    </div>
                    <p className="font-display text-3xl font-bold tabular-nums text-[var(--text-primary)] mb-2">
                      ${plan.priceUsd}{' '}
                      <span className="text-xs font-normal text-[var(--text-secondary)]">USD {plan.periodLabel}</span>
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-5">
                      {plan.description}
                    </p>
                    <ul className="space-y-2 text-xs text-[var(--text-secondary)] mb-6">
                      {[
                        'Full multi-currency ledger',
                        'Tax Analysis Excel (.xlsx) & CSV export',
                        'Guided AI assistant drawer',
                      ].map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPlan(cadence)}
                    className={`w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                      featured
                        ? 'bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A]'
                        : 'bg-[var(--bg-panel)] hover:border-[var(--accent-cobalt)] border border-[var(--border-hairline)] text-[var(--text-primary)]'
                    }`}
                  >
                    Choose {plan.label}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[var(--bg-canvas)] py-9 mt-auto">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row justify-between gap-6 pb-6 border-b border-[var(--border-hairline)]">
            <div className="max-w-sm">
              <BrandMark />
              <p className="text-xs text-[var(--text-secondary)] mt-2.5 leading-relaxed">
                International financial intelligence and tax organization for individuals, freelancers, founders, and MSMEs.
              </p>
            </div>
            <div className="flex flex-wrap gap-8 text-xs text-[var(--text-secondary)]">
              <div className="space-y-2">
                <p className="font-semibold text-[var(--text-primary)]">Navigation</p>
                <a href="#home" className="block hover:text-[var(--text-primary)]">Home</a>
                <a href="#tax-analysis" className="block hover:text-[var(--text-primary)]">Tax Analysis</a>
                <a href="#mission-vision" className="block hover:text-[var(--text-primary)]">Mission &amp; Vision</a>
                <button type="button" onClick={() => setDemoOpen(true)} className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] cursor-pointer">
                  <PlayCircle className="w-3.5 h-3.5 text-[#EAB308]" />
                  Demo Walkthrough
                </button>
                <button type="button" onClick={onOpenHelp} className="block hover:text-[var(--text-primary)] cursor-pointer">
                  Help &amp; Guides
                </button>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-[var(--text-primary)]">Account &amp; Legal</p>
                <button type="button" onClick={onOpenLogin} className="block hover:text-[var(--text-primary)] cursor-pointer">
                  Member Log In
                </button>
                <button type="button" onClick={() => setLegalModal('privacy')} className="block hover:text-[var(--text-primary)] cursor-pointer">
                  Privacy Notice
                </button>
                <button type="button" onClick={() => setLegalModal('terms')} className="block hover:text-[var(--text-primary)] cursor-pointer">
                  Terms of Service
                </button>
              </div>
            </div>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
            <p className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
              Tax outputs are illustrative estimates only unless verified by a qualified professional.
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <p>© {new Date().getFullYear()} Noryva. All rights reserved.</p>
              <button
                type="button"
                onClick={onOpenAdminLogin}
                title="Admin Portal Sign-In"
                aria-label="Open Admin Portal"
                className="w-8 h-8 rounded-full inline-flex items-center justify-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#0F172A] hover:bg-[#EAB308] hover:border-[#EAB308] dark:hover:text-[#0F172A] transition-colors cursor-pointer shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Back to Top Button (appears after scrolling past hero fold) */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="fixed bottom-6 left-6 z-40 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-cobalt)] transition-colors cursor-pointer"
        >
          <ArrowUp className="w-3.5 h-3.5" />
          Top
        </button>
      )}

      {/* Hovering Signal Gold AI Assistant Icon (lazy-loads chat drawer on click) */}
      <FloatingAiFab onOpenLogin={onOpenLogin} onOpenHelp={onOpenHelp} />

      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                {legalModal === 'privacy' ? 'Privacy Notice' : 'Terms of Service'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
              {legalModal === 'privacy' ? (
                <p>
                  Noryva isolates every authenticated account&apos;s financial ledger, tax assessments, and credit balance in Supabase PostgreSQL protected by Row Level Security (RLS). AI assistant questions are processed statelessly using only the summary context shown in the drawer.
                </p>
              ) : (
                <p>
                  Noryva delivers financial intelligence tools and illustrative tax estimates across supported jurisdictions. It is not an official government filing portal or legal tax advice.
                </p>
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#EAB308] text-[#0F172A] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Interactive Demo Walkthrough Video Modal */}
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
