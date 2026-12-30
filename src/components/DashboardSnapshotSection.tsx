import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Coins,
  Eye,
  Globe2,
  LayoutDashboard,
  Search,
  Sparkles,
  SunMoon,
} from 'lucide-react';
import { FadeUpOnScroll } from '@/src/components/motion/MotionPrimitives';

const BENEFITS = [
  {
    icon: Eye,
    title: 'Cash flow and estimated tax together',
    text: 'Check total income, expenses, and estimated tax side by side with clear trend lines and category totals.',
  },
  {
    icon: CheckCircle2,
    title: 'Review records before you export',
    text: 'Search recent transactions, tag deductibility, and spot unreviewed entries before generating a report.',
  },
  {
    icon: SunMoon,
    title: 'Comfortable in Light or Midnight Lime',
    text: 'Switch themes anytime from the top bar. Your dashboard adapts cleanly across desktop and phone screens.',
  },
];

const SAMPLE_ROWS = [
  { date: '12 Dec', label: 'Design Retainer', category: 'Consulting', amount: '+₦1,250,000', positive: true },
  { date: '10 Dec', label: 'Cloud Hosting', category: 'Software', amount: '−₦145,000', positive: false },
  { date: '08 Dec', label: 'Advisory Invoice', category: 'Services', amount: '+₦850,000', positive: true },
];

export function DashboardSnapshotSection() {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 w-full min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Three Short Benefits */}
        <div className="lg:col-span-4 space-y-6">
          <div>
            <p className="eyebrow-label mb-2">Inside the workspace</p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Built for calm daily clarity
            </h2>
          </div>

          <ul className="space-y-4">
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <li key={benefit.title} className="flex items-start gap-3.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                      {benefit.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed mt-0.5">
                      {benefit.text}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Crisp Real-Component Dashboard Screenshot */}
        <FadeUpOnScroll delayMs={60} className="lg:col-span-8 min-w-0">
          <div className="rounded-[28px] bg-[#111418] p-2 sm:p-3 shadow-[0_28px_60px_-24px_rgba(17,20,24,0.45)]">
            {/* Window Top Bar */}
            <div className="flex items-center justify-between px-3 pb-2.5 text-[10px] text-[#AEB6D0]">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
                <span className="w-2.5 h-2.5 rounded-full bg-white/20" />
              </div>
              <span className="truncate mx-2">noryvawebsite.vercel.app/workspace</span>
              <span className="px-2 py-0.5 rounded-full bg-[#CCFF33] text-[#111418] font-bold shrink-0">
                Example
              </span>
            </div>

            {/* Live-Style Dashboard Canvas */}
            <div className="rounded-[20px] bg-[var(--bg-canvas)] text-[var(--text-primary)] p-3 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden">
              {/* Mini Sidebar */}
              <div className="hidden md:flex md:col-span-3 flex-col justify-between rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-3">
                <div>
                  <div className="flex items-center gap-2 px-1.5 mb-3">
                    <span className="w-6 h-6 rounded-lg bg-[#CCFF33] text-[#111418] font-display font-extrabold text-xs flex items-center justify-center">
                      N
                    </span>
                    <span className="font-display text-sm font-extrabold">Noryva</span>
                  </div>
                  <div className="space-y-1 text-[11px] font-semibold">
                    {[
                      { label: 'Overview', icon: LayoutDashboard, active: true },
                      { label: 'Income', icon: ArrowDownLeft, active: false },
                      { label: 'Expenses', icon: ArrowUpRight, active: false },
                      { label: 'Tax Centre', icon: Globe2, active: false },
                      { label: 'Reports', icon: CalendarClock, active: false },
                    ].map((nav) => {
                      const NavIcon = nav.icon;
                      return (
                        <div
                          key={nav.label}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-full ${
                            nav.active
                              ? 'bg-[#CCFF33] text-[#111418] font-bold'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          <NavIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{nav.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-2">
                  <div className="flex items-center gap-1 text-[9px] font-bold text-[var(--text-primary)]">
                    <Coins className="w-3 h-3 shrink-0" />
                    <span className="truncate">2 of 3 tries left</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--border-hairline)] overflow-hidden">
                    <div className="h-full w-2/3 rounded-full bg-[#111418] dark:bg-[#CCFF33]" />
                  </div>
                </div>
              </div>

              {/* Dashboard Main Area */}
              <div className="md:col-span-9 space-y-3 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-sm sm:text-base font-extrabold leading-tight">
                      Welcome back, Adaobi
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      NGN (₦) · Sample figures labeled Example
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] text-[10px] font-bold">
                    <Sparkles className="w-3 h-3" />
                    + Quick add
                  </span>
                </div>

                {/* KPI Row with Crisp SVG Sparklines */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-2.5 sm:p-3 min-w-0">
                    <p className="text-[9px] sm:text-[10px] text-[var(--text-secondary)] truncate">Total Income</p>
                    <p className="font-display text-xs sm:text-sm font-extrabold tabular-nums mt-0.5 truncate">
                      ₦12.4M
                    </p>
                    <svg viewBox="0 0 80 22" className="w-full h-4 mt-1.5" aria-hidden="true">
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-[#111418] dark:text-[#CCFF33]"
                        points="2,18 16,14 30,15 44,9 58,10 78,4"
                      />
                    </svg>
                  </div>
                  <div className="rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-2.5 sm:p-3 min-w-0">
                    <p className="text-[9px] sm:text-[10px] text-[var(--text-secondary)] truncate">Total Expenses</p>
                    <p className="font-display text-xs sm:text-sm font-extrabold tabular-nums text-[var(--accent-danger)] mt-0.5 truncate">
                      ₦3.82M
                    </p>
                    <svg viewBox="0 0 80 22" className="w-full h-4 mt-1.5" aria-hidden="true">
                      <polyline
                        fill="none"
                        stroke="var(--accent-danger)"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points="2,8 16,12 30,9 44,15 58,12 78,17"
                      />
                    </svg>
                  </div>
                  <div className="rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-2.5 sm:p-3 min-w-0">
                    <p className="text-[9px] sm:text-[10px] text-[var(--text-secondary)] truncate">Est. Tax</p>
                    <p className="font-display text-xs sm:text-sm font-extrabold tabular-nums mt-0.5 truncate">
                      ₦1.69M
                    </p>
                    <svg viewBox="0 0 80 22" className="w-full h-4 mt-1.5" aria-hidden="true">
                      <polyline
                        fill="none"
                        stroke="#5B616E"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points="2,16 16,13 30,12 44,10 58,8 78,6"
                      />
                    </svg>
                  </div>
                </div>

                {/* Cash Flow Chart + Expense Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-8 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[11px] font-bold">Cash Flow</span>
                      <div className="inline-flex items-center gap-1 text-[9px] font-bold">
                        <span className="px-2 py-0.5 rounded-full text-[var(--text-secondary)]">7D</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]">
                          30D
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[var(--text-secondary)]">12M</span>
                      </div>
                    </div>
                    <svg viewBox="0 0 260 72" className="w-full h-18" aria-label="Example cash flow chart">
                      <line x1="0" y1="20" x2="260" y2="20" stroke="var(--border-hairline)" strokeDasharray="3 3" />
                      <line x1="0" y1="44" x2="260" y2="44" stroke="var(--border-hairline)" strokeDasharray="3 3" />
                      <path
                        d="M 4 58 C 40 42, 65 48, 95 34 S 155 40, 190 22 S 230 24, 256 10"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        className="text-[#111418] dark:text-[#CCFF33]"
                      />
                      <path
                        d="M 4 64 C 42 56, 70 58, 100 50 S 155 54, 192 42 S 230 44, 256 36"
                        fill="none"
                        stroke="var(--accent-danger)"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>

                  <div className="sm:col-span-4 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-3 flex flex-col justify-between">
                    <span className="text-[11px] font-bold">Expenses</span>
                    <div className="flex items-center justify-center py-1">
                      <svg viewBox="0 0 64 64" className="w-14 h-14 -rotate-90" aria-hidden="true">
                        <circle cx="32" cy="32" r="22" fill="none" stroke="var(--border-hairline)" strokeWidth="8" />
                        <circle
                          cx="32"
                          cy="32"
                          r="22"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="8"
                          strokeDasharray="68 138"
                          className="text-[#111418] dark:text-[#CCFF33]"
                        />
                        <circle
                          cx="32"
                          cy="32"
                          r="22"
                          fill="none"
                          stroke="var(--accent-danger)"
                          strokeWidth="8"
                          strokeDasharray="36 138"
                          strokeDashoffset="-68"
                        />
                      </svg>
                    </div>
                    <p className="text-[9px] text-center text-[var(--text-secondary)]">
                      Software · Rent · Tools
                    </p>
                  </div>
                </div>

                {/* Searchable Recent Transactions Preview */}
                <div className="rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold">Recent Transactions</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[9px] text-[var(--text-secondary)]">
                      <Search className="w-2.5 h-2.5" />
                      Search
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)] text-[10px]">
                    {SAMPLE_ROWS.map((row) => (
                      <div key={row.label} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[var(--text-secondary)] tabular-nums shrink-0">{row.date}</span>
                          <span className="font-semibold truncate">{row.label}</span>
                          <span className="hidden sm:inline text-[var(--text-secondary)] truncate">{row.category}</span>
                        </div>
                        <span
                          className={`font-bold tabular-nums shrink-0 ${
                            row.positive ? 'text-[var(--text-primary)]' : 'text-[var(--accent-danger)]'
                          }`}
                        >
                          {row.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </FadeUpOnScroll>
      </div>
    </section>
  );
}
