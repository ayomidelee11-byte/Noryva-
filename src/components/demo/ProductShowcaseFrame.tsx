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

type ShowcaseTab = 'calculator' | 'dashboard' | 'export';

const TABS: Array<{ id: ShowcaseTab; label: string; start: number; end: number }> = [
  { id: 'calculator', label: 'Tax Calculator', start: 0, end: 0.38 },
  { id: 'dashboard', label: 'Dashboard', start: 0.38, end: 0.72 },
  { id: 'export', label: 'Export Files', start: 0.72, end: 1 },
];

const CYCLE_DURATION_MS = 18000; // Smooth continuous 18s silent loop (like a clean .webm product loop)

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
  const [progress, setProgress] = useState(0); // 0..1 loop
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
    progress < 0.38 ? 'calculator' : progress < 0.72 ? 'dashboard' : 'export';

  const jumpToTab = (tab: ShowcaseTab) => {
    const found = TABS.find((t) => t.id === tab);
    if (found) setProgress(found.start + 0.01);
  };

  // Normalized progress inside active tab (0..1)
  const tabMeta = TABS.find((t) => t.id === activeTab)!;
  const localP = clamp((progress - tabMeta.start) / (tabMeta.end - tabMeta.start));

  // Cursor keyframes per tab
  const cursor = (() => {
    if (activeTab === 'calculator') {
      if (localP < 0.32) return { x: 26, y: 18, click: localP > 0.22 };
      if (localP < 0.66) return { x: 74, y: 54, click: localP > 0.56 };
      return { x: 82, y: 18, click: localP > 0.86 };
    }
    if (activeTab === 'dashboard') {
      if (localP < 0.45) return { x: 14, y: 34, click: localP > 0.3 };
      return { x: 64, y: 40, click: false };
    }
    if (localP < 0.42) return { x: 34, y: 36, click: localP > 0.28 };
    if (localP < 0.74) return { x: 68, y: 36, click: localP > 0.62 };
    return { x: 52, y: 74, click: false };
  })();

  return (
    <div className="w-full max-w-full min-w-0">
      {/* Clean Light Supabase-Style Browser / App Frame */}
      <div className="rounded-2xl bg-white dark:bg-[#141A22] border border-[#E2E8F0] dark:border-[#242D3A] shadow-[0_18px_50px_-24px_rgba(15,23,42,0.18)] overflow-hidden">
        {/* Minimal Window Top Bar */}
        <div className="h-10 px-4 bg-[#F8FAFC] dark:bg-[#10161E] border-b border-[#E2E8F0] dark:border-[#242D3A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
          </div>

          <div className="hidden sm:flex items-center gap-1 text-[11px] text-[#64748B] truncate">
            <span>noryva.app</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#0F172A] dark:text-[#F1F5F9] font-medium">
              {activeTab === 'calculator' ? 'tax-calculator' : activeTab === 'dashboard' ? 'workspace' : 'exports'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Play preview' : 'Pause preview'}
            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white hover:bg-[#E2E8F0]/60 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            {paused ? <Play className="w-3.5 h-3.5 fill-current ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Viewport Stage (aspect-video on mobile, compact fixed min-height on desktop) */}
        <div
          className="relative aspect-[16/10] w-full bg-white text-[#0F172A] overflow-hidden select-none cursor-pointer"
          onClick={() => setPaused((p) => !p)}
        >
          {activeTab === 'calculator' && <ShowcaseCalculator localP={localP} year={currentYear} />}
          {activeTab === 'dashboard' && <ShowcaseDashboard localP={localP} year={currentYear} />}
          {activeTab === 'export' && <ShowcaseExport localP={localP} year={currentYear} />}

          {/* Smooth Floating Cursor (hidden for reduced motion) */}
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
                <span className="absolute -left-2.5 -top-2.5 w-6 h-6 rounded-full border-2 border-[#EAB308] bg-[#EAB308]/20 animate-ping" />
              )}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
                <path
                  d="M5 3L19 12L12.5 13.5L9.5 20L5 3Z"
                  fill="#0F172A"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}

          {/* Hairline Loop Progress Bar */}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E2E8F0]">
            <div
              className="h-full bg-[#EAB308]"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>

        {/* Clean Chapter Tab Strip (Supabase-style minimal bottom bar) */}
        <div className="px-3 py-2.5 bg-[#F8FAFC] dark:bg-[#10161E] border-t border-[#E2E8F0] dark:border-[#242D3A] flex flex-wrap items-center justify-between gap-2">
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
                  className={`px-2 sm:px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1A222D] text-[#0F172A] dark:text-white border border-[#E2E8F0] dark:border-[#2D3748] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A] dark:hover:text-white border border-transparent'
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#CA8A04] dark:hover:text-[#EAB308] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#EAB308]" />
              Full tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 1: Tax Calculator                                                    */
/* -------------------------------------------------------------------------- */
function ShowcaseCalculator({ localP, year }: { localP: number; year: number }) {
  const showUk = localP >= 0.72;
  const displayYear = localP >= 0.45 && localP < 0.72 ? year + 1 : year;
  const rentRelief = localP >= 0.34 ? 500000 : 250000;
  const pension = 960000;
  const gross = 12000000;
  const taxNg = rentRelief === 500000 ? 1687200 : 1749700;

  return (
    <div className="w-full h-full p-2.5 sm:p-5 bg-white flex flex-col gap-2 sm:gap-3 overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 pb-2 border-b border-[#E2E8F0] min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="font-display text-xs sm:text-sm font-bold text-[#0F172A] truncate">
            Tax Analysis
          </span>
          <span className="hidden xs:inline text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] tabular-nums shrink-0">
            {displayYear}
          </span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 bg-[#F8FAFC] border border-[#E2E8F0] p-0.5 rounded-lg shrink-0">
          {(['NG', 'UK', 'CA', 'US'] as const).map((code) => {
            const active = showUk ? code === 'UK' : code === 'NG';
            return (
              <span
                key={code}
                className={`px-1.5 sm:px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors ${
                  active
                    ? code === 'NG'
                      ? 'bg-[#EAB308]/20 text-[#0F172A] border border-[#EAB308]'
                      : 'bg-[#2563EB] text-white'
                    : 'text-[#64748B]'
                }`}
              >
                {code}
              </span>
            );
          })}
        </div>
      </div>

      {/* Spreadsheet Grid */}
      <div className="flex-1 border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col text-[11px]">
        <div className="grid grid-cols-12 bg-[#F8FAFC] border-b border-[#E2E8F0] px-3 py-1.5 text-[10px] font-semibold text-[#64748B]">
          <div className="col-span-6">Item</div>
          <div className="col-span-3">Type</div>
          <div className="col-span-3 text-right">Amount</div>
        </div>
        <div className="divide-y divide-[#F1F5F9] flex-1">
          <div className="grid grid-cols-12 px-3 py-2.5 items-center">
            <span className="col-span-6 font-medium text-[#0F172A] truncate">Annual Income</span>
            <span className="col-span-3 text-[10px] text-[#64748B]">Gross</span>
            <span className="col-span-3 text-right tabular-nums font-medium">
              {showUk ? '£62,000' : formatNgn(gross)}
            </span>
          </div>
          <div className="grid grid-cols-12 px-3 py-2.5 items-center">
            <span className="col-span-6 font-medium text-[#0F172A] truncate">
              {showUk ? 'Personal Allowance' : 'Pension Relief'}
            </span>
            <span className="col-span-3 text-[10px] text-[#10B981]">Deductible</span>
            <span className="col-span-3 text-right tabular-nums text-[#10B981]">
              {showUk ? '−£12,570' : `−${formatNgn(pension)}`}
            </span>
          </div>
          <div
            className={`grid grid-cols-12 px-3 py-2.5 items-center transition-colors ${
              !showUk && localP >= 0.3 && localP < 0.65 ? 'bg-[#EAB308]/12' : ''
            }`}
          >
            <span className="col-span-6 font-medium text-[#0F172A] truncate">
              {showUk ? 'Pension Relief' : 'Rent Relief (20% cap)'}
            </span>
            <span className="col-span-3 text-[10px] text-[#10B981]">Editable</span>
            <span className="col-span-3 text-right tabular-nums font-semibold text-[#10B981]">
              {showUk ? '−£4,000' : `−${formatNgn(rentRelief)}`}
            </span>
          </div>
          <div className="grid grid-cols-12 px-3 py-2.5 items-center bg-[#F8FAFC] font-bold">
            <span className="col-span-6 text-[#0F172A] truncate">Estimated Tax</span>
            <span className="col-span-3 text-[10px] font-medium text-[#64748B] tabular-nums">
              {showUk ? '20.0% eff.' : `${((taxNg / gross) * 100).toFixed(1)}% eff.`}
            </span>
            <span className="col-span-3 text-right tabular-nums text-[#D97706]">
              {showUk ? '£12,420' : formatNgn(taxNg)}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Summary Strip */}
      <div className="flex items-center justify-between text-[11px] px-1">
        <span className="text-[#64748B] tabular-nums">
          {showUk ? `United Kingdom · GBP · ${displayYear}` : `Nigeria · NGN · ${displayYear} active`}
        </span>
        <span className="font-bold text-[#0F172A] tabular-nums">
          Take-Home: {showUk ? '£49,580' : formatNgn(gross - taxNg)}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 2: Dashboard Overview                                                */
/* -------------------------------------------------------------------------- */
function ShowcaseDashboard({ localP, year }: { localP: number; year: number }) {
  const fill = clamp((localP + 0.18) / 0.55);
  const bars = [38, 52, 46, 68, 60, 84, 76, 94];

  return (
    <div className="w-full h-full flex bg-white">
      {/* Compact Navy Sidebar */}
      <div className="w-[22%] bg-[#101E32] text-white p-3 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center gap-1.5 mb-4">
            <span className="w-5 h-5 rounded bg-[#EAB308] text-[#0F172A] font-display font-bold text-[10px] flex items-center justify-center">
              N
            </span>
            <span className="font-display text-xs font-bold">Noryva</span>
          </div>
          <div className="space-y-1 text-[10px]">
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#3478F6] text-white font-medium">
              <LayoutDashboard className="w-3 h-3 shrink-0" />
              <span className="truncate">Overview</span>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded text-[#94A8C4]">
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span className="truncate">Income</span>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1.5 rounded text-[#94A8C4]">
              <Receipt className="w-3 h-3 shrink-0" />
              <span className="truncate">Expenses</span>
            </div>
          </div>
        </div>
        <div className="text-[9px] text-[#94A8C4] border-t border-white/10 pt-2 truncate">
          Tax Year · {year}
        </div>
      </div>

      {/* Main White Dashboard */}
      <div className="flex-1 p-4 flex flex-col gap-3 min-w-0">
        <div className="flex items-center justify-between">
          <p className="font-display text-xs sm:text-sm font-bold text-[#0F172A]">Workspace Overview</p>
          <span className="text-[10px] font-semibold text-[#10B981]">NGN (₦)</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Income', value: formatNgn(12400000 * fill), tone: 'text-[#10B981]' },
            { label: 'Expenses', value: formatNgn(3820000 * fill), tone: 'text-[#2563EB]' },
            { label: 'Net Cash', value: formatNgn(8580000 * fill), tone: 'text-[#0F172A]' },
          ].map((k) => (
            <div key={k.label} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <p className="text-[9px] text-[#64748B]">{k.label}</p>
              <p className={`font-display text-[11px] sm:text-xs font-bold tabular-nums mt-0.5 truncate ${k.tone}`}>
                {k.value}
              </p>
            </div>
          ))}
        </div>

        {/* Mini Bar Chart */}
        <div className="flex-1 rounded-xl border border-[#E2E8F0] p-3 flex flex-col">
          <div className="flex items-center justify-between mb-1.5 text-[10px]">
            <span className="font-semibold text-[#0F172A]">Monthly Cash Flow</span>
            <span className="text-[#64748B] tabular-nums">{year}</span>
          </div>
          <div className="flex-1 flex items-end gap-1.5 pt-1">
            {bars.map((h, i) => (
              <div key={i} className="flex-1 h-full flex items-end">
                <div
                  className={`w-full rounded-t transition-all duration-300 ${
                    i === bars.length - 1 ? 'bg-[#EAB308]' : 'bg-[#2563EB]/85'
                  }`}
                  style={{ height: `${Math.max(12, Math.round(h * fill))}%` }}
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
    <div className="w-full h-full p-4 sm:p-5 bg-white flex flex-col justify-between gap-3">
      <div>
        <p className="font-display text-xs sm:text-sm font-bold text-[#0F172A]">
          Export Your Reports
        </p>
        <p className="text-[11px] text-[#64748B] mt-0.5">
          Tagged automatically with country, currency, and tax year.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3.5">
          {cards.map((c) => {
            const Icon = c.icon;
            const active = c.id === activeFmt;
            return (
              <div
                key={c.id}
                className={`rounded-xl border p-3 transition-all duration-300 ${
                  active
                    ? 'border-[#EAB308] bg-[#EAB308]/10 shadow-xs'
                    : 'border-[#E2E8F0] bg-[#F8FAFC]'
                }`}
              >
                <Icon className={`w-4 h-4 mb-2 ${active ? 'text-[#CA8A04]' : 'text-[#64748B]'}`} />
                <p className="text-[11px] font-semibold text-[#0F172A] truncate">{c.label}</p>
                <p className="text-[9px] text-[#64748B] mt-0.5">{c.note}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Confirmation Bar */}
      <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/8 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-5 h-5 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0">
            <Check className="w-3 h-3" />
          </span>
          <span className="font-semibold text-[#0F172A] truncate tabular-nums">
            noryva-tax-NG-{year}.{activeFmt}
          </span>
        </div>
        <span className="text-[10px] font-semibold text-[#10B981] shrink-0">Downloaded</span>
      </div>
    </div>
  );
}
export default ProductShowcaseFrame;
