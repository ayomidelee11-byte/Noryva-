import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  CashflowLineChart,
  ColumnComparisonChart,
  DoughnutAllocationChart,
  FunnelWaterfallChart,
  RankedBarChart,
  SparklineKpiStrip,
  type ColumnDatum,
  type DoughnutSegment,
  type FunnelStage,
  type LineDatum,
  type LineTimeframe,
  type RankedBarDatum,
  type SparklineKpiItem,
} from '@/src/components/charts/TaxAnalyticsCharts';
import { buildMultiCountryColumns } from '@/src/components/charts/chartData';
import { CountUpNumber } from '@/src/components/motion/MotionPrimitives';
import { CURRENCY_LIST, convertCurrency, formatCurrency, formatDateShort } from '@/src/lib/currency';
import { mapCountryToProfileCode } from '@/src/lib/taxProfiles';
import type {
  CalendarItem,
  CurrencyCode,
  ExpenseTransaction,
  IncomeTransaction,
  UserProfile,
} from '@/src/types';
import type { TaxCalculationResult } from '@/src/lib/taxEngine';
import type { AccountMode } from '@/src/lib/countryTaxModules';

interface OverviewViewProps {
  profile: UserProfile;
  accountMode: AccountMode;
  calendarItems: CalendarItem[];
  reportingCurrency: CurrencyCode | '';
  onChangeCurrency: (currency: CurrencyCode) => void;
  income: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  taxEstimate: TaxCalculationResult | null;
  completeness: number;
  exportBusy: 'CSV' | 'PDF' | 'PNG' | null;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onNavigate: (tab: 'income' | 'expenses' | 'tax' | 'reports' | 'receipts' | 'expert') => void;
  onOpenGuidedSetup: () => void;
  onLoadSampleData: () => Promise<void>;
  onOpenAi: () => void;
}

type ColumnMode = 'monthly' | 'countries';

function miniSparkPath(points: number[]): string {
  if (points.length < 2) return 'M 0 14 L 72 14';
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  return points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * 72;
      const y = 24 - ((p - min) / range) * 18;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export function OverviewView({
  profile,
  accountMode,
  calendarItems,
  reportingCurrency,
  onChangeCurrency,
  income,
  expenses,
  taxEstimate,
  completeness,
  exportBusy,
  onExportCsv,
  onExportPdf,
  onExportPng,
  onNavigate,
  onOpenGuidedSetup,
  onLoadSampleData,
  onOpenAi,
}: OverviewViewProps) {
  const [columnMode, setColumnMode] = useState<ColumnMode>('monthly');
  const [seeding, setSeeding] = useState(false);
  const [txQuery, setTxQuery] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const monthCount = 6;
  const firstName = (profile.displayName || 'there').trim().split(/\s+/)[0] || 'there';

  const upcomingReminder = useMemo(() => {
    const open = calendarItems
      .filter((c) => !c.completed)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (open.length === 0) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const next = open[0];
    const diffDays = Math.round(
      (new Date(`${next.dueDate.slice(0, 10)}T00:00:00`).getTime() - today.getTime()) / 86_400_000
    );
    return { item: next, diffDays, openCount: open.length };
  }, [calendarItems]);

  const safeCurrency = reportingCurrency || '';
  const hasCurrency = Boolean(safeCurrency);
  const conv = (amount: number, from: CurrencyCode | '') =>
    hasCurrency && from ? convertCurrency(amount, from, safeCurrency as CurrencyCode) : amount;

  const totalIncome = useMemo(
    () => income.reduce((sum, i) => sum + conv(i.amount, i.currency), 0),
    [income, safeCurrency, hasCurrency]
  );

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + conv(e.amount, e.currency), 0),
    [expenses, safeCurrency, hasCurrency]
  );

  const estimatedTaxConverted = useMemo(
    () => (taxEstimate ? conv(taxEstimate.estimatedTax, taxEstimate.currency) : 0),
    [taxEstimate, safeCurrency, hasCurrency]
  );

  const netPosition = totalIncome - totalExpenses - estimatedTaxConverted;

  const needsReviewCount = useMemo(
    () =>
      income.filter((i) => i.status === 'needs_review').length +
      expenses.filter((e) => e.status === 'needs_review').length,
    [income, expenses]
  );

  const unreviewedDeductibility = useMemo(
    () => expenses.filter((e) => e.deductibility === 'unreviewed').length,
    [expenses]
  );

  const chartData = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; income: number; expenses: number }> = [];
    for (let i = monthCount - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: monthCount > 6 ? '2-digit' : undefined });
      buckets.push({ key, label, income: 0, expenses: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const item of income) {
      const b = map.get(item.date.slice(0, 7));
      if (b) b.income += conv(item.amount, item.currency);
    }
    for (const item of expenses) {
      const b = map.get(item.date.slice(0, 7));
      if (b) b.expenses += conv(item.amount, item.currency);
    }
    return buckets.map((b) => ({
      ...b,
      income: Math.round(b.income * 100) / 100,
      expenses: Math.round(b.expenses * 100) / 100,
    }));
  }, [income, expenses, safeCurrency, hasCurrency, monthCount]);

  // Inline mini trend series for Income, Expenses, Estimated Tax cards
  const incomeTrendPoints = useMemo(() => {
    const pts = chartData.map((b) => b.income);
    return pts.some((p) => p > 0) ? pts : [0, 0, 0, 0, 0, 0];
  }, [chartData]);

  const expenseTrendPoints = useMemo(() => {
    const pts = chartData.map((b) => b.expenses);
    return pts.some((p) => p > 0) ? pts : [0, 0, 0, 0, 0, 0];
  }, [chartData]);

  const taxTrendPoints = useMemo(() => {
    const rate = (taxEstimate?.effectiveRate ?? 0) / 100;
    const pts = chartData.map((b) => Math.max(0, b.income * rate));
    return pts.some((p) => p > 0) ? pts : [0, 0, 0, 0, 0, 0];
  }, [chartData, taxEstimate?.effectiveRate]);

  // Combined searchable recent transactions list
  const recentTransactions = useMemo(() => {
    const combined = [
      ...income.map((i) => ({
        id: `inc-${i.id}`,
        kind: 'income' as const,
        date: i.date,
        label: i.source || i.category || 'Income',
        category: i.category,
        amount: conv(i.amount, i.currency),
        status: i.status,
      })),
      ...expenses.map((e) => ({
        id: `exp-${e.id}`,
        kind: 'expense' as const,
        date: e.date,
        label: e.vendor || e.category || 'Expense',
        category: e.category,
        amount: conv(e.amount, e.currency),
        status: e.status,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    const q = txQuery.trim().toLowerCase();
    const filtered = q
      ? combined.filter(
          (row) =>
            row.label.toLowerCase().includes(q) ||
            row.category.toLowerCase().includes(q) ||
            row.date.toLowerCase().includes(q)
        )
      : combined;
    return filtered.slice(0, 8);
  }, [income, expenses, reportingCurrency, txQuery]);

  const spendInsight = useMemo(() => {
    if (chartData.length < 2) return null;
    const latest = chartData[chartData.length - 1].expenses;
    const prev = chartData[chartData.length - 2].expenses;
    if (prev <= 0 && latest <= 0) return 'No expense records logged in the last two months yet.';
    if (prev <= 0) return `Expenses started this month at ${formatCurrency(latest, reportingCurrency)}.`;
    const pct = ((latest - prev) / prev) * 100;
    const direction = pct >= 0 ? 'up' : 'down';
    return `Monthly expenses are ${direction} ${Math.abs(pct).toFixed(1)}% compared to the prior period.`;
  }, [chartData, reportingCurrency]);

  const hasData = income.length > 0 || expenses.length > 0;
  const activeProfileCode = mapCountryToProfileCode(profile.countryCode);

  const sparklineItems = useMemo<SparklineKpiItem[]>(() => {
    const monthlyNet = (totalIncome - totalExpenses - estimatedTaxConverted) / Math.max(1, monthCount);
    const revPoints = chartData.map((b) => Math.max(0, b.income - b.expenses));
    const safePoints = revPoints.length >= 2 ? revPoints : [0, 1];
    const eff = taxEstimate?.effectiveRate ?? 0;
    return [
      {
        id: 'ov-eff-rate',
        label: 'Effective Tax Rate',
        value: taxEstimate ? `${eff.toFixed(1)}%` : '—',
        subtext: taxEstimate
          ? `${taxEstimate.countryName} · ${taxEstimate.ruleVersion}`
          : 'Select your country to calculate',
        deltaLabel: !taxEstimate ? 'Unset' : eff <= 18 ? 'Favorable' : eff <= 28 ? 'Review' : 'Elevated',
        tone: !taxEstimate ? 'review' : eff <= 18 ? 'favorable' : eff <= 28 ? 'review' : 'adverse',
        points: taxEstimate ? [eff * 0.9, eff * 0.96, eff * 1.04, eff * 0.98, eff] : [0, 0, 0, 0, 0],
      },
      {
        id: 'ov-monthly-cash',
        label: 'Monthly Cashflow Trend',
        value: formatCurrency(monthlyNet, safeCurrency, { compact: Math.abs(monthlyNet) >= 1_000_000 }),
        subtext: safeCurrency ? `Avg. net / mo (${safeCurrency})` : 'Select currency in setup',
        deltaLabel: monthlyNet >= 0 ? 'Positive' : 'Drawdown',
        tone: monthlyNet >= 0 ? 'favorable' : 'adverse',
        points: safePoints,
      },
      {
        id: 'ov-tax-delta',
        label: 'Est. Tax Reserve',
        value: taxEstimate
          ? formatCurrency(estimatedTaxConverted, safeCurrency, { compact: Math.abs(estimatedTaxConverted) >= 1_000_000 })
          : '—',
        subtext: `${expenses.filter((e) => e.deductibility === 'deductible').length} deductible items`,
        deltaLabel: !taxEstimate ? 'Unset' : estimatedTaxConverted > 0 ? 'Set Aside' : 'Clear',
        tone: !taxEstimate ? 'review' : estimatedTaxConverted > 0 ? 'review' : 'favorable',
        points: [0.3, 0.45, 0.62, 0.78, 0.9, 1].map((w) => estimatedTaxConverted * w),
      },
      {
        id: 'ov-compliance',
        label: 'Compliance Score',
        value: `${completeness}%`,
        subtext: needsReviewCount > 0 ? `${needsReviewCount} items need review` : 'Records verified',
        deltaLabel: completeness >= 85 ? 'Ready' : 'Review Needed',
        tone: completeness >= 85 ? 'favorable' : 'review',
        points: [Math.max(15, completeness - 24), Math.max(25, completeness - 16), Math.max(35, completeness - 9), Math.max(45, completeness - 3), completeness],
      },
    ];
  }, [chartData, completeness, estimatedTaxConverted, expenses, monthCount, needsReviewCount, safeCurrency, taxEstimate, totalExpenses, totalIncome]);

  const doughnutSegments = useMemo<DoughnutSegment[]>(() => {
    const net = Math.max(0, netPosition);
    const ded = taxEstimate
      ? conv(taxEstimate.eligibleAdjustments + taxEstimate.standardAllowance, taxEstimate.currency)
      : 0;
    return [
      { id: 'net', label: 'Net Position', value: net, color: '#CCFF33' },
      { id: 'tax', label: 'Est. Tax', value: Math.max(0, estimatedTaxConverted), color: '#5B616E' },
      { id: 'exp', label: 'Operating Expenses', value: Math.max(0, totalExpenses), color: '#C4211D' },
      { id: 'relief', label: 'Allowances & Reliefs', value: Math.max(0, ded), color: '#111418' },
    ].filter((s) => s.value > 0);
  }, [estimatedTaxConverted, netPosition, safeCurrency, hasCurrency, taxEstimate, totalExpenses]);

  const funnelStages = useMemo<FunnelStage[]>(() => {
    const gross = Math.max(1, totalIncome);
    const afterExp = Math.max(0, totalIncome - totalExpenses);
    const taxable = taxEstimate
      ? Math.max(0, conv(taxEstimate.taxableBasis, taxEstimate.currency))
      : afterExp;
    const tax = Math.max(0, estimatedTaxConverted);
    const net = Math.max(0, netPosition);
    const pct = (v: number) => Math.max(0, Math.min(100, (v / gross) * 100));
    return [
      { id: 'g', label: 'Total Income', value: totalIncome, retentionPct: 100, color: '#111418', subtext: `${income.length} logged inflows.` },
      { id: 'e', label: 'After Logged Expenses', value: afterExp, retentionPct: pct(afterExp), color: '#374151', subtext: `${formatCurrency(totalExpenses, safeCurrency)} spent.` },
      { id: 'b', label: 'Taxable Base', value: taxable, retentionPct: pct(taxable), color: '#5B616E', subtext: taxEstimate ? 'After standard allowance & adjustments.' : 'Select your country to calculate taxable base.' },
      { id: 't', label: 'Estimated Tax', value: tax, retentionPct: pct(tax), color: '#C4211D', subtext: taxEstimate ? `${taxEstimate.effectiveRate.toFixed(1)}% effective rate.` : 'Country not selected yet.' },
      { id: 'n', label: 'Net Cash Position', value: net, retentionPct: pct(net), color: '#CCFF33', subtext: 'Estimated retained cash.' },
    ];
  }, [estimatedTaxConverted, income.length, netPosition, safeCurrency, hasCurrency, taxEstimate, totalExpenses, totalIncome]);

  const monthlyColumns = useMemo<ColumnDatum[]>(
    () =>
      chartData.map((b) => ({
        id: b.key,
        label: b.label,
        sublabel: b.label,
        primary: b.income,
        secondary: b.expenses,
      })),
    [chartData]
  );

  const countryColumns = useMemo<ColumnDatum[]>(
    () =>
      hasCurrency
        ? buildMultiCountryColumns(totalIncome, safeCurrency as CurrencyCode, activeProfileCode || '', safeCurrency as CurrencyCode)
        : [],
    [activeProfileCode, safeCurrency, hasCurrency, totalIncome]
  );

  const rankedExpenseBars = useMemo<RankedBarDatum[]>(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      const cat = e.category || 'Uncategorized';
      map.set(cat, (map.get(cat) ?? 0) + conv(e.amount, e.currency));
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([cat, value], i) => ({
        id: cat,
        label: cat,
        value: Math.round(value * 100) / 100,
        highlight: i === 0,
      }));
  }, [expenses, safeCurrency, hasCurrency]);

  const overviewLineSeries = useMemo<Record<LineTimeframe, LineDatum[]>>(() => {
    const buildCumulative = (buckets: Array<{ label: string; income: number; expenses: number }>) => {
      let netAcc = 0;
      let taxAcc = 0;
      const share = buckets.length > 0 ? estimatedTaxConverted / buckets.length : 0;
      return buckets.map((b) => {
        netAcc += b.income - b.expenses;
        taxAcc += share;
        return {
          label: b.label,
          primary: Math.round(netAcc * 100) / 100,
          secondary: Math.round(taxAcc * 100) / 100,
        };
      });
    };
    const now = new Date();
    const makeDayWindow = (days: number) => {
      const arr: Array<{ key: string; label: string; income: number; expenses: number }> = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const label =
          days <= 7
            ? d.toLocaleDateString('en-US', { weekday: 'short' })
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        arr.push({ key, label, income: 0, expenses: 0 });
      }
      const m = new Map(arr.map((b) => [b.key, b]));
      for (const inc of income) {
        const b = m.get(inc.date.slice(0, 10));
        if (b) b.income += conv(inc.amount, inc.currency);
      }
      for (const exp of expenses) {
        const b = m.get(exp.date.slice(0, 10));
        if (b) b.expenses += conv(exp.amount, exp.currency);
      }
      return arr;
    };
    const makeMonthWindow = (count: number) => {
      const arr: Array<{ key: string; label: string; income: number; expenses: number }> = [];
      for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-US', { month: 'short', year: count > 12 ? '2-digit' : undefined });
        arr.push({ key, label, income: 0, expenses: 0 });
      }
      const m = new Map(arr.map((b) => [b.key, b]));
      for (const inc of income) {
        const b = m.get(inc.date.slice(0, 7));
        if (b) b.income += conv(inc.amount, inc.currency);
      }
      for (const exp of expenses) {
        const b = m.get(exp.date.slice(0, 7));
        if (b) b.expenses += conv(exp.amount, exp.currency);
      }
      return arr;
    };

    const window12M = buildCumulative(makeMonthWindow(12));
    return {
      '7D': buildCumulative(makeDayWindow(7)),
      '30D': buildCumulative(makeDayWindow(30)),
      '12M': window12M,
      '1M': buildCumulative(makeDayWindow(30).filter((_, i) => i % 7 === 0 || i === 29)),
      '6M': buildCumulative(makeMonthWindow(6)),
      YTD: buildCumulative(makeMonthWindow(Math.max(2, now.getMonth() + 1))),
      '1Y': window12M,
      ALL: buildCumulative(makeMonthWindow(16)),
    };
  }, [estimatedTaxConverted, expenses, income, reportingCurrency]);

  const nextSteps = [
    {
      label: 'Confirm tax profile & jurisdiction',
      done: Boolean(profile.countryCode && profile.filingStatus),
      action: () => onNavigate('tax'),
    },
    {
      label: `Record income entries (${income.length} logged)`,
      done: income.length > 0,
      action: () => onNavigate('income'),
    },
    {
      label: `Review flagged items (${needsReviewCount} remaining)`,
      done: hasData && needsReviewCount === 0,
      action: () => onNavigate('expenses'),
    },
    {
      label: `Classify expense deductibility (${unreviewedDeductibility} unreviewed)`,
      done: expenses.length > 0 && unreviewedDeductibility === 0,
      action: () => onNavigate('expenses'),
    },
    {
      label: `Complete tax estimate (${completeness}%)`,
      done: completeness >= 85,
      action: () => onNavigate('tax'),
    },
  ];

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onLoadSampleData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Quick Add + Export Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-extrabold text-[var(--text-primary)] tracking-tight">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {taxEstimate
              ? `${accountMode === 'business' ? 'Business' : 'Individual'} · ${taxEstimate.countryName} · Tax Year ${taxEstimate.taxYear} · Rule ${taxEstimate.ruleVersion}`
              : 'Select your country & currency in Guided setup to activate local tax rules'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" data-export-ignore="true">
          <button
            type="button"
            onClick={onOpenGuidedSetup}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 text-xs font-semibold rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer whitespace-nowrap"
          >
            Guided setup
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity shadow-[var(--shadow-soft)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Quick add
            </button>
            {quickAddOpen && (
              <div className="absolute right-0 mt-2 w-44 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-hover)] p-1.5 z-30">
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    onNavigate('income');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Add income
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    onNavigate('expenses');
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl text-[var(--accent-danger)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Add expense
                </button>
              </div>
            )}
          </div>

          <select
            value={reportingCurrency}
            onChange={(e) => {
              if (e.target.value) onChangeCurrency(e.target.value as CurrencyCode);
            }}
            aria-label="Reporting currency"
            className="h-9 px-3.5 text-xs font-bold bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-full text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
          >
            <option value="">Currency</option>
            {CURRENCY_LIST.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-full p-0.5 shadow-[var(--shadow-soft)]">
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportBusy === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
              CSV
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={onExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportBusy === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5 text-[var(--accent-danger)]" />}
              PDF
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={onExportPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportBusy === 'PNG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileImage className="w-3.5 h-3.5" />}
              PNG
            </button>
          </div>
        </div>
      </div>

      {/* Upcoming Deadline Reminder Strip & Quick Shortcuts */}
      {upcomingReminder && (
        <div
          data-export-ignore="true"
          className={`rounded-3xl p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border ${
            upcomingReminder.diffDays < 0
              ? 'bg-[var(--accent-danger-soft)] border-transparent text-[var(--accent-danger)]'
              : upcomingReminder.diffDays <= 14
                ? 'bg-[#CCFF33] border-transparent text-[#111418]'
                : 'bg-[var(--bg-panel)] border-[var(--border-hairline)] text-[var(--text-primary)] shadow-[var(--shadow-soft)]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-bold">
              {upcomingReminder.diffDays < 0
                ? `Overdue by ${Math.abs(upcomingReminder.diffDays)} ${Math.abs(upcomingReminder.diffDays) === 1 ? 'day' : 'days'}`
                : upcomingReminder.diffDays === 0
                  ? 'Due today'
                  : `Next deadline in ${upcomingReminder.diffDays} ${upcomingReminder.diffDays === 1 ? 'day' : 'days'}`}
              {' · '}
              {formatDateShort(upcomingReminder.item.dueDate)}
            </p>
            <p
              className={`text-xs mt-0.5 truncate ${
                upcomingReminder.diffDays < 0
                  ? 'text-[var(--accent-danger)]'
                  : upcomingReminder.diffDays <= 14
                    ? 'text-[#111418]/85'
                    : 'text-[var(--text-secondary)]'
              }`}
            >
              {upcomingReminder.item.title} ({upcomingReminder.openCount} open {upcomingReminder.openCount === 1 ? 'reminder' : 'reminders'})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className={`min-h-[36px] px-3.5 text-xs font-bold rounded-full cursor-pointer ${
                upcomingReminder.diffDays <= 14 && upcomingReminder.diffDays >= 0
                  ? 'bg-[#111418] text-white'
                  : 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
              }`}
            >
              Open calendar
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tax')}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-full cursor-pointer ${
                upcomingReminder.diffDays <= 14 && upcomingReminder.diffDays >= 0
                  ? 'bg-[#111418]/10 text-[#111418]'
                  : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]'
              }`}
            >
              What do I owe?
            </button>
            <button
              type="button"
              onClick={() => onNavigate('receipts')}
              className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-full cursor-pointer ${
                upcomingReminder.diffDays <= 14 && upcomingReminder.diffDays >= 0
                  ? 'bg-[#111418]/10 text-[#111418]'
                  : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]'
              }`}
            >
              Receipt Vault
            </button>
          </div>
        </div>
      )}

      {/* Empty State Onboarding Banner */}
      {!hasData && (
        <div className="noryva-card p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Your ledger is ready for your first record
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Add your own income and expenses, or load a starter sample ledger to explore charts, exports, and tax calculations right away.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('income')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] bg-[var(--bg-panel-subtle)] hover:opacity-90 rounded-full transition-opacity cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Income
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#111418] bg-[#CCFF33] hover:opacity-90 disabled:opacity-60 rounded-full transition-opacity cursor-pointer"
            >
              {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Load Sample Ledger
            </button>
          </div>
        </div>
      )}

      {/* Top KPI Row: Income, Expenses, Est. Tax (with inline mini trend lines) + Net Position */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="noryva-card noryva-card-lift p-5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="eyebrow-label">Total Income</p>
              <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mt-2 truncate">
                <CountUpNumber
                  value={totalIncome}
                  format={(n) => formatCurrency(n, reportingCurrency, { compact: Math.abs(totalIncome) >= 100_000_000 })}
                />
              </p>
            </div>
            <svg width="72" height="28" viewBox="0 0 72 28" aria-hidden="true" className="shrink-0 mt-1">
              <path
                d={miniSparkPath(incomeTrendPoints)}
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-xs text-[var(--text-secondary)] font-medium">
            {income.length} recorded {income.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="noryva-card noryva-card-lift p-5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="eyebrow-label">Total Expenses</p>
              <p className="font-display text-2xl font-extrabold text-[var(--accent-danger)] tabular-nums mt-2 truncate">
                <CountUpNumber
                  value={totalExpenses}
                  format={(n) => formatCurrency(n, reportingCurrency, { compact: Math.abs(totalExpenses) >= 100_000_000 })}
                />
              </p>
            </div>
            <svg width="72" height="28" viewBox="0 0 72 28" aria-hidden="true" className="shrink-0 mt-1">
              <path
                d={miniSparkPath(expenseTrendPoints)}
                fill="none"
                stroke="var(--accent-danger)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {expenses.length} logged · {unreviewedDeductibility} unreviewed
          </p>
        </div>

        <div className="noryva-card noryva-card-lift p-5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="eyebrow-label">Est. Tax Position</p>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]">
                  Illustrative
                </span>
              </div>
              <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mt-2 truncate">
                {taxEstimate ? (
                  <CountUpNumber
                    value={estimatedTaxConverted}
                    format={(n) => formatCurrency(n, safeCurrency, { compact: Math.abs(estimatedTaxConverted) >= 100_000_000 })}
                  />
                ) : (
                  '—'
                )}
              </p>
            </div>
            <svg width="72" height="28" viewBox="0 0 72 28" aria-hidden="true" className="shrink-0 mt-1">
              <path
                d={miniSparkPath(taxTrendPoints)}
                fill="none"
                stroke="var(--text-secondary)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {taxEstimate
              ? `${taxEstimate.effectiveRate.toFixed(1)}% effective · ${taxEstimate.ruleVersion}`
              : 'Select your country first'}
          </p>
        </div>

        <div className="rounded-3xl bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] shadow-[var(--shadow-soft)] noryva-card-lift p-5 flex flex-col justify-between gap-2 min-w-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/70 dark:text-[#111418]/70">
              Net Position
            </p>
            <p
              className={`font-display text-2xl font-extrabold tabular-nums mt-2 truncate ${
                netPosition < 0 ? 'text-[#FB7185] dark:text-[#C4211D]' : ''
              }`}
            >
              <CountUpNumber
                value={netPosition}
                format={(n) => formatCurrency(n, reportingCurrency, { compact: Math.abs(netPosition) >= 100_000_000 })}
              />
            </p>
          </div>
          <p className="text-xs text-white/70 dark:text-[#111418]/75">
            After expenses &amp; illustrative tax
          </p>
        </div>
      </div>

      {/* Compact Trend / Sparkline + Delta KPI Strip */}
      <SparklineKpiStrip items={sparklineItems} />

      {/* Main Analytics Bento Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-6 min-w-0">
          {/* Cash Flow Chart with 7D, 30D, 12M (+ existing filters) & Tooltips */}
          <CashflowLineChart
            title="Cash Flow & Tax Accrued"
            subtitle={
              safeCurrency
                ? `Interactive trend in ${safeCurrency} — hover anywhere for exact figures`
                : 'Select your currency in Guided setup — hover anywhere for exact figures'
            }
            seriesByTimeframe={overviewLineSeries}
            currency={safeCurrency}
            primaryLabel="Cumulative Net Cash"
            secondaryLabel="Cumulative Tax Accrued"
            strokeColor="#111418"
            secondaryColor="#C4211D"
            defaultTimeframe="30D"
          />

          {/* 2D Column Comparison Chart */}
          <ColumnComparisonChart
            title={columnMode === 'monthly' ? 'Income vs Expenses' : 'Multi-Country Tax Estimate'}
            subtitle={
              columnMode === 'monthly'
                ? safeCurrency
                  ? `Monthly cash flow in ${safeCurrency} (reference FX applied)`
                  : 'Select your currency in Guided setup'
                : safeCurrency
                  ? `Supported countries at equivalent gross income (${safeCurrency})`
                  : 'Select your currency in Guided setup to compare countries'
            }
            data={columnMode === 'monthly' ? monthlyColumns : countryColumns}
            currency={safeCurrency}
            primaryLabel={columnMode === 'monthly' ? 'Income' : 'Estimated Tax'}
            secondaryLabel={columnMode === 'monthly' ? 'Expenses' : 'Net Take-Home'}
            modeOptions={[
              { key: 'monthly', label: 'Monthly' },
              { key: 'countries', label: 'All Countries' },
            ]}
            activeMode={columnMode}
            onModeChange={(k) => setColumnMode(k as ColumnMode)}
          />

          {/* Doughnut + Funnel / Tunnel */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <DoughnutAllocationChart
              title="Allocation Breakdown"
              subtitle="Net position, tax reserve, expenses & allowances"
              segments={doughnutSegments}
              currency={reportingCurrency}
              centerLabel="Total Inflows"
              centerValue={totalIncome}
            />
            <FunnelWaterfallChart
              title="Income-to-Net Waterfall Tunnel"
              subtitle="Retention % across expenses, taxable base & tax"
              stages={funnelStages}
              currency={reportingCurrency}
            />
          </div>

          {/* Expense Breakdown Ranked Bars */}
          <RankedBarChart
            title="Top Expense Categories"
            subtitle="Ranked outflows with tabular alignment"
            data={rankedExpenseBars}
            currency={reportingCurrency}
          />
        </div>

        <div className="xl:col-span-4 space-y-6 min-w-0">
          {/* Financial Insight Card */}
          <div className="noryva-card p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-extrabold text-[var(--text-primary)]">Financial Insight</h2>
              <AlertCircle className="w-4 h-4 text-[var(--text-secondary)]" />
            </div>
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              {spendInsight}
            </p>
            {needsReviewCount > 0 ? (
              <p className="text-xs text-[var(--accent-danger)] font-semibold mt-3">
                {needsReviewCount} {needsReviewCount === 1 ? 'transaction needs' : 'transactions need'} review before finalizing your tax estimate.
              </p>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] font-medium mt-3">
                All logged transactions are verified and ready for reporting.
              </p>
            )}
            <button
              type="button"
              onClick={onOpenAi}
              data-export-ignore="true"
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ask Assistant
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Next Steps Checklist */}
          <div className="noryva-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-extrabold text-[var(--text-primary)]">Your Next Steps</h2>
              <span className="text-xs font-bold tabular-nums text-[var(--text-secondary)]">{completeness}%</span>
            </div>
            <div className="w-full h-2 bg-[var(--bg-panel-subtle)] rounded-full overflow-hidden mb-4">
              <div
                className="h-full bg-[#111418] dark:bg-[#CCFF33] rounded-full transition-all duration-300"
                style={{ width: `${completeness}%` }}
              />
            </div>
            <ul className="space-y-2.5">
              {nextSteps.map((step) => (
                <li key={step.label}>
                  <button
                    type="button"
                    onClick={step.action}
                    className="w-full flex items-center justify-between gap-3 text-left text-xs py-1.5 hover:opacity-75 transition-opacity cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${step.done ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]/40'}`}
                      />
                      <span className={step.done ? 'text-[var(--text-secondary)] line-through' : 'text-[var(--text-primary)] font-semibold'}>
                        {step.label}
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Searchable Recent Transactions Card */}
      <div className="noryva-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Recent Transactions
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Search your latest logged income and expenses.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={txQuery}
              onChange={(e) => setTxQuery(e.target.value)}
              placeholder="Search transactions..."
              aria-label="Search recent transactions"
              className="w-full h-9 pl-9 pr-3.5 text-xs bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-full text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
            />
          </div>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {txQuery ? `No transactions match "${txQuery}".` : 'No transactions logged yet.'}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {txQuery
                ? 'Try a different keyword or clear the search box.'
                : 'Use Quick add above to record your first income or expense.'}
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[480px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-3 font-semibold">Description</th>
                  <th className="py-2.5 px-3 font-semibold">Category</th>
                  <th className="py-2.5 px-3 font-semibold">Date</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {recentTransactions.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onNavigate(row.kind === 'income' ? 'income' : 'expenses')}
                    className="hover:bg-[var(--bg-panel-subtle)]/60 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-3 font-semibold text-[var(--text-primary)]">
                      {row.label}
                    </td>
                    <td className="py-3 px-3 text-[var(--text-secondary)]">{row.category}</td>
                    <td className="py-3 px-3 text-[var(--text-secondary)] tabular-nums">
                      {formatDateShort(row.date)}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-bold tabular-nums ${
                        row.kind === 'expense' ? 'text-[var(--accent-danger)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {row.kind === 'expense' ? '−' : '+'}
                      {formatCurrency(row.amount, reportingCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
