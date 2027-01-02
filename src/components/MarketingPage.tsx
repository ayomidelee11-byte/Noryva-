import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Calculator,
  Check,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  Lock,
  Mail,
  Menu,
  MessageSquareText,
  Minus,
  Play,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { FloatingAiFab } from '@/src/components/FloatingAiFab';
import { FadeUpOnScroll } from '@/src/components/motion/MotionPrimitives';
import { DashboardSnapshotSection } from '@/src/components/DashboardSnapshotSection';
import { PLAN_PRICING, type PlanCadence } from '@/src/types';
import { COMPARISON_ROWS, PLAN_CARD_META, PLAN_ORDER } from '@/src/lib/planLimits';
import { TAX_PROFILES, type CalculatorCountryCode } from '@/src/lib/taxProfiles';
import { CountryFlag } from '@/src/components/CountryFlag';
import { ProductShowcaseFrame } from '@/src/components/demo/ProductShowcaseFrame';

const LazyDemoWalkthroughModal = lazy(() => import('@/src/components/demo/DemoWalkthroughModal'));

interface MarketingPageProps {
  isAuthenticated: boolean;
  initialCountry?: CalculatorCountryCode | null;
  scrollToTax?: boolean;
  onOpenLogin: () => void;
  onOpenHelp: () => void;
  onOpenWorkspace: () => void;
  onOpenAdminLogin: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
  onOpenFeedback: () => void;
  onSelectPlan: (cadence: PlanCadence) => void;
}

const HOW_IT_WORKS = [
  {
    icon: Wallet,
    title: '01. Track money',
    text: 'Log income and expenses in your local currency or any major currency.',
  },
  {
    icon: Calculator,
    title: '02. Estimate tax',
    text: 'Pick your country and tax year to apply the matching rule set—switch globally anytime.',
  },
  {
    icon: Download,
    title: '03. Export reports',
    text: 'Download clean Excel, CSV, PDF, or PNG files in one click.',
  },
];

const WHY_CHOOSE_CARDS = [
  {
    icon: Eye,
    title: 'Clarity',
    text: 'See your income, expenses, and estimated tax side by side in your preferred reporting currency.',
  },
  {
    icon: Sparkles,
    title: 'Simplicity',
    text: 'Log records quickly, filter by category or status, and review your numbers without clutter.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Reports',
    text: 'Export CSV, PDF, Excel, or PNG summaries tagged with your country, currency, and tax year.',
  },
  {
    icon: Lock,
    title: 'Privacy',
    text: 'Your records live under isolated Supabase Row Level Security. We never ask for bank passwords.',
  },
];

const LANDING_FAQ = [
  {
    q: 'Are Noryva tax figures official government filings?',
    a: 'No. Every calculation and exported PDF/Excel sheet is an illustrative estimate based on simplified rule metadata. Always verify final obligations with your national tax authority or a licensed professional.',
  },
  {
    q: 'How do the 3 free tries work?',
    a: 'Every new account begins with 3 free tries (60 points total, tracked on the server so refreshing or switching devices does not reset them). One completed tax calculation uses 1 try (20 points). Viewing pages, saving records, and failed calculations never use points.',
  },
  {
    q: 'Do paid plans renew automatically?',
    a: 'No. Plans are paid via Paystack and do not auto-renew—when a plan ends, paid features lock again until you choose another term. We offer a full refund within 7 days of a first purchase on request by email.',
  },
  {
    q: 'Can I switch currencies and countries?',
    a: 'Yes. Choose your country and currency during setup or in Settings anytime. Supported currencies include AUD, CAD, CNY, EUR, GBP, GHS, KES, NGN, USD, and ZAR. Each country only uses its own tax rules, and unsupported modules show "Coming soon".',
  },
  {
    q: 'How do I delete my account or contact support?',
    a: 'You can remove individual income, expense, and calendar records inside your workspace anytime. For full account deletion or questions, email ayomidelee11@gmail.com.',
  },
];

type SectionId = 'home' | 'tax-analysis' | 'pricing';

export function MarketingPage({
  isAuthenticated,
  initialCountry = null,
  scrollToTax = false,
  onOpenLogin,
  onOpenHelp,
  onOpenWorkspace,
  onOpenAdminLogin,
  onOpenPrivacy,
  onOpenTerms,
  onOpenFeedback,
  onSelectPlan,
}: MarketingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>(scrollToTax ? 'tax-analysis' : 'home');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedCalcCountry, setSelectedCalcCountry] = useState<CalculatorCountryCode | null>(initialCountry);

  useEffect(() => {
    setSelectedCalcCountry(initialCountry);
  }, [initialCountry]);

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
    `px-3.5 py-1.5 rounded-full text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
      active
        ? 'bg-[#CCFF33] text-[#111418]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]'
    }`;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Floating Rounded Navbar with Theme Switch */}
      <div className="sticky top-0 z-40 w-full px-3 sm:px-6 pt-3 pointer-events-none">
        <header className="pointer-events-auto max-w-6xl mx-auto rounded-full bg-[var(--bg-header)] backdrop-blur-md border border-[var(--border-hairline)] shadow-[var(--shadow-soft)] overflow-hidden">
          <div className="px-4 sm:px-5 h-15 flex items-center justify-between gap-3">
            <a href="#home" className="shrink-0 whitespace-nowrap">
              <BrandMark />
            </a>

            <nav className="hidden md:flex items-center gap-1.5" aria-label="Primary navigation">
              <a href="#tax-analysis" className={navLinkClass(activeSection === 'tax-analysis')}>
                Calculator
              </a>
              <a href="#pricing" className={navLinkClass(activeSection === 'pricing')}>
                Pricing
              </a>
              <button
                type="button"
                onClick={onOpenHelp}
                className="px-3.5 py-1.5 rounded-full text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Help
              </button>
            </nav>

            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                title="Watch quick demo"
                aria-label="Watch quick demo"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer shrink-0"
              >
                <PlayCircle className="w-4 h-4" />
              </button>
              <ThemeToggle />
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onOpenLogin}
                className="px-5 py-2 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isAuthenticated ? 'Workspace' : 'Log In'}
              </button>
            </div>

            <div className="md:hidden flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                aria-label="Watch quick demo"
                className="w-9 h-9 rounded-full inline-flex items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] cursor-pointer"
              >
                <PlayCircle className="w-4 h-4" />
              </button>
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation"
                className="w-9 h-9 inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          <div aria-hidden="true" className="h-[2px] w-full bg-transparent overflow-hidden">
            <div
              ref={progressBarRef}
              className="h-full w-full bg-[#111418] dark:bg-[#CCFF33] origin-left will-change-transform"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="pointer-events-auto md:hidden mt-2 max-w-6xl mx-auto rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] shadow-[var(--shadow-hover)] px-5 py-4 space-y-1.5">
            <a href="#tax-analysis" onClick={() => setMobileMenuOpen(false)} className="block py-2 px-3 rounded-full text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]">
              Calculator
            </a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="block py-2 px-3 rounded-full text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]">
              Pricing
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setDemoOpen(true);
              }}
              className="flex items-center gap-2 w-full text-left py-2 px-3 rounded-full text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              Watch Demo
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenHelp();
              }}
              className="block w-full text-left py-2 px-3 rounded-full text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
            >
              Help
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                if (isAuthenticated) onOpenWorkspace();
                else onOpenLogin();
              }}
              className="w-full mt-2 py-2.5 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] cursor-pointer"
            >
              {isAuthenticated ? 'Open Workspace' : 'Log In'}
            </button>
          </div>
        )}
      </div>

      {/* Band 1: Hero with Faint Grid Background & Laptop Dashboard Preview */}
      <section
        id="home"
        className="relative w-full max-w-full overflow-x-clip hero-grid-bg"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--bg-canvas)] to-transparent"
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-10 items-center">
          <div className="lg:col-span-5 min-w-0">
            <h1
              className="font-display font-extrabold leading-[1.08] tracking-tight text-[var(--text-primary)] mb-5"
              style={{ fontSize: 'clamp(2.2rem, 4.1vw, 3.35rem)', textWrap: 'balance' }}
            >
              Track your money.{' '}
              <span className="gold-phrase inline-block mt-1">Estimate your tax</span>.
            </h1>
            <p className="text-base sm:text-[17px] text-[var(--text-secondary)] leading-relaxed max-w-lg mb-8">
              Simple income tracking, country-specific multi-year tax estimates worldwide, and one-click Excel or PDF exports.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onOpenLogin}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity shadow-[var(--shadow-soft)] cursor-pointer"
              >
                {isAuthenticated ? 'Open Workspace' : 'Start Free Trial'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#tax-analysis"
                className="inline-flex items-center px-6 py-3.5 text-sm font-bold rounded-full bg-[#CCFF33] text-[#111418] dark:bg-[var(--bg-panel)] dark:text-white dark:border dark:border-[var(--border-strong)] hover:opacity-90 transition-opacity"
              >
                Try Calculator
              </a>
              <button
                type="button"
                onClick={() => setDemoOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:opacity-75 transition-opacity cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft)] text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
                  <Play className="w-3 h-3 fill-current ml-0.5" />
                </span>
                Full Tour
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 min-w-0">
            <ProductShowcaseFrame onOpenFullTour={() => setDemoOpen(true)} />
          </div>
        </div>
        <div ref={heroSentinelRef} className="h-px w-full" aria-hidden="true" />
      </section>

      {/* Band 2: Two Large Feature Cards — Income/Expense Tracking & Tax Estimates */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 w-full min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <FadeUpOnScroll>
            <div className="noryva-card noryva-card-lift p-7 sm:p-9 h-full flex flex-col justify-between gap-6">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] flex items-center justify-center mb-5">
                  <Wallet className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[var(--text-primary)] mb-2.5">
                  Income &amp; expense tracking
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Keep every inflow and outflow organized with categories, deductibility tags, review status, and multi-currency conversion in your chosen reporting currency.
                </p>
              </div>

              <div className="rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">Sample ledger preview</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-panel)] text-[var(--text-secondary)] text-[10px]">
                    Example
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm py-1.5 border-b border-[var(--border-hairline)]">
                  <span className="font-semibold text-[var(--text-primary)]">Client Retainer</span>
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">+1,250</span>
                </div>
                <div className="flex items-center justify-between text-sm py-1.5">
                  <span className="font-semibold text-[var(--text-primary)]">Office &amp; Cloud Tools</span>
                  <span className="font-bold tabular-nums text-[var(--accent-danger)]">−185</span>
                </div>
              </div>
            </div>
          </FadeUpOnScroll>

          <FadeUpOnScroll delayMs={80}>
            <div className="noryva-card noryva-card-lift p-7 sm:p-9 h-full flex flex-col justify-between gap-6">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center mb-5">
                  <Calculator className="w-5 h-5" />
                </div>
                <h2 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight text-[var(--text-primary)] mb-2.5">
                  Tax estimates
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Choose your country to review your taxable base, reliefs, effective rate, and saved assessment snapshots using only that country&apos;s tax rules.
                </p>
              </div>

              <div className="rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">Your selected country · Illustrative</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-panel)] text-[var(--text-secondary)] text-[10px]">
                    Example
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl bg-[var(--bg-panel)] p-3 border border-[var(--border-hairline)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Taxable base</p>
                    <p className="font-display text-base font-extrabold tabular-nums mt-0.5">10,540</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-panel)] p-3 border border-[var(--border-hairline)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Estimated tax</p>
                    <p className="font-display text-base font-extrabold tabular-nums text-[var(--accent-danger)] mt-0.5">
                      1,687
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </FadeUpOnScroll>
        </div>

        {/* Four Feature Cards with Icon, One Short Line & Learn More Link */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-8">
          {[
            {
              icon: Wallet,
              title: 'Income & expenses',
              line: 'Track multi-currency inflows and costs with categories and deductibility tags.',
              action: () => (isAuthenticated ? onOpenWorkspace() : onOpenLogin()),
              href: isAuthenticated ? '/workspace' : '/login',
            },
            {
              icon: Calculator,
              title: 'Tax calculator',
              line: 'Select your country to generate estimates using only its matching tax rules.',
              action: () => {
                const el = document.getElementById('tax-analysis');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              },
              href: '#tax-analysis',
            },
            {
              icon: FileSpreadsheet,
              title: 'Reports',
              line: 'Export CSV, PDF, Excel, or PNG summaries tagged with tax year and currency.',
              action: () => (isAuthenticated ? onOpenWorkspace() : onOpenLogin()),
              href: isAuthenticated ? '/workspace' : '/login',
            },
            {
              icon: MessageSquareText,
              title: 'AI assistant',
              line: 'Ask plain-language questions grounded in your saved totals and rule version.',
              action: () => onOpenHelp(),
              href: '/help',
            },
          ].map((card, idx) => {
            const Icon = card.icon;
            return (
              <FadeUpOnScroll key={card.title} delayMs={idx * 55}>
                <div className="noryva-card noryva-card-lift p-6 h-full flex flex-col justify-between gap-4">
                  <div>
                    <span className="w-10 h-10 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center mb-4">
                      <Icon className="w-4 h-4" />
                    </span>
                    <h3 className="font-display text-base font-extrabold text-[var(--text-primary)] mb-1.5">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {card.line}
                    </p>
                  </div>
                  <a
                    href={card.href}
                    onClick={(e) => {
                      e.preventDefault();
                      card.action();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] hover:underline underline-offset-4 w-fit"
                  >
                    Learn more
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </FadeUpOnScroll>
            );
          })}
        </div>
      </section>

      {/* Dashboard Screenshot Preview with Three Short Benefits */}
      <DashboardSnapshotSection />

      {/* Band 3: "Why choose Noryva" — Lime Panel with Phone Preview & 4 Cards */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 w-full min-w-0">
        <FadeUpOnScroll>
          <div className="rounded-[32px] bg-[#CCFF33] text-[#111418] p-6 sm:p-10 lg:p-12 shadow-[var(--shadow-soft)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Phone Preview Column */}
              <div className="lg:col-span-5 flex flex-col items-center lg:items-start">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111418] mb-3 text-center lg:text-left">
                  Why choose Noryva
                </h2>
                <p className="text-sm sm:text-base text-[#111418]/80 mb-7 max-w-sm text-center lg:text-left">
                  Built for clear personal and small-business record keeping without spreadsheets getting out of hand.
                </p>

                {/* Crisp Phone Mockup */}
                <div className="w-full max-w-[260px] rounded-[34px] bg-[#111418] p-2.5 shadow-[0_24px_50px_-18px_rgba(17,20,24,0.45)]">
                  <div className="mx-auto w-20 h-4 rounded-full bg-black mb-2" aria-hidden="true" />
                  <div className="rounded-[24px] bg-[#F6F7F2] text-[#111418] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-extrabold">Noryva</span>
                      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#5B616E]">
                        Example
                      </span>
                    </div>
                    <div className="rounded-2xl bg-white p-3 shadow-sm">
                      <p className="text-[10px] text-[#5B616E]">Total Income</p>
                      <p className="font-display text-lg font-extrabold tabular-nums">12,400</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-2xl bg-white p-2.5 shadow-sm">
                        <p className="text-[9px] text-[#5B616E]">Expenses</p>
                        <p className="font-display text-xs font-extrabold tabular-nums text-[#C4211D] mt-0.5">
                          3,820
                        </p>
                      </div>
                      <div className="rounded-2xl bg-white p-2.5 shadow-sm">
                        <p className="text-[9px] text-[#5B616E]">Est. tax</p>
                        <p className="font-display text-xs font-extrabold tabular-nums mt-0.5">
                          1,690
                        </p>
                      </div>
                    </div>
                    <div className="rounded-full bg-[#111418] text-white text-[10px] font-bold py-2 text-center">
                      Open Tax Centre
                    </div>
                  </div>
                </div>
              </div>

              {/* Four Feature Cards: Clarity, Simplicity, Reports, Privacy */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {WHY_CHOOSE_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="rounded-3xl bg-white text-[#111418] p-6 shadow-[0_10px_28px_-14px_rgba(17,20,24,0.2)] noryva-card-lift"
                    >
                      <div className="w-10 h-10 rounded-2xl bg-[#111418] text-[#CCFF33] flex items-center justify-center mb-4">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-[#111418] mb-1.5">
                        {card.title}
                      </h3>
                      <p className="text-sm text-[#5B616E] leading-relaxed">
                        {card.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </FadeUpOnScroll>
      </section>

      {/* Band 4: How It Works (3 Steps — Keeps Existing Copy & Titles) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 w-full min-w-0">
        <div className="mb-7 max-w-xl">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
            How it works
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-1.5">
            Three straightforward steps from logging records to downloading clean summaries.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {HOW_IT_WORKS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <FadeUpOnScroll key={item.title} delayMs={idx * 70}>
                <div className="noryva-card noryva-card-lift p-6 sm:p-7 h-full flex flex-col gap-4">
                  <span className="w-11 h-11 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)] mb-1.5">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.text}
                    </p>
                  </div>
                </div>
              </FadeUpOnScroll>
            );
          })}
        </div>
      </section>

      {/* Band 5: Tax Calculator — requires country selection first, sign-up for 3 free tries */}
      <section id="tax-analysis" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 w-full min-w-0 scroll-mt-24">
        <div className="mb-6">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Multi-jurisdiction tax calculator
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-1.5">
            Select your country first. Sign up to run 3 free tries (60 points, 20 points per completed calculation). No free try is used until a calculation succeeds.
          </p>
          <p className="text-xs font-semibold text-[var(--text-secondary)] mt-2">
            Estimates only: Tax results are illustrative guides, not professional tax or legal advice.
          </p>
        </div>

        <div className="noryva-card relative w-full max-w-full min-w-0 overflow-hidden p-6 sm:p-8 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Step 1 · Select your country
              </p>
              {selectedCalcCountry && (
                <button
                  type="button"
                  onClick={() => setSelectedCalcCountry(null)}
                  className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {TAX_PROFILES.map((tp) => {
                const active = selectedCalcCountry === tp.code;
                return (
                  <button
                    key={tp.code}
                    type="button"
                    onClick={() => setSelectedCalcCountry(tp.code)}
                    aria-pressed={active}
                    className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#CCFF33] text-[#111418] border-[#CCFF33]'
                        : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:opacity-90'
                    }`}
                  >
                    <CountryFlag code={tp.code} className="w-6 h-4 rounded-[2px] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate">{tp.countryName}</p>
                      <p className={`text-[11px] truncate ${active ? 'text-[#111418]/75' : 'text-[var(--text-secondary)]'}`}>
                        {tp.currency} ({tp.symbol}) · {tp.taxYear}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {(() => {
            const chosen = selectedCalcCountry
              ? TAX_PROFILES.find((p) => p.code === selectedCalcCountry) || null
              : null;

            if (!chosen) {
              return (
                <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/60 p-6 text-center space-y-2">
                  <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                    Select your country to preview its tax schedule
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto">
                    We never preselect a country or mix tax rules. Pick a country above to see its currency, tax authority, and calculation options. No free try is used here.
                  </p>
                </div>
              );
            }

            if (isAuthenticated) {
              return (
                <div className="rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-xl">
                    <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                      {chosen.countryName} ({chosen.currency}) selected
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      Rule reference: {chosen.actTitle} ({chosen.authorityName}). Open your workspace Tax Centre to calculate estimates using your account&apos;s free tries or active plan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenWorkspace}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                  >
                    Open Tax Centre
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            }

            return (
              <div className="rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-xl">
                  <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                    {chosen.countryName} ({chosen.currency}) — Ready to calculate
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    Uses only {chosen.countryName} rules ({chosen.actTitle} · {chosen.authorityName}). Create a free account to get 3 free tries (60 points, 20 points per completed calculation).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                >
                  Sign up for 3 free tries
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })()}
        </div>
      </section>

      {/* Band 6: Pricing Section (Exact Existing Plans, Prices, Limits & Buttons) */}
      <section id="pricing" className="bg-[var(--bg-surface-secondary)] py-14 sm:py-18 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 min-w-0">
          <div className="mb-9 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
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
                  className={`relative rounded-3xl p-6 flex flex-col justify-between noryva-card-lift shadow-[var(--shadow-soft)] border ${
                    featured
                      ? 'bg-[#111418] text-white border-transparent dark:bg-[#18213F] dark:border-white/20'
                      : 'bg-[var(--bg-panel)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 min-h-[24px] mb-2">
                      <h3 className={`font-display text-sm font-extrabold uppercase tracking-wide ${featured ? 'text-white' : 'text-[var(--text-primary)]'}`}>
                        {plan.label}
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        {plan.savingsTag && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#CCFF33] text-[#111418]">
                            {plan.savingsTag}
                          </span>
                        )}
                      </div>
                    </div>

                    {meta.badge && (
                      <div className="mb-2.5">
                        <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#CCFF33] text-[#111418]">
                          {meta.badge}
                        </span>
                      </div>
                    )}

                    <p className={`font-display text-3xl font-extrabold tabular-nums mb-5 ${featured ? 'text-white' : 'text-[var(--text-primary)]'}`}>
                      ${plan.priceUsd}{' '}
                      <span className={`text-xs font-medium ${featured ? 'text-[#AEB6D0]' : 'text-[var(--text-secondary)]'}`}>
                        / {plan.periodLabel.replace('per ', '')}
                      </span>
                    </p>

                    <ul className={`space-y-2.5 mb-7 border-t pt-4 ${featured ? 'border-white/15' : 'border-[var(--border-hairline)]'}`}>
                      {meta.features.map((item) => (
                        <li
                          key={item.text}
                          className="flex items-start gap-2.5 text-xs leading-snug"
                        >
                          {item.comingSoon ? (
                            <Clock
                              aria-hidden="true"
                              className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${featured ? 'text-[#AEB6D0]' : 'text-[var(--text-secondary)]'}`}
                            />
                          ) : (
                            <span className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${featured ? 'bg-[#CCFF33] text-[#111418]' : 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'}`}>
                              <Check aria-hidden="true" className="w-2.5 h-2.5" />
                            </span>
                          )}
                          <span
                            className={
                              item.comingSoon
                                ? featured
                                  ? 'text-[#AEB6D0]'
                                  : 'text-[var(--text-secondary)]'
                                : featured
                                  ? 'text-white'
                                  : 'text-[var(--text-primary)]'
                            }
                          >
                            {item.text}
                            {item.comingSoon && (
                              <span className={`ml-1.5 text-[11px] italic ${featured ? 'text-[#AEB6D0]' : 'text-[var(--text-secondary)]'}`}>
                                Coming soon
                              </span>
                            )}
                            {item.note && (
                              <span className={`block text-[11px] italic mt-0.5 ${featured ? 'text-[#AEB6D0]' : 'text-[var(--text-secondary)]'}`}>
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
                    className={`w-full py-3 px-4 text-xs font-bold rounded-full transition-opacity hover:opacity-90 cursor-pointer ${
                      featured
                        ? 'bg-[#CCFF33] text-[#111418]'
                        : 'bg-[#111418] text-white dark:bg-white dark:text-[#111418]'
                    }`}
                  >
                    {meta.ctaLabel}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Plan Comparison Table */}
          <div className="mt-12">
            <div className="mb-4">
              <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
                Compare plans
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                All features listed on each plan are live today. Limits are enforced on the server.
              </p>
            </div>

            <div className="noryva-card w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[680px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]">
                    <th className="py-4 px-5 text-xs font-bold text-[var(--text-primary)] w-[36%]">
                      Feature
                    </th>
                    {PLAN_ORDER.map((cadence) => {
                      const plan = PLAN_PRICING[cadence];
                      const isYearly = cadence === 'yearly';
                      return (
                        <th
                          key={cadence}
                          className={`py-4 px-3 text-center text-xs font-bold ${
                            isYearly ? 'bg-[#CCFF33]/25 text-[#111418] dark:text-white' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="font-display font-extrabold">{plan.label}</div>
                          <div className={`text-[11px] font-medium tabular-nums mt-0.5 ${isYearly ? 'text-[#111418]/75 dark:text-[#AEB6D0]' : 'text-[var(--text-secondary)]'}`}>
                            ${plan.priceUsd} {plan.periodLabel}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-xs">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature} className="hover:bg-[var(--bg-panel-subtle)]/55 transition-colors">
                      <td className="py-3.5 px-5 text-[var(--text-primary)] font-semibold">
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
                            className={`py-3.5 px-3 text-center tabular-nums ${
                              isYearly ? 'bg-[#CCFF33]/10' : ''
                            }`}
                          >
                            {val === true ? (
                              <span className="w-5 h-5 rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] inline-flex items-center justify-center mx-auto">
                                <Check aria-label="Included" className="w-3 h-3" />
                              </span>
                            ) : val === false ? (
                              <Minus
                                aria-label="Not included"
                                className="w-4 h-4 text-[var(--text-secondary)]/45 mx-auto"
                              />
                            ) : (
                              <span
                                className={
                                  val === 'Coming soon'
                                    ? 'text-[11px] italic text-[var(--text-secondary)]'
                                    : 'text-[var(--text-primary)] font-semibold'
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

      {/* Band 7: FAQ Accordion */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-18 w-full min-w-0">
        <div className="mb-7 text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Frequently asked questions
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-1.5">
            Straight answers about estimates, your 3 free tries, billing, and privacy.
          </p>
        </div>

        <FadeUpOnScroll>
          <div className="noryva-card divide-y divide-[var(--border-hairline)] overflow-hidden">
            {LANDING_FAQ.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left font-display text-sm sm:text-base font-bold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]/60 transition-colors cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform duration-200 ${
                        isOpen
                          ? 'bg-[#CCFF33] text-[#111418] rotate-180'
                          : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </FadeUpOnScroll>
      </section>

      {/* Band 8: Large Footer with Contact Us, Privacy/Terms Links, Huge NORYVA Wordmark & Soft Lime Glow */}
      <footer className="relative mt-auto overflow-hidden bg-[var(--bg-panel)] border-t border-[var(--border-hairline)] pt-14 pb-8">
        <div aria-hidden="true" className="footer-lime-glow pointer-events-none absolute inset-0" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-12 border-b border-[var(--border-hairline)]">
            <div className="md:col-span-5 space-y-3">
              <BrandMark />
              <p className="text-sm text-[var(--text-secondary)] max-w-sm leading-relaxed">
                Track your money, organize multi-currency records, and generate illustrative tax estimates in one calm workspace.
              </p>
            </div>

            <div className="md:col-span-4 space-y-3">
              <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">
                Contact us
              </h3>
              <a
                href="mailto:ayomidelee11@gmail.com"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)] hover:underline underline-offset-4 break-all"
              >
                <span className="w-8 h-8 rounded-full bg-[#CCFF33] text-[#111418] inline-flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </span>
                ayomidelee11@gmail.com
              </a>
              <p className="text-xs text-[var(--text-secondary)]">
                Owned and operated by Michael Omotayo, Lagos, Nigeria.
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">
                Links
              </h3>
              <div className="flex flex-col items-start gap-2 text-sm text-[var(--text-secondary)]">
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
                  className="hover:text-[var(--text-primary)] font-semibold"
                >
                  Privacy
                </a>
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenTerms();
                  }}
                  className="hover:text-[var(--text-primary)] font-semibold"
                >
                  Terms
                </a>
                <a
                  href="/feedback"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenFeedback();
                  }}
                  className="hover:text-[var(--text-primary)] font-semibold"
                >
                  Feedback
                </a>
              </div>
            </div>
          </div>

          <div className="pt-8 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
            <p>© {new Date().getFullYear()} Noryva. All tax results are illustrative estimates, not professional tax advice.</p>
            <button
              type="button"
              onClick={onOpenAdminLogin}
              title="Admin Portal Sign-In"
              aria-label="Open Admin Portal"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[#111418] hover:bg-[#CCFF33] hover:border-transparent transition-colors cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
            </button>
          </div>

          {/* Large NORYVA Wordmark */}
          <div className="pt-2 select-none overflow-hidden" aria-hidden="true">
            <p
              className="font-display font-extrabold tracking-[0.04em] leading-[0.85] text-center text-[var(--text-primary)] opacity-[0.09] dark:opacity-[0.16]"
              style={{ fontSize: 'clamp(3.8rem, 15vw, 11.5rem)' }}
            >
              NORYVA
            </p>
          </div>
        </div>
      </footer>

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="fixed bottom-6 left-4 sm:left-6 z-40 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft)] text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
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
