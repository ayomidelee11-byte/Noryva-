import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckSquare,
  RotateCcw,
  Square,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';

interface ResourcesPageProps {
  onBackHome: () => void;
  onOpenLogin: () => void;
  onOpenFeedback: () => void;
}

const CHECKLIST_STORAGE_KEY = 'noryva-resources-checklist-v1';

export const DRAFT_TAX_CHECKLIST = [
  {
    id: 'gather-income',
    title: 'Gather every source of income for the tax year',
    detail: 'Include salary slips, client invoices, freelance payments, and foreign-currency receipts.',
  },
  {
    id: 'log-expenses',
    title: 'Record business and work-related expenses',
    detail: 'Keep dates, amounts, vendor names, and receipt notes so nothing is missed later.',
  },
  {
    id: 'tag-deductibility',
    title: 'Separate deductible vs. personal spending',
    detail: 'In Noryva, mark each expense as Potentially Deductible, Non-deductible, or Unreviewed.',
  },
  {
    id: 'check-currency',
    title: 'Confirm your country and reporting currency',
    detail: 'Make sure foreign-currency entries match your tax year and review reference exchange rates.',
  },
  {
    id: 'review-flags',
    title: 'Clear entries marked "Needs Review"',
    detail: 'Resolve missing notes or uncertain categories before exporting your summary report.',
  },
  {
    id: 'export-snapshot',
    title: 'Save a tax estimate snapshot and export your ledger',
    detail: 'Download CSV, PDF, or Excel summaries to review with a licensed tax professional before filing.',
  },
];

export const DRAFT_BEGINNER_GUIDES = [
  {
    id: 'income-vs-deductible',
    tag: 'Guide 01 · Draft',
    title: 'Income vs. deductible expenses: the simple difference',
    summary:
      'Tax is usually estimated on your taxable income—not every naira or dollar that enters your account.',
    points: [
      'Gross income is the total money you earned from salaries, retainers, sales, or side work before expenses.',
      'Deductible expenses are eligible costs tied to earning that income (such as qualifying work tools, software, or statutory reliefs like pension contributions in Nigeria).',
      'Personal spending is separate from business costs. When unsure, mark an item "Unreviewed" in Noryva and check with a qualified advisor.',
    ],
  },
  {
    id: 'brackets-effective-rate',
    tag: 'Guide 02 · Draft',
    title: 'Understanding tax brackets and effective tax rate',
    summary:
      'Moving into a higher tax bracket does not mean your entire income is taxed at that top percentage.',
    points: [
      'Progressive tax systems tax each slice (band) of your income at its own rate, starting with any zero-rate or tax-free allowance.',
      'Your effective tax rate is simply your total estimated tax divided by your total income—usually lower than your top bracket rate.',
      'Noryva breaks down each band in the Tax Centre so you can see how your estimate adds up.',
    ],
  },
  {
    id: 'preparing-records',
    tag: 'Guide 03 · Draft',
    title: 'How to organize records across multiple currencies',
    summary:
      'If you earn in USD, GBP, or EUR while reporting in NGN (or vice versa), consistent tracking saves hours.',
    points: [
      'Log each payment in the original currency and date it was received.',
      'Use Noryva’s reporting currency switcher to view converted totals side by side.',
      'Reference conversion rates inside Noryva are for planning estimates; verify official filing rates with your tax authority or accountant.',
    ],
  },
  {
    id: 'when-to-consult-advisor',
    tag: 'Guide 04 · Draft',
    title: 'When to speak with a licensed tax professional',
    summary:
      'Noryva helps you stay organized and estimate obligations—it never replaces professional advice or official filing portals.',
    points: [
      'Always verify figures if you have multiple countries of tax residency, registered companies, capital gains, or complex reliefs.',
      'Export your Noryva CSV, PDF, or Excel summary before meeting your accountant so they can review structured numbers quickly.',
      'Check official updates from your local authority (such as Nigeria Revenue Service / State IRS, GRA, HMRC, IRS, or CRA).',
    ],
  },
];

export function ResourcesPage({ onBackHome, onOpenLogin, onOpenFeedback }: ResourcesPageProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) setChecked(JSON.parse(saved) as Record<string, boolean>);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleItem = (id: string) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setChecked({});
    try {
      window.localStorage.removeItem(CHECKLIST_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const doneCount = DRAFT_TAX_CHECKLIST.filter((item) => checked[item.id]).length;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-header)] backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button type="button" onClick={onBackHome} className="cursor-pointer shrink-0">
            <BrandMark />
          </button>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Home</span>
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-4 py-2 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 cursor-pointer"
            >
              Log In
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {/* Draft Review Banner */}
        <div className="rounded-3xl bg-[#CCFF33] text-[#111418] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm font-semibold leading-relaxed">
              Draft for review — this Resources page is not linked publicly in the main navigation yet. Review the checklist and guides below and let us know any edits before publishing.
            </p>
          </div>
        </div>

        {/* Hero */}
        <section className="max-w-2xl">
          <p className="eyebrow-label mb-2">Resources (Draft)</p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Tax checklist &amp; beginner guides
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-2 leading-relaxed">
            Plain-language guides to help you keep clean records and understand how Noryva estimates work. Estimates only — not professional tax advice.
          </p>
        </section>

        {/* Interactive Tax Checklist */}
        <section id="checklist" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] flex items-center justify-center">
                <CheckSquare className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                  Tax preparation checklist
                </h2>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {doneCount} of {DRAFT_TAX_CHECKLIST.length} completed (saved in your browser)
                </p>
              </div>
            </div>
            {doneCount > 0 && (
              <button
                type="button"
                onClick={resetChecklist}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>

          <div className="noryva-card divide-y divide-[var(--border-hairline)] overflow-hidden">
            {DRAFT_TAX_CHECKLIST.map((item) => {
              const isDone = Boolean(checked[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="w-full text-left p-5 flex items-start gap-3.5 hover:bg-[var(--bg-panel-subtle)]/60 transition-colors cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0">
                    {isDone ? (
                      <CheckSquare className="w-5 h-5 text-[#111418] dark:text-[#CCFF33]" />
                    ) : (
                      <Square className="w-5 h-5 text-[var(--text-secondary)]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold ${
                        isDone ? 'line-through text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Beginner Tax Guides */}
        <section id="guides" className="space-y-5">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                Beginner tax guides
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Short, practical notes written specifically for Noryva users.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {DRAFT_BEGINNER_GUIDES.map((guide) => (
              <article key={guide.id} className="noryva-card noryva-card-lift p-6 space-y-3">
                <span className="inline-block px-3 py-1 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] text-[11px] font-bold">
                  {guide.tag}
                </span>
                <h3 className="font-display text-lg font-extrabold text-[var(--text-primary)] leading-snug">
                  {guide.title}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {guide.summary}
                </p>
                <ul className="space-y-2 pt-2 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
                  {guide.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-6 mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <span>Estimates only — not professional tax or legal advice.</span>
          <button
            type="button"
            onClick={onOpenFeedback}
            className="font-semibold text-[var(--text-primary)] hover:underline cursor-pointer"
          >
            Send feedback on these drafts
          </button>
        </div>
      </footer>
    </div>
  );
}

export default ResourcesPage;
