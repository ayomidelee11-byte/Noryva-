import {
  Check,
  Coins,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquareText,
  Receipt,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PLAN_PRICING } from '@/src/types';
import type { DemoChapterId } from '@/src/components/demo/demoChapters';

interface DemoStageProps {
  chapterId: DemoChapterId;
  progress: number; // 0..1 within current chapter
}

function clamp(v: number, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function formatNgn(val: number) {
  return `₦${Math.round(val).toLocaleString('en-NG')}`;
}

export function DemoStageScene({ chapterId, progress }: DemoStageProps) {
  if (chapterId === 'overview') return <OverviewScene progress={progress} />;
  if (chapterId === 'tax') return <TaxScene progress={progress} />;
  if (chapterId === 'exports') return <ExportsScene progress={progress} />;
  if (chapterId === 'subscription') return <SubscriptionScene progress={progress} />;
  if (chapterId === 'assistant') return <AssistantScene progress={progress} />;
  return <RecapScene progress={progress} />;
}

/* -------------------------------------------------------------------------- */
/* 01. Dashboard Overview                                                     */
/* -------------------------------------------------------------------------- */
function OverviewScene({ progress }: { progress: number }) {
  const revRatio = clamp((progress + 0.15) / 0.55);
  const revenue = 12400000 * revRatio;
  const expenses = 3820000 * revRatio;
  const net = revenue - expenses;
  const navActiveIdx = progress < 0.28 ? 0 : progress < 0.58 ? 2 : 0;

  const navItems = [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'Income', icon: TrendingUp },
    { label: 'Expenses', icon: Receipt },
    { label: 'Tax Analysis', icon: FileSpreadsheet },
  ];

  const bars = [42, 56, 48, 72, 64, 88, 79, 95];

  return (
    <div className="w-full h-full bg-[#F7F8FA] text-[#0F172A] flex overflow-hidden font-sans select-none">
      {/* Sidebar Rail */}
      <div className="w-[21%] min-w-[100px] bg-[#101E32] text-white p-3.5 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-5">
            <div className="w-6 h-6 rounded-md bg-[#EAB308] text-[#0F172A] font-display font-bold text-xs flex items-center justify-center">
              N
            </div>
            <span className="font-display text-sm font-bold tracking-tight">Noryva</span>
          </div>
          <div className="space-y-1">
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const isAct = idx === navActiveIdx;
              return (
                <div
                  key={item.label}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-[11px] font-medium transition-colors duration-300 ${
                    isAct ? 'bg-[#3478F6] text-white' : 'text-[#94A8C4]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="rounded-lg bg-[#182B47] border border-white/10 p-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#FCD34D]">
            <Coins className="w-3 h-3" />
            <span>60 Trial Points</span>
          </div>
          <div className="w-full h-1 bg-white/10 rounded-full mt-1.5 overflow-hidden">
            <div className="w-4/5 h-full bg-[#3478F6] rounded-full" />
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 p-4 sm:p-5 flex flex-col gap-3.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-[#64748B] font-semibold">
              Primary Currency · NGN (₦)
            </p>
            <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A]">
              Financial Overview
            </h3>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] text-[#0F172A]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            {new Date().getFullYear()} Tax Year
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Total Income', value: formatNgn(revenue), delta: '+14.2%', color: 'text-[#10B981]', bar: 'bg-[#10B981]' },
            { label: 'Expenses', value: formatNgn(expenses), delta: '-4.8%', color: 'text-[#3478F6]', bar: 'bg-[#3478F6]' },
            { label: 'Net Cash Flow', value: formatNgn(net), delta: '+21.6%', color: 'text-[#EAB308]', bar: 'bg-[#EAB308]' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white border border-[#E2E8F0] rounded-xl p-3 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                <span className="truncate">{kpi.label}</span>
                <span className={`font-semibold tabular-nums ${kpi.color}`}>{kpi.delta}</span>
              </div>
              <p className="font-display text-xs sm:text-sm font-bold tabular-nums text-[#0F172A] mt-1.5 truncate">
                {kpi.value}
              </p>
              <div className="mt-2 h-1 w-full bg-[#E8EDF4] rounded-full overflow-hidden">
                <div className={`h-full ${kpi.bar} rounded-full transition-all duration-300`} style={{ width: `${Math.round(revRatio * 86)}%` }} />
              </div>
            </div>
          ))}
        </div>

        {/* Charts Row */}
        <div className="flex-1 grid grid-cols-5 gap-2.5 min-h-0">
          <div className="col-span-3 bg-white border border-[#E2E8F0] rounded-xl p-3.5 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-[#0F172A]">Monthly Cash Flow</span>
              <span className="text-[10px] text-[#64748B]">Jan – Aug</span>
            </div>
            <div className="flex-1 flex items-end gap-2 pt-2">
              {bars.map((h, i) => (
                <div key={i} className="flex-1 h-full flex items-end">
                  <div
                    className={`w-full rounded-t-md transition-all duration-500 ${
                      i === bars.length - 1 ? 'bg-[#EAB308]' : 'bg-[#2563EB]/85'
                    }`}
                    style={{ height: `${Math.max(12, Math.round(h * clamp((progress + 0.1) * 1.6)))}%` }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="col-span-2 bg-[#101E32] text-white rounded-xl p-3.5 flex flex-col justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#94A8C4]">Allocation</p>
              <p className="text-xs font-semibold mt-0.5">Net Take-Home</p>
            </div>
            <div className="flex items-center justify-center my-1">
              <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
                <circle cx="40" cy="40" r="30" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="9" />
                <circle
                  cx="40"
                  cy="40"
                  r="30"
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="9"
                  strokeDasharray={`${Math.round(135 * revRatio)} 190`}
                />
                <circle
                  cx="40"
                  cy="40"
                  r="30"
                  fill="none"
                  stroke="#EAB308"
                  strokeWidth="9"
                  strokeDasharray={`${Math.round(36 * revRatio)} 190`}
                  strokeDashoffset={`${-Math.round(135 * revRatio)}`}
                />
              </svg>
            </div>
            <p className="text-[10px] text-[#CBD5E1] tabular-nums text-center">
              {Math.round(69 * revRatio)}% Retained · 14.1% Est. Tax
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 02. Multi-Jurisdiction Tax Calculator                                      */
/* -------------------------------------------------------------------------- */
function TaxScene({ progress }: { progress: number }) {
  const showUk = progress >= 0.78;
  const rentRelief = progress >= 0.48 ? 500000 : 300000;
  const pension = progress >= 0.48 ? 960000 : 720000;
  const gross = 12000000;
  const chargeable = gross - pension - rentRelief;
  const estTax = showUk ? 12420 : chargeable === 10540000 ? 1687200 : 1785400;

  const countries = [
    { code: 'NG', label: 'NG · Primary', active: !showUk, primary: true },
    { code: 'UK', label: 'UK', active: showUk, primary: false },
    { code: 'CA', label: 'CA', active: false, primary: false },
    { code: 'CN', label: 'CN', active: false, primary: false },
    { code: 'US', label: 'US', active: false, primary: false },
  ];

  const rows = showUk
    ? [
        { item: 'Gross Annual Income', rule: `HMRC ${new Date().getFullYear()}/${String(new Date().getFullYear() + 1).slice(-2)}`, value: '£62,000' },
        { item: 'Personal Allowance', rule: '0% band', value: '£12,570' },
        { item: 'Pension Contribution', rule: 'Relief', value: '£4,000' },
        { item: 'Estimated Income Tax', rule: '20% / 40% progressive', value: '£12,420', highlight: true },
      ]
    : [
        { item: 'Gross Annual Income', rule: `NTA 2025 · ${new Date().getFullYear()}`, value: formatNgn(gross) },
        { item: 'Pension / NHF / NHIS', rule: 'Statutory Relief', value: formatNgn(pension) },
        { item: 'Rent Relief (20% cap)', rule: 'Max ₦500,000', value: formatNgn(rentRelief) },
        { item: 'Estimated Annual PAYE', rule: '0%–25% progressive', value: formatNgn(estTax), highlight: true },
      ];

  return (
    <div className="w-full h-full bg-[#F7F8FA] text-[#0F172A] p-4 sm:p-5 flex flex-col gap-3 select-none overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
        <div>
          <p className="text-[10px] uppercase tracking-[0.12em] text-[#64748B] font-semibold">
            Excel-Style Tax Analysis Grid
          </p>
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            {showUk ? `United Kingdom (GBP £) · ${new Date().getFullYear()}` : 'Nigeria (NGN ₦) · NTA 2025 Rules'}
          </h3>
        </div>

        <div className="flex items-center gap-1 bg-white border border-[#E2E8F0] p-1 rounded-lg">
          {countries.map((c) => (
            <div
              key={c.code}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors duration-300 ${
                c.active
                  ? c.primary
                    ? 'bg-[#EAB308]/20 text-[#0F172A] border border-[#EAB308]'
                    : 'bg-[#2563EB] text-white'
                  : 'text-[#64748B]'
              }`}
            >
              {c.label}
            </div>
          ))}
        </div>
      </div>

      {/* Spreadsheet Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex-1 flex flex-col">
        <div className="grid grid-cols-12 bg-[#E8EDF4] text-[10px] font-semibold uppercase tracking-wider text-[#64748B] px-3.5 py-2">
          <div className="col-span-5">Line Item</div>
          <div className="col-span-4">Rule Basis</div>
          <div className="col-span-3 text-right">Amount</div>
        </div>
        <div className="divide-y divide-[#E2E8F0] flex-1">
          {rows.map((r) => (
            <div
              key={r.item}
              className={`grid grid-cols-12 items-center px-3.5 py-3 text-xs transition-colors duration-300 ${
                r.highlight ? 'bg-[#EAB308]/10 font-bold' : ''
              }`}
            >
              <div className="col-span-5 font-medium text-[#0F172A] truncate">{r.item}</div>
              <div className="col-span-4 text-[11px] text-[#64748B] truncate">{r.rule}</div>
              <div className={`col-span-3 text-right tabular-nums ${r.highlight ? 'text-[#0F172A]' : 'text-[#334155]'}`}>
                {r.value}
              </div>
            </div>
          ))}
        </div>
        <div className="bg-[#101E32] text-white px-3.5 py-2.5 flex items-center justify-between text-[11px]">
          <span className="text-[#CBD5E1]">
            {showUk ? `Illustrative estimate · UK-HMRC-${new Date().getFullYear()}.1` : `Zero-rate band: ₦0 – ₦800,000 · NG-NTA2025-${new Date().getFullYear()}.1`}
          </span>
          <span className="font-semibold text-[#EAB308] tabular-nums">
            {showUk ? 'Effective: 20.0%' : `Effective: ${((estTax / gross) * 100).toFixed(2)}%`}
          </span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 03. Document Exports                                                       */
/* -------------------------------------------------------------------------- */
function ExportsScene({ progress }: { progress: number }) {
  const activeFmt = progress < 0.34 ? 'xlsx' : progress < 0.56 ? 'csv' : progress < 0.78 ? 'pdf' : 'png';
  const formats = [
    { id: 'xlsx', label: 'Excel (.xlsx)', icon: FileSpreadsheet, note: 'Formulas + tax summary' },
    { id: 'csv', label: 'CSV Ledger', icon: Download, note: 'Accountant-ready rows' },
    { id: 'pdf', label: 'PDF Report', icon: FileText, note: 'Formatted brief' },
    { id: 'png', label: 'PNG Image', icon: ImageIcon, note: 'Snapshot graphic' },
  ];

  return (
    <div className="w-full h-full bg-[#F7F8FA] text-[#0F172A] p-4 sm:p-5 flex flex-col gap-3.5 select-none overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.12em] text-[#64748B] font-semibold">
            Multi-Format Exports
          </p>
          <h3 className="font-display text-base font-bold">Export Tax &amp; Ledger Reports</h3>
        </div>
        <div className="flex items-center gap-1.5">
          {formats.map((f) => {
            const Icon = f.icon;
            const isAct = f.id === activeFmt;
            return (
              <div
                key={f.id}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border transition-all duration-300 ${
                  isAct
                    ? 'bg-[#EAB308] border-[#EAB308] text-[#0F172A] scale-[1.03]'
                    : 'bg-white border-[#E2E8F0] text-[#475569]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="uppercase">{f.id}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Preview Card */}
      <div className="flex-1 bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div>
              <p className="font-display text-sm font-bold text-[#0F172A]">
                Noryva_Tax_Summary_NG_{new Date().getFullYear()}.{activeFmt}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                Jurisdiction: Nigeria (NG) · Currency: NGN (₦) · Tax Year: {new Date().getFullYear()}
              </p>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981]">
              <Check className="w-3.5 h-3.5" />
              Ready
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3.5">
            {formats.map((f) => {
              const Icon = f.icon;
              const isAct = f.id === activeFmt;
              return (
                <div
                  key={f.id}
                  className={`p-3 rounded-lg border transition-colors duration-300 ${
                    isAct ? 'border-[#2563EB] bg-[#2563EB]/5' : 'border-[#E2E8F0] bg-[#F7F8FA]'
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-2 ${isAct ? 'text-[#2563EB]' : 'text-[#64748B]'}`} />
                  <p className="text-[11px] font-semibold text-[#0F172A]">{f.label}</p>
                  <p className="text-[10px] text-[#64748B] mt-0.5">{f.note}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-[#E2E8F0] flex items-center gap-2 text-[10px] text-[#64748B]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span>Automatically includes non-advisory estimate disclaimer and active rule version.</span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 04. Subscription & Trial Wallet                                            */
/* -------------------------------------------------------------------------- */
function SubscriptionScene({ progress }: { progress: number }) {
  const order = ['weekly', 'monthly', 'quarterly', 'yearly'] as const;
  const selected = progress < 0.45 ? 'monthly' : 'yearly';

  return (
    <div className="w-full h-full bg-[#F7F8FA] text-[#0F172A] p-4 sm:p-5 flex flex-col gap-3 select-none overflow-hidden">
      <div className="flex items-center justify-between bg-[#101E32] text-white rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Wallet className="w-4 h-4 text-[#EAB308]" />
          <div>
            <p className="text-xs font-semibold">Free Trial Credit Wallet</p>
            <p className="text-[10px] text-[#94A8C4]">Includes AI queries, exports &amp; tax runs</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-display text-sm font-bold tabular-nums text-[#EAB308]">60 / 60 pts</p>
          <p className="text-[10px] text-[#94A8C4]">Active on signup</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
        {order.map((cadence) => {
          const plan = PLAN_PRICING[cadence];
          const isSel = cadence === selected;
          return (
            <div
              key={cadence}
              className={`rounded-xl p-3 flex flex-col justify-between border transition-all duration-300 ${
                isSel
                  ? 'bg-white border-[#EAB308] border-t-2 border-t-[#EAB308] shadow-sm scale-[1.02]'
                  : 'bg-white border-[#E2E8F0]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] font-bold text-[#0F172A]">{plan.label}</p>
                  {plan.savingsTag && (
                    <span className="text-[9px] font-semibold text-[#10B981]">{plan.savingsTag}</span>
                  )}
                </div>
                <p className="font-display text-xl font-bold tabular-nums text-[#0F172A] mt-2">
                  ${plan.priceUsd}
                </p>
                <p className="text-[10px] text-[#64748B]">{plan.periodLabel}</p>
              </div>
              <div
                className={`mt-3 w-full py-1.5 rounded-md text-center text-[10px] font-semibold ${
                  isSel ? 'bg-[#EAB308] text-[#0F172A]' : 'bg-[#F7F8FA] text-[#475569] border border-[#E2E8F0]'
                }`}
              >
                {isSel ? 'Selected Plan' : 'Choose'}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[10px] text-[#64748B] text-center">
        All-Access plans unlock unlimited AI reviews, exports, and multi-jurisdiction rules. Switch anytime.
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 05. Guided AI Assistant                                                    */
/* -------------------------------------------------------------------------- */
function AssistantScene({ progress }: { progress: number }) {
  const yr = new Date().getFullYear();
  const question = `Summarize my ${yr} Nigeria tax reliefs and net pay.`;
  const typedLen = Math.round(question.length * clamp((progress - 0.08) / 0.34));
  const showAnswer = progress >= 0.48;
  const answer =
    `Based on your 12 recorded entries under NG-NTA2025-${yr}.1: gross income is ₦12,000,000. After ₦960,000 pension relief and the ₦500,000 capped rent relief, your illustrative PAYE estimate is ₦1,687,200 (14.06% effective rate), leaving ₦10,312,800 net.`;
  const shownAnswer = showAnswer ? answer.slice(0, Math.round(answer.length * clamp((progress - 0.48) / 0.36))) : '';

  return (
    <div className="w-full h-full bg-[#F7F8FA] text-[#0F172A] flex overflow-hidden select-none">
      {/* Background workspace hint */}
      <div className="flex-1 p-5 hidden sm:flex flex-col justify-between opacity-55">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-[#64748B] font-semibold">Active Workspace</p>
          <p className="font-display text-lg font-bold mt-1">₦12,000,000 Gross · NG {yr}</p>
        </div>
        <div className="space-y-2">
          {[72, 48, 86, 62].map((w, i) => (
            <div key={i} className="h-7 bg-white border border-[#E2E8F0] rounded-lg px-3 flex items-center">
              <div className="h-2 bg-[#CBD5E1] rounded-full" style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </div>

      {/* AI Assistant Drawer */}
      <div className="w-full sm:w-[62%] bg-white border-l border-[#E2E8F0] p-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-[#101E32] text-[#EAB308] flex items-center justify-center">
                <MessageSquareText className="w-3.5 h-3.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-[#0F172A]">Noryva Guided Assistant</p>
                <p className="text-[10px] text-[#64748B]">Grounded · NG-NTA2025-{yr}.1</p>
              </div>
            </div>
            <Sparkles className="w-4 h-4 text-[#EAB308]" />
          </div>

          <div className="space-y-3 mt-3">
            {typedLen > 0 && (
              <div className="ml-auto max-w-[88%] rounded-xl rounded-br-sm bg-[#2563EB] text-white px-3 py-2 text-[11px] leading-relaxed">
                {question.slice(0, typedLen)}
                {typedLen < question.length && <span className="animate-pulse">|</span>}
              </div>
            )}

            {showAnswer && (
              <div className="mr-auto max-w-[94%] rounded-xl rounded-bl-sm bg-[#F7F8FA] border border-[#E2E8F0] text-[#0F172A] px-3 py-2.5 text-[11px] leading-relaxed">
                <p>{shownAnswer}</p>
                <p className="text-[9px] text-[#64748B] mt-2 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-[#10B981]" />
                  Illustrative estimate · Not legal advice · 12 records analysed
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#E2E8F0]">
          <div className="h-9 rounded-lg bg-[#F7F8FA] border border-[#E2E8F0] px-3 flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>Ask about your records or tax reliefs...</span>
            <span className="text-[10px] font-semibold text-[#EAB308]">Send</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 06. Recap & CTA                                                            */
/* -------------------------------------------------------------------------- */
function RecapScene({ progress }: { progress: number }) {
  const items = [
    'Live multi-currency dashboard & sparkline KPIs',
    'Nigeria NTA 2025 + UK, CA, CN & US multi-year modeling',
    'One-click .xlsx, .csv, .pdf & .png document exports',
    'Flexible plans & grounded AI financial assistant',
  ];

  return (
    <div className="w-full h-full bg-[#101E32] text-white p-6 sm:p-8 flex flex-col items-center justify-center text-center select-none">
      <div className="w-11 h-11 rounded-xl bg-[#EAB308] text-[#0F172A] font-display font-bold text-xl flex items-center justify-center mb-4">
        N
      </div>
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#EAB308] font-semibold mb-1.5">
        Financial Clarity, Built for the World
      </p>
      <h3 className="font-display text-xl sm:text-2xl font-bold tracking-tight max-w-md mb-5">
        Everything you need, ready in your workspace.
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-lg w-full text-left">
        {items.map((text, idx) => {
          const visible = progress >= idx * 0.14;
          return (
            <div
              key={text}
              className={`flex items-start gap-2 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-[11px] text-[#E2E8F0] transition-all duration-500 ${
                visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
              }`}
            >
              <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
              <span>{text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
