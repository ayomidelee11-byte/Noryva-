import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  Pause,
  Play,
  Receipt,
  TrendingUp,
  Volume2,
} from 'lucide-react';

type ShowcaseTab = 'dashboard' | 'calculator' | 'export';

const TABS: Array<{ id: ShowcaseTab; label: string; start: number; end: number }> = [
  { id: 'dashboard', label: 'Dashboard', start: 0, end: 0.4 },
  { id: 'calculator', label: 'Tax Calculator', start: 0.4, end: 0.74 },
  { id: 'export', label: 'Export Files', start: 0.74, end: 1 },
];

const CYCLE_DURATION_MS = 18000;

interface ProductShowcaseFrameProps {
  onOpenFullTour?: () => void;
}

function clamp(v: number, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function formatNgn(val: number) {
  return `₦${Math.round(val).toLocaleString('en-NG')}`;
}

export function ProductShowcaseFrame({ onOpenFullTour }: ProductShowcaseFrameProps) {
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const lastRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    if (mq.matches) setPaused(true);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (paused) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = now - lastRef.current;
      lastRef.current = now;
      setProgress((prev) => (prev + dt / CYCLE_DURATION_MS) % 1);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [paused]);

  const activeTab: ShowcaseTab =
    progress < 0.4 ? 'dashboard' : progress < 0.74 ? 'calculator' : 'export';

  const jumpToTab = (tab: ShowcaseTab) => {
    const found = TABS.find((t) => t.id === tab);
    if (found) setProgress(found.start + 0.01);
  };

  const tabMeta = TABS.find((t) => t.id === activeTab)!;
  const localP = clamp((progress - tabMeta.start) / (tabMeta.end - tabMeta.start));

  const cursor = (() => {
    if (activeTab === 'dashboard') {
      if (localP < 0.45) return { x: 14, y: 34, click: localP > 0.3 };
      return { x: 64, y: 40, click: false };
    }
    if (activeTab === 'calculator') {
      if (localP < 0.32) return { x: 26, y: 18, click: localP > 0.22 };
      if (localP < 0.66) return { x: 74, y: 54, click: localP > 0.56 };
      return { x: 82, y: 18, click: localP > 0.86 };
    }
    if (localP < 0.42) return { x: 34, y: 36, click: localP > 0.28 };
    if (localP < 0.74) return { x: 68, y: 36, click: localP > 0.62 };
    return { x: 52, y: 74, click: false };
  })();

  return (
    <div className="relative w-full max-w-full min-w-0 pt-2 pb-2 lg:px-5">
      {/* Floating Example Cards — Desktop Orbital Layout */}
      <div className="hidden lg:block pointer-events-none select-none z-20">
        {/* Income Floating Card */}
        <div className="noryva-float absolute -left-4 top-10 z-20 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-hover)] px-3.5 py-2.5 min-w-[144px]">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Income</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
              Example
            </span>
          </div>
          <p className="font-display text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
            ₦12,400,000
          </p>
        </div>

        {/* Expenses Floating Card */}
        <div className="noryva-float-delayed absolute -right-3 top-6 z-20 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-hover)] px-3.5 py-2.5 min-w-[148px]">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Expenses</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
              Example
            </span>
          </div>
          <p className="font-display text-sm font-extrabold tabular-nums text-[var(--accent-danger)]">
            ₦3,820,000
          </p>
        </div>

        {/* Estimated Tax Floating Card */}
        <div className="noryva-float absolute -right-2 bottom-16 z-20 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-hover)] px-3.5 py-2.5 min-w-[156px]">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Estimated tax</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
              Example
            </span>
          </div>
          <p className="font-display text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
            ₦1,687,200
          </p>
        </div>
      </div>

      {/* Sleek Laptop-Style Bezel */}
      <div className="relative z-10 w-full min-w-0">
        {/* Laptop Screen Lid */}
        <div className="rounded-t-[24px] rounded-b-[10px] bg-[#111418] p-2 sm:p-2.5 shadow-[0_24px_56px_-22px_rgba(17,20,24,0.34)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]">
          {/* Camera Notch Dot */}
          <div className="flex items-center justify-center pb-1.5" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
          </div>

          {/* Inner Screen Surface */}
          <div className="rounded-[14px] bg-[var(--bg-panel)] overflow-hidden border border-white/10">
            {/* Compact Top Bar */}
            <div className="h-9 px-3.5 bg-[var(--bg-panel-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
              </div>

              <div className="hidden sm:flex items-center gap-1 text-[11px] text-[var(--text-secondary)] truncate">
                <span>noryvawebsite.vercel.app</span>
                <span aria-hidden="true">/</span>
                <span className="text-[var(--text-primary)] font-semibold">
                  {activeTab === 'calculator' ? 'tax-calculator' : activeTab === 'dashboard' ? 'workspace' : 'exports'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Play preview' : 'Pause preview'}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel)] transition-colors cursor-pointer shrink-0"
              >
                {paused ? <Play className="w-3.5 h-3.5 fill-current ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Viewport Stage */}
            <div
              className="relative aspect-[16/10] w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden select-none cursor-pointer"
              onClick={() => setPaused((p) => !p)}
            >
              {activeTab === 'dashboard' && <ShowcaseDashboard localP={localP} year={currentYear} />}
              {activeTab === 'calculator' && <ShowcaseCalculator localP={localP} year={currentYear} />}
              {activeTab === 'export' && <ShowcaseExport localP={localP} year={currentYear} />}

              {!reducedMotion && (
                <div
                  className="pointer-events-none absolute z-20 -translate-x-1 -translate-y-1"
                  style={{
                    left: `${cursor.x}%`,
                    top: `${cursor.y}%`,
                    transition: 'left 780ms cubic-bezier(0.22, 1, 0.36, 1), top 780ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {cursor.click && (
                    <span className="absolute -left-2.5 -top-2.5 w-6 h-6 rounded-full bg-[#CCFF33]/50 animate-ping" />
                  )}
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
                    <path
                      d="M5 3L19 12L12.5 13.5L9.5 20L5 3Z"
                      fill="#111418"
                      stroke="#FFFFFF"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              )}

              {/* Loop Progress Bar */}
              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--border-hairline)]">
                <div
                  className="h-full bg-[#111418] dark:bg-[#CCFF33]"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>

            {/* Chapter Tab Strip */}
            <div className="px-3 py-2 bg-[var(--bg-panel)] border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 min-w-0 max-w-full" role="tablist" aria-label="Preview chapters">
                {TABS.map((t) => {
                  const active = t.id === activeTab;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => jumpToTab(t.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#CCFF33] text-[#111418]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {onOpenFullTour && (
                <button
                  type="button"
                  onClick={onOpenFullTour}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Full tour
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Laptop Base Deck */}
        <div className="mx-auto w-[104%] -ml-[2%] h-3 rounded-b-xl bg-gradient-to-b from-[#2A2F38] to-[#111418] shadow-[0_12px_28px_-14px_rgba(17,20,24,0.4)] relative" aria-hidden="true">
          <div className="mx-auto w-20 h-1.5 rounded-b-md bg-white/15" />
        </div>
      </div>

      {/* Compact Example Cards Row on Mobile / Tablet */}
      <div className="grid grid-cols-3 gap-2 mt-4 lg:hidden">
        {[
          { label: 'Income', value: '₦12.4M', danger: false },
          { label: 'Expenses', value: '₦3.82M', danger: true },
          { label: 'Est. tax', value: '₦1.69M', danger: false },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft)] px-2.5 py-2 text-center min-w-0"
          >
            <p className="text-[10px] font-semibold text-[var(--text-secondary)] truncate">
              {card.label}
            </p>
            <p
              className={`font-display text-xs font-extrabold tabular-nums mt-0.5 truncate ${
                card.danger ? 'text-[var(--accent-danger)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {card.value}
            </p>
            <span className="inline-block mt-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
              Example
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 1: Dashboard Overview (Matches New Light / Midnight Lime Style)      */
/* -------------------------------------------------------------------------- */
function ShowcaseDashboard({ localP, year }: { localP: number; year: number }) {
  const fill = clamp((localP + 0.25) / 0.5);
  const bars = [42, 56, 48, 70, 62, 86, 78, 94];

  return (
    <div className="w-full h-full flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Rounded Sidebar */}
      <div className="w-[24%] bg-[var(--bg-panel)] border-r border-[var(--border-hairline)] p-2.5 sm:p-3 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center gap-1.5 mb-3.5 px-1">
            <span className="w-5 h-5 rounded-md bg-[#CCFF33] text-[#111418] font-display font-extrabold text-[10px] flex items-center justify-center shrink-0">
              N
            </span>
            <span className="font-display text-xs font-extrabold truncate">Noryva</span>
          </div>
          <div className="space-y-1 text-[10px]">
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-[#CCFF33] text-[#111418] font-bold">
              <LayoutDashboard className="w-3 h-3 shrink-0" />
              <span className="truncate">Overview</span>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full text-[var(--text-secondary)]">
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span className="truncate">Income</span>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full text-[var(--text-secondary)]">
              <Receipt className="w-3 h-3 shrink-0" />
              <span className="truncate">Expenses</span>
            </div>
          </div>
        </div>
        <div className="text-[9px] text-[var(--text-secondary)] border-t border-[var(--border-hairline)] pt-2 truncate px-1">
          Example · {year}
        </div>
      </div>

      {/* Main Preview */}
      <div className="flex-1 p-3 sm:p-4 flex flex-col gap-2.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-xs sm:text-sm font-extrabold truncate">Workspace Overview</p>
          <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-secondary)] shrink-0">
            Example
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Income', value: formatNgn(12400000 * fill), cls: 'text-[var(--text-primary)]' },
            { label: 'Expenses', value: formatNgn(3820000 * fill), cls: 'text-[var(--accent-danger)]' },
            { label: 'Est. tax', value: formatNgn(1687200 * fill), cls: 'text-[var(--text-primary)]' },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2">
              <p className="text-[9px] text-[var(--text-secondary)]">{k.label}</p>
              <p className={`font-display text-[10px] sm:text-xs font-extrabold tabular-nums mt-0.5 truncate ${k.cls}`}>
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* Mini Bar Chart */}
        <div className="flex-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 sm:p-3 flex flex-col">
          <div className="flex items-center justify-between mb-1.5 text-[10px]">
            <span className="font-bold">Cash Flow</span>
            <span className="text-[var(--text-secondary)] tabular-nums">{year}</span>
          </div>
          <div className="flex-1 flex items-end gap-1.5 pt-1">
            {bars.map((h, i) => (
              <div key={i} className="flex-1 h-full flex items-end">
                <div
                  className={`w-full rounded-t-md transition-all duration-300 ${
                    i === bars.length - 1 ? 'bg-[#CCFF33]' : 'bg-[#111418]/80 dark:bg-white/25'
                  }`}
                  style={{ height: `${Math.max(14, Math.round(h * fill))}%` }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 2: Tax Calculator                                                    */
/* -------------------------------------------------------------------------- */
function ShowcaseCalculator({ localP, year }: { localP: number; year: number }) {
  const showUk = localP >= 0.72;
  const displayYear = localP >= 0.45 && localP < 0.72 ? year + 1 : year;
  const rentRelief = localP >= 0.34 ? 500000 : 250000;
  const pension = 960000;
  const gross = 12000000;
  const taxNg = rentRelief === 500000 ? 1687200 : 1749700;

  return (
    <div className="w-full h-full p-2.5 sm:p-4 bg-[var(--bg-panel)] text-[var(--text-primary)] flex flex-col gap-2 sm:gap-2.5 overflow-hidden">
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 pb-2 border-b border-[var(--border-hairline)] min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="font-display text-xs sm:text-sm font-extrabold truncate">Tax Analysis</span>
          <span className="hidden sm:inline text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] tabular-nums shrink-0">
            Example · {displayYear}
          </span>
        </div>

        <div className="flex items-center gap-0.5 bg-[var(--bg-panel-subtle)] p-0.5 rounded-full shrink-0">
          {(['NG', 'UK', 'CA', 'US'] as const).map((code) => {
            const active = showUk ? code === 'UK' : code === 'NG';
            return (
              <span
                key={code}
                className={`px-2 py-0.5 text-[10px] font-bold rounded-full transition-colors ${
                  active ? 'bg-[#CCFF33] text-[#111418]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {code}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex-1 border border-[var(--border-hairline)] rounded-2xl overflow-hidden flex flex-col text-[11px]">
        <div className="grid grid-cols-12 bg-[var(--bg-panel-subtle)] border-b border-[var(--border-hairline)] px-3 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)]">
          <div className="col-span-6">Item</div>
          <div className="col-span-3">Type</div>
          <div className="col-span-3 text-right">Amount</div>
        </div>
        <div className="divide-y divide-[var(--border-hairline)] flex-1">
          <div className="grid grid-cols-12 px-3 py-2 items-center">
            <span className="col-span-6 font-medium truncate">Annual Income</span>
            <span className="col-span-3 text-[10px] text-[var(--text-secondary)]">Gross</span>
            <span className="col-span-3 text-right tabular-nums font-semibold">
              {showUk ? '£62,000' : formatNgn(gross)}
            </span>
          </div>
          <div className="grid grid-cols-12 px-3 py-2 items-center">
            <span className="col-span-6 font-medium truncate">
              {showUk ? 'Personal Allowance' : 'Pension Relief'}
            </span>
            <span className="col-span-3 text-[10px] text-[var(--text-secondary)]">Deductible</span>
            <span className="col-span-3 text-right tabular-nums">
              {showUk ? '−£12,570' : `−${formatNgn(pension)}`}
            </span>
          </div>
          <div
            className={`grid grid-cols-12 px-3 py-2 items-center transition-colors ${
              !showUk && localP >= 0.3 && localP < 0.65 ? 'bg-[#CCFF33]/25' : ''
            }`}
          >
            <span className="col-span-6 font-medium truncate">
              {showUk ? 'Pension Relief' : 'Rent Relief (20% cap)'}
            </span>
            <span className="col-span-3 text-[10px] text-[var(--text-secondary)]">Editable</span>
            <span className="col-span-3 text-right tabular-nums font-semibold">
              {showUk ? '−£4,000' : `−${formatNgn(rentRelief)}`}
            </span>
          </div>
          <div className="grid grid-cols-12 px-3 py-2 items-center bg-[var(--bg-panel-subtle)] font-bold">
            <span className="col-span-6 truncate">Estimated Tax</span>
            <span className="col-span-3 text-[10px] font-medium text-[var(--text-secondary)] tabular-nums">
              {showUk ? '20.0% eff.' : `${((taxNg / gross) * 100).toFixed(1)}% eff.`}
            </span>
            <span className="col-span-3 text-right tabular-nums text-[var(--accent-danger)]">
              {showUk ? '£12,420' : formatNgn(taxNg)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] px-1">
        <span className="text-[var(--text-secondary)] tabular-nums">
          {showUk ? `United Kingdom · GBP · ${displayYear}` : `Nigeria · NGN · ${displayYear}`}
        </span>
        <span className="font-extrabold tabular-nums">
          Take-Home: {showUk ? '£49,580' : formatNgn(gross - taxNg)}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 3: Export Files                                                      */
/* -------------------------------------------------------------------------- */
function ShowcaseExport({ localP, year }: { localP: number; year: number }) {
  const activeFmt = localP < 0.35 ? 'xlsx' : localP < 0.62 ? 'csv' : localP < 0.82 ? 'pdf' : 'png';
  const cards = [
    { id: 'xlsx', label: 'Excel (.xlsx)', icon: FileSpreadsheet, note: 'Live formulas' },
    { id: 'csv', label: 'CSV Ledger', icon: Download, note: 'Spreadsheet rows' },
    { id: 'pdf', label: 'PDF Report', icon: FileText, note: 'Clean summary' },
    { id: 'png', label: 'PNG Image', icon: ImageIcon, note: 'Quick share' },
  ];

  return (
    <div className="w-full h-full p-3.5 sm:p-5 bg-[var(--bg-panel)] text-[var(--text-primary)] flex flex-col justify-between gap-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-display text-xs sm:text-sm font-extrabold">Export Your Reports</p>
          <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
            Example
          </span>
        </div>
        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
          Tagged automatically with country, currency, and tax year.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3.5">
          {cards.map((c) => {
            const Icon = c.icon;
            const active = c.id === activeFmt;
            return (
              <div
                key={c.id}
                className={`rounded-2xl p-3 transition-all duration-300 border ${
                  active
                    ? 'bg-[#CCFF33] text-[#111418] border-transparent shadow-sm'
                    : 'bg-[var(--bg-panel-subtle)] border-[var(--border-hairline)] text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 mb-2" />
                <p className="text-[11px] font-bold truncate">{c.label}</p>
                <p className={`text-[9px] mt-0.5 ${active ? 'text-[#111418]/75' : 'text-[var(--text-secondary)]'}`}>
                  {c.note}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-5 h-5 rounded-full bg-[#CCFF33] text-[#111418] flex items-center justify-center shrink-0">
            <Check className="w-3 h-3" />
          </span>
          <span className="font-semibold truncate tabular-nums">
            noryva-tax-NG-{year}.{activeFmt}
          </span>
        </div>
        <span className="text-[10px] font-semibold text-[var(--text-secondary)] shrink-0">Downloaded</span>
      </div>
    </div>
  );
}
export default ProductShowcaseFrame;
