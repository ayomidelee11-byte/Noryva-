import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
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
import { CURRENCY_LIST, convertCurrency, formatCurrency } from '@/src/lib/currency';
import { mapCountryToProfileCode } from '@/src/lib/taxProfiles';
import type {
  CurrencyCode,
  ExpenseTransaction,
  IncomeTransaction,
  UserProfile,
} from '@/src/types';
import type { TaxCalculationResult } from '@/src/lib/taxEngine';

interface OverviewViewProps {
  profile: UserProfile;
  reportingCurrency: CurrencyCode;
  onChangeCurrency: (currency: CurrencyCode) => void;
  income: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  taxEstimate: TaxCalculationResult;
  completeness: number;
  exportBusy: 'CSV' | 'PDF' | 'PNG' | null;
  onExportCsv: () => void;
  onExportPdf: () => void;
  onExportPng: () => void;
  onNavigate: (tab: 'income' | 'expenses' | 'tax' | 'reports') => void;
  onLoadSampleData: () => Promise<void>;
  onOpenAi: () => void;
}

type ColumnMode = 'monthly' | 'countries';

export function OverviewView({
  profile,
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
  onLoadSampleData,
  onOpenAi,
}: OverviewViewProps) {
  const [columnMode, setColumnMode] = useState<ColumnMode>('monthly');
  const [seeding, setSeeding] = useState(false);

  const monthCount = 6;

  const totalIncome = useMemo(
    () => income.reduce((sum, i) => sum + convertCurrency(i.amount, i.currency, reportingCurrency), 0),
    [income, reportingCurrency]
  );

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + convertCurrency(e.amount, e.currency, reportingCurrency), 0),
    [expenses, reportingCurrency]
  );

  const estimatedTaxConverted = useMemo(
    () => convertCurrency(taxEstimate.estimatedTax, taxEstimate.currency, reportingCurrency),
    [taxEstimate, reportingCurrency]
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
      if (b) b.income += convertCurrency(item.amount, item.currency, reportingCurrency);
    }
    for (const item of expenses) {
      const b = map.get(item.date.slice(0, 7));
      if (b) b.expenses += convertCurrency(item.amount, item.currency, reportingCurrency);
    }
    return buckets.map((b) => ({
      ...b,
      income: Math.round(b.income * 100) / 100,
      expenses: Math.round(b.expenses * 100) / 100,
    }));
  }, [income, expenses, reportingCurrency, monthCount]);

  // Month-over-month spend change insight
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
    const eff = taxEstimate.effectiveRate;
    return [
      {
        id: 'ov-eff-rate',
        label: 'Effective Tax Rate',
        value: `${eff.toFixed(1)}%`,
        subtext: `${taxEstimate.countryName} · ${taxEstimate.ruleVersion}`,
        deltaLabel: eff <= 18 ? 'Favorable' : eff <= 28 ? 'Review' : 'Elevated',
        tone: eff <= 18 ? 'favorable' : eff <= 28 ? 'review' : 'adverse',
        points: [eff * 0.9, eff * 0.96, eff * 1.04, eff * 0.98, eff],
      },
      {
        id: 'ov-monthly-cash',
        label: 'Monthly Cashflow Trend',
        value: formatCurrency(monthlyNet, reportingCurrency, { compact: Math.abs(monthlyNet) >= 1_000_000 }),
        subtext: `Avg. net / mo (${reportingCurrency})`,
        deltaLabel: monthlyNet >= 0 ? 'Positive' : 'Drawdown',
        tone: monthlyNet >= 0 ? 'favorable' : 'adverse',
        points: safePoints,
      },
      {
        id: 'ov-tax-delta',
        label: 'Est. Tax Reserve',
        value: formatCurrency(estimatedTaxConverted, reportingCurrency, { compact: Math.abs(estimatedTaxConverted) >= 1_000_000 }),
        subtext: `${expenses.filter((e) => e.deductibility === 'deductible').length} deductible items`,
        deltaLabel: estimatedTaxConverted > 0 ? 'Set Aside' : 'Clear',
        tone: estimatedTaxConverted > 0 ? 'review' : 'favorable',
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
  }, [chartData, completeness, estimatedTaxConverted, expenses, monthCount, needsReviewCount, reportingCurrency, taxEstimate, totalExpenses, totalIncome]);

  const doughnutSegments = useMemo<DoughnutSegment[]>(() => {
    const net = Math.max(0, netPosition);
    const ded = convertCurrency(taxEstimate.eligibleAdjustments + taxEstimate.standardAllowance, taxEstimate.currency, reportingCurrency);
    return [
      { id: 'net', label: 'Net Position', value: net, color: '#10B981' },
      { id: 'tax', label: activeProfileCode === 'NG' ? 'Est. PAYE / Tax' : 'Est. Tax', value: Math.max(0, estimatedTaxConverted), color: '#3478F6' },
      { id: 'exp', label: 'Operating Expenses', value: Math.max(0, totalExpenses), color: '#EAB308' },
      { id: 'relief', label: 'Allowances & Reliefs', value: Math.max(0, ded), color: '#7C3AED' },
    ].filter((s) => s.value > 0);
  }, [activeProfileCode, estimatedTaxConverted, netPosition, reportingCurrency, taxEstimate, totalExpenses]);

  const funnelStages = useMemo<FunnelStage[]>(() => {
    const gross = Math.max(1, totalIncome);
    const afterExp = Math.max(0, totalIncome - totalExpenses);
    const taxable = Math.max(0, convertCurrency(taxEstimate.taxableBasis, taxEstimate.currency, reportingCurrency));
    const tax = Math.max(0, estimatedTaxConverted);
    const net = Math.max(0, netPosition);
    const pct = (v: number) => Math.max(0, Math.min(100, (v / gross) * 100));
    return [
      { id: 'g', label: 'Total Income', value: totalIncome, retentionPct: 100, color: '#1D35D8', subtext: `${income.length} logged inflows.` },
      { id: 'e', label: 'After Logged Expenses', value: afterExp, retentionPct: pct(afterExp), color: '#214BE6', subtext: `${formatCurrency(totalExpenses, reportingCurrency)} spent.` },
      { id: 'b', label: 'Taxable Base', value: taxable, retentionPct: pct(taxable), color: '#2563EB', subtext: 'After standard allowance & adjustments.' },
      { id: 't', label: 'Estimated Tax', value: tax, retentionPct: pct(tax), color: '#2E6DF1', subtext: `${taxEstimate.effectiveRate.toFixed(1)}% effective rate.` },
      { id: 'n', label: 'Net Cash Position', value: net, retentionPct: pct(net), color: '#3478F6', subtext: 'Estimated retained cash.' },
    ];
  }, [estimatedTaxConverted, income.length, netPosition, reportingCurrency, taxEstimate, totalExpenses, totalIncome]);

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
    () => buildMultiCountryColumns(totalIncome, reportingCurrency, activeProfileCode, reportingCurrency),
    [activeProfileCode, reportingCurrency, totalIncome]
  );

  const rankedExpenseBars = useMemo<RankedBarDatum[]>(() => {
    const map = new Map<string, number>();
    for (const e of expenses) {
      const cat = e.category || 'Uncategorized';
      map.set(cat, (map.get(cat) ?? 0) + convertCurrency(e.amount, e.currency, reportingCurrency));
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([cat, value], i) => ({
        id: cat,
        label: cat,
        value: Math.round(value * 100) / 100,
        highlight: activeProfileCode === 'NG' && i === 0,
      }));
  }, [activeProfileCode, expenses, reportingCurrency]);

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
    const makeWindow = (count: number) => {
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
        if (b) b.income += convertCurrency(inc.amount, inc.currency, reportingCurrency);
      }
      for (const exp of expenses) {
        const b = m.get(exp.date.slice(0, 7));
        if (b) b.expenses += convertCurrency(exp.amount, exp.currency, reportingCurrency);
      }
      return arr;
    };
    return {
      '1M': buildCumulative([
        { label: 'Wk 1', income: totalIncome * 0.22, expenses: totalExpenses * 0.24 },
        { label: 'Wk 2', income: totalIncome * 0.26, expenses: totalExpenses * 0.22 },
        { label: 'Wk 3', income: totalIncome * 0.24, expenses: totalExpenses * 0.28 },
        { label: 'Wk 4', income: totalIncome * 0.28, expenses: totalExpenses * 0.26 },
      ]),
      '6M': buildCumulative(makeWindow(6)),
      YTD: buildCumulative(makeWindow(Math.max(2, now.getMonth() + 1))),
      '1Y': buildCumulative(makeWindow(12)),
      ALL: buildCumulative(makeWindow(16)),
    };
  }, [estimatedTaxConverted, expenses, income, reportingCurrency, totalExpenses, totalIncome]);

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
      {/* Header + Export Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Financial Overview
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {taxEstimate.countryName} · Tax Year {taxEstimate.taxYear} · Rule {taxEstimate.ruleVersion}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2" data-export-ignore="true">
          <select
            value={reportingCurrency}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            aria-label="Reporting currency"
            className="h-9 px-3 text-xs font-medium bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
          >
            {CURRENCY_LIST.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-lg p-0.5">
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportBusy === 'CSV' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />}
              CSV
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={onExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportBusy === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5 text-[#EF4444]" />}
              PDF
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={onExportPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {exportBusy === 'PNG' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileImage className="w-3.5 h-3.5 text-[var(--accent-cobalt)]" />}
              PNG
            </button>
          </div>
        </div>
      </div>

      {/* Empty State Onboarding Banner */}
      {!hasData && (
        <div className="bg-[#2563EB]/8 dark:bg-[#3B82F6]/12 border border-[#2563EB]/20 dark:border-[#3B82F6]/25 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--text-primary)] bg-[var(--bg-panel)] hover:bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Income
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeed}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              Load Sample Ledger
            </button>
          </div>
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
          <p className="eyebrow-label">Total Income</p>
          <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
            {formatCurrency(totalIncome, reportingCurrency)}
          </p>
          <p className="text-xs text-[#10B981] mt-2 font-medium">
            {income.length} recorded {income.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
          <p className="eyebrow-label">Total Expenses</p>
          <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
            {formatCurrency(totalExpenses, reportingCurrency)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-2">
            {expenses.length} logged · {unreviewedDeductibility} unreviewed
          </p>
        </div>

        <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow-label">Est. Tax Position</p>
            <span className="text-[11px] font-medium text-[#D97706] dark:text-[#FBBF24]">Illustrative</span>
          </div>
          <p className="font-display text-2xl font-bold text-[#D97706] dark:text-[#FBBF24] tabular-nums mt-2">
            {formatCurrency(estimatedTaxConverted, reportingCurrency)}
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-2 tabular-nums">
            {taxEstimate.effectiveRate.toFixed(1)}% effective · {taxEstimate.ruleVersion}
          </p>
        </div>

        <div className="bg-[#101E32] dark:bg-[#141A22] text-white border border-[#101E32] dark:border-[#EAB308]/50 rounded-xl p-5">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#CBD5E1]">Net Position</p>
          <p className={`font-display text-2xl font-bold tabular-nums mt-2 ${netPosition >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
            {formatCurrency(netPosition, reportingCurrency)}
          </p>
          <p className="text-xs text-[#94A3B8] mt-2">
            After expenses &amp; illustrative tax
          </p>
        </div>
      </div>

      {/* Compact Trend / Sparkline + Delta KPI Strip */}
      <SparklineKpiStrip items={sparklineItems} />

      {/* Main Analytics Bento Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-6 min-w-0">
          {/* 2D Column Comparison Chart */}
          <ColumnComparisonChart
            title={columnMode === 'monthly' ? 'Income vs Expenses' : 'Multi-Country Tax Estimate'}
            subtitle={
              columnMode === 'monthly'
                ? `Flat 2D monthly cash flow in ${reportingCurrency} (reference FX applied)`
                : `NG primary vs UK, CA, CN & US at equivalent gross income (${reportingCurrency})`
            }
            data={columnMode === 'monthly' ? monthlyColumns : countryColumns}
            currency={reportingCurrency}
            primaryLabel={columnMode === 'monthly' ? 'Income' : 'Estimated Tax'}
            secondaryLabel={columnMode === 'monthly' ? 'Expenses' : 'Net Take-Home'}
            modeOptions={[
              { key: 'monthly', label: 'Monthly' },
              { key: 'countries', label: 'NG vs Global' },
            ]}
            activeMode={columnMode}
            onModeChange={(k) => setColumnMode(k as ColumnMode)}
          />

          {/* 2D Line Chart with Crosshair Tooltip & Timeframe Pills */}
          <CashflowLineChart
            title="Cumulative Cashflow & Tax Accrued"
            subtitle={`Continuous trend in ${reportingCurrency} — hover anywhere for exact figures`}
            seriesByTimeframe={overviewLineSeries}
            currency={reportingCurrency}
            primaryLabel="Cumulative Net Cash"
            secondaryLabel="Cumulative Tax Accrued"
            strokeColor="#3478F6"
            secondaryColor="#10B981"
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

          {/* Horizontal 2D Ranked Bar Chart */}
          <RankedBarChart
            title="Top Expense Categories"
            subtitle="Ranked outflows with tabular alignment"
            data={rankedExpenseBars}
            currency={reportingCurrency}
          />
        </div>

        <div className="xl:col-span-4 space-y-6 min-w-0">
          {/* Financial Insight Card */}
          <div className="bg-[#2563EB]/8 dark:bg-[#3B82F6]/12 border border-[#2563EB]/20 dark:border-[#3B82F6]/25 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">Financial Insight</h2>
              <AlertCircle className="w-4 h-4 text-[var(--accent-cobalt)]" />
            </div>
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              {spendInsight}
            </p>
            {needsReviewCount > 0 ? (
              <p className="text-xs text-[#D97706] dark:text-[#FBBF24] font-medium mt-3">
                {needsReviewCount} {needsReviewCount === 1 ? 'transaction needs' : 'transactions need'} review before finalizing your tax estimate.
              </p>
            ) : (
              <p className="text-xs text-[#10B981] font-medium mt-3">
                All logged transactions are verified and ready for reporting.
              </p>
            )}
            <button
              type="button"
              onClick={onOpenAi}
              data-export-ignore="true"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-cobalt)] hover:underline transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ask Assistant to explain trends
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Next Steps Checklist */}
          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">Your Next Steps</h2>
              <span className="text-xs tabular-nums text-[var(--text-secondary)]">{completeness}%</span>
            </div>
            <div className="w-full h-1.5 bg-[var(--bg-panel-subtle)] rounded-full overflow-hidden mb-4">
              <div
                className="h-full bg-[#EAB308] rounded-full transition-all duration-300"
                style={{ width: `${completeness}%` }}
              />
            </div>
            <ul className="space-y-2.5">
              {nextSteps.map((step) => (
                <li key={step.label}>
                  <button
                    type="button"
                    onClick={step.action}
                    className="w-full flex items-center justify-between gap-3 text-left text-xs py-1.5 hover:text-[var(--accent-cobalt)] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${step.done ? 'text-[#10B981]' : 'text-[var(--border-hairline)]'}`}
                      />
                      <span className={step.done ? 'text-[var(--text-secondary)] line-through' : 'text-[var(--text-primary)] font-medium'}>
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
    </div>
  );
}
