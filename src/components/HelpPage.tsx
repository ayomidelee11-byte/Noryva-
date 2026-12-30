import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  FileSpreadsheet,
  MessageSquareText,
  Search,
  SunMoon,
  UserCheck,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';

interface HelpPageProps {
  onBackHome: () => void;
  onOpenLogin: () => void;
}

const QUICK_START_GUIDES = [
  {
    icon: UserCheck,
    step: '01',
    title: 'Setting up your account',
    summary:
      'Open /login to sign up with email or Google, select your primary tax jurisdiction and reporting currency, and receive 3 free tries (60 points, 20 points per completed tax calculation).',
    keywords: 'account login signup google email profile currency free tries trial points setup',
  },
  {
    icon: FileSpreadsheet,
    step: '02',
    title: 'Reading & exporting the Tax Analysis sheet',
    summary:
      'Click any Income, Deduction, or Tax Rate % cell inside the Tax Analysis Grid to recalculate Taxable Amount, Tax Payable, and Net Balance live. Click Export .xlsx or Export .csv to download your workbook.',
    keywords: 'tax analysis spreadsheet excel xlsx csv export formula sort columns deduction',
  },
  {
    icon: MessageSquareText,
    step: '03',
    title: 'Using the AI Assistant',
    summary:
      'Select the floating Signal Gold assistant icon in the bottom-right corner to open the drawer. Inside the workspace, answers cite your recorded totals and active rule version without inventing tax rates.',
    keywords: 'ai assistant chat floating button fab drawer guidance guardrail',
  },
  {
    icon: SunMoon,
    step: '04',
    title: 'Switching Light & Dark themes',
    summary:
      'Use the Sun/Moon toggle in the top navigation bar to switch between Alabaster Light and Obsidian Slate Dark. Your choice is saved in localStorage and applied before page paint.',
    keywords: 'theme dark light mode toggle sun moon appearance colors',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Are Noryva tax figures official government filings?',
    a: 'No. Every calculation and exported PDF/Excel sheet is an illustrative estimate based on simplified rule metadata. Always verify final obligations with your national tax authority or a licensed professional.',
  },
  {
    q: 'How do the 3 free tries work?',
    a: 'Every new account begins with 3 free tries (60 points total, tracked on the server so refreshing or switching devices does not reset them). One completed tax calculation uses 1 try (20 points). Viewing pages, saving records, and failed calculations never use points. When 1 try remains you will see a warning. After all 3 tries are used, you can still log in and view your saved records, and choosing a plan unlocks new calculations, AI questions, and exports.',
  },
  {
    q: 'How are User Login and Admin Login separated?',
    a: 'Customer and member accounts sign in at /login using Supabase Authentication. Authorized personnel use the isolated /admin/login console verified server-side against an environment passcode with rate limiting and separate session tokens.',
  },
  {
    q: 'Can I switch currencies without losing accuracy?',
    a: 'Yes. Select USD, EUR, GBP, NGN, CAD, KES, ZAR, or AUD inside the Tax Analysis Grid or workspace overview. Figures use locale-aware ISO formatting with tabular numerals so columns never shift.',
  },
  {
    q: 'Why does the AI drawer load only when clicked?',
    a: 'To keep initial page loads fast and responsive, the AI Assistant drawer and the Tax Analysis spreadsheet module are code-split and loaded lazily when needed.',
  },
];

export function HelpPage({ onBackHome, onOpenLogin }: HelpPageProps) {
  const [query, setQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const q = query.trim().toLowerCase();

  const filteredGuides = useMemo(() => {
    if (!q) return QUICK_START_GUIDES;
    return QUICK_START_GUIDES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.keywords.toLowerCase().includes(q)
    );
  }, [q]);

  const filteredFaqs = useMemo(() => {
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    );
  }, [q]);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-header)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={onBackHome} className="cursor-pointer">
              <BrandMark />
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Home</span>
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-3.5 sm:px-4 py-2 text-sm font-semibold rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log In
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 w-full min-w-0 flex-1 space-y-12 sm:space-y-14">
        {/* Search Hero */}
        <section className="max-w-2xl">
          <p className="eyebrow-label mb-3">Help &amp; Onboarding</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] mb-4">
            Get the most out of Noryva.
          </h1>
          <p className="text-base text-[var(--text-secondary)] mb-6">
            Step-by-step guides for account setup, live tax spreadsheet analysis, exports, and theme preferences.
          </p>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides or questions (e.g. xlsx, dark mode, trial)..."
              className="w-full h-12 pl-11 pr-4 text-sm bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
            />
          </div>
        </section>

        {/* Quick-Start Cards */}
        <section>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-6">
            Quick-Start Walkthrough
          </h2>
          {filteredGuides.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-6">
              No quick-start guides match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredGuides.map((guide) => {
                const Icon = guide.icon;
                return (
                  <article
                    key={guide.step}
                    className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] border-t-2 border-t-[#EAB308] rounded-xl p-6"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 rounded-lg bg-[var(--bg-panel-subtle)] text-[#EAB308] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                        Step {guide.step}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[var(--text-primary)] mb-2">
                      {guide.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {guide.summary}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Interactive FAQ Accordion */}
        <section className="max-w-3xl">
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)] mb-6">
            Frequently Asked Questions
          </h2>
          {filteredFaqs.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-4">
              No FAQ entries match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl divide-y divide-[var(--border-hairline)]">
              {filteredFaqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left font-display text-sm sm:text-base font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]/50 transition-colors cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--text-secondary)] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#EAB308]' : ''
                        }`}
                      />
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
          )}
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
          <span>Noryva Help Centre · All tax outputs are illustrative estimates only.</span>
          <button
            type="button"
            onClick={onBackHome}
            className="hover:text-[var(--text-primary)] cursor-pointer"
          >
            Return to Homepage
          </button>
        </div>
      </footer>
    </div>
  );
}
export default HelpPage;
