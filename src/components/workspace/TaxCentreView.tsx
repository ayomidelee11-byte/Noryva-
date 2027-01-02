import { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  Loader2,
  Lock,
} from 'lucide-react';
import {
  JURISDICTION_LIST,
  TAX_RULES,
  type TaxCalculationResult,
} from '@/src/lib/taxEngine';
import { convertCurrency, formatCurrency } from '@/src/lib/currency';
import type { AccountMode } from '@/src/lib/countryTaxModules';
import type { WorkspaceTaxPreferences } from '@/src/lib/workspacePrefs';
import {
  TRIAL_COST_PER_TRY,
  TRIAL_TOTAL_TRIES,
  type CalendarItem,
  type CountryCode,
  type ExpenseTransaction,
  type FilingStatus,
  type IncomeTransaction,
  type TaxAssessment,
  type TaxRuleMetadata,
  type UserProfile,
} from '@/src/types';

const LazyTaxAnalysisSheet = lazy(() => import('@/src/components/TaxAnalysisSheet'));
const LazyNigeriaPhaseSuite = lazy(() => import('@/src/components/workspace/NigeriaPhaseSuite'));
const LazyWhatDoIOweWizard = lazy(() => import('@/src/components/workspace/WhatDoIOweWizard'));

interface TaxCentreViewProps {
  profile: UserProfile;
  income: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  taxEstimate: TaxCalculationResult | null;
  completeness: number;
  liveRules: TaxRuleMetadata[];
  savedAssessments: TaxAssessment[];
  isSubscribed: boolean;
  triesLeft: number;
  trialExhausted: boolean;
  taxPrefs: WorkspaceTaxPreferences;
  onChangeAccountMode: (mode: AccountMode) => void;
  onOpenGuidedSetup: () => void;
  onOpenTaxExpert: () => void;
  onAddDeadlines: (items: Array<Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onRunTaxCalculation: () => Promise<boolean>;
  onOpenPlans: () => void;
  onUpdateProfile: (patch: Partial<Pick<UserProfile, 'countryCode' | 'filingStatus' | 'defaultCurrency'>>) => Promise<void>;
  onSaveAssessment: () => Promise<void>;
  onNavigate: (tab: 'income' | 'expenses') => void;
}

const STEPS = [
  { num: 1, title: 'Profile' },
  { num: 2, title: 'Income' },
  { num: 3, title: 'Review' },
  { num: 4, title: 'Estimate' },
] as const;

export function TaxCentreView({
  profile,
  income,
  expenses,
  taxEstimate,
  completeness,
  liveRules,
  savedAssessments,
  isSubscribed,
  triesLeft,
  trialExhausted,
  taxPrefs,
  onChangeAccountMode,
  onOpenGuidedSetup,
  onOpenTaxExpert,
  onAddDeadlines,
  onRunTaxCalculation,
  onOpenPlans,
  onUpdateProfile,
  onSaveAssessment,
  onNavigate,
}: TaxCentreViewProps) {
  const [step, setStep] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [calcRan, setCalcRan] = useState(isSubscribed);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isSubscribed) {
      setCalcRan(true);
    }
  }, [isSubscribed]);

  const activeRule = profile.countryCode ? TAX_RULES[profile.countryCode] || null : null;
  const serverRuleMeta = profile.countryCode
    ? liveRules.find((r) => r.countryCode === profile.countryCode && r.status === 'active')
    : undefined;

  const needsReviewIncome = income.filter((i) => i.status === 'needs_review').length;
  const needsReviewExpenses = expenses.filter((e) => e.status === 'needs_review').length;
  const unreviewedDeductibility = expenses.filter((e) => e.deductibility === 'unreviewed').length;

  const handleRunCalculation = async () => {
    if (!activeRule || !taxEstimate) return;
    setCalculating(true);
    setSavedNotice(null);
    try {
      const ok = await onRunTaxCalculation();
      if (ok) setCalcRan(true);
    } finally {
      setCalculating(false);
    }
  };

  const handleSave = async () => {
    if (!taxEstimate) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveAssessment();
      setSavedNotice(`Saved snapshot under rule version ${taxEstimate.ruleVersion}. No free try was used.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Multi-Jurisdiction Tax Centre
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {activeRule
              ? `${activeRule.countryName} · Tax Year ${activeRule.taxYear} · Rule Version ${serverRuleMeta?.ruleVersion || activeRule.ruleVersion}`
              : 'Select your country to load local tax rules and rates'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenGuidedSetup}
            className="px-4 min-h-[40px] text-xs font-bold rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer whitespace-nowrap"
          >
            Guided setup
          </button>
          <div className="flex items-center gap-3 noryva-card rounded-3xl px-4 py-2.5">
            <div>
              <p className="text-[11px] text-[var(--text-secondary)]">Assessment Completeness</p>
              <p className="font-display text-base font-bold text-[var(--text-primary)] tabular-nums">{completeness}%</p>
            </div>
            <div className="w-24 h-2.5 bg-[var(--bg-panel-subtle)] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#111418] dark:bg-[#CCFF33] rounded-full transition-all duration-300"
                style={{ width: `${completeness}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory Disclaimer Banner */}
      <div className="noryva-card rounded-3xl px-5 py-3.5 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <AlertTriangle className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[var(--text-primary)]">Estimate only — not a government portal or legal filing.</strong>{' '}
          {activeRule
            ? `Figures below are deterministic illustrative estimates calculated from simplified schedule metadata (${serverRuleMeta?.ruleVersion || activeRule.ruleVersion}). Confirm final obligations with a qualified tax advisor.`
            : 'Choose your country first so only that country\u2019s rules, currency, and schedules are applied.'}
        </span>
      </div>

      {/* Modular Phase 1-3 Suite + Worked Examples + Individual/Business Switch */}
      <Suspense fallback={<div className="h-40 noryva-card rounded-3xl flex items-center justify-center text-xs text-[var(--text-secondary)]">Loading tax modules...</div>}>
        <LazyNigeriaPhaseSuite
          countryCode={profile.countryCode}
          accountMode={taxPrefs.accountMode}
          taxPrefs={taxPrefs}
          onChangeAccountMode={onChangeAccountMode}
          onOpenTaxExpert={onOpenTaxExpert}
        />
      </Suspense>

      {/* "What do I owe, and when?" Questionnaire */}
      <Suspense fallback={<div className="h-32 noryva-card rounded-3xl flex items-center justify-center text-xs text-[var(--text-secondary)]">Loading questionnaire...</div>}>
        <LazyWhatDoIOweWizard
          countryCode={profile.countryCode}
          accountMode={taxPrefs.accountMode}
          onAddDeadlines={onAddDeadlines}
        />
      </Suspense>

      {/* Guided 4-Step Workflow Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 noryva-card rounded-3xl p-2">
        {STEPS.map((s) => {
          const isActive = step === s.num;
          const isDone = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#CCFF33] text-[#111418] font-bold shadow-sm'
                  : isDone
                    ? 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="text-xs tabular-nums">{s.num}.</span>
              <span>{s.title}</span>
              {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399]" />}
            </button>
          );
        })}
      </div>

      {/* Step Content */}
      <div className="noryva-card rounded-3xl p-6">
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">1. Select Jurisdiction &amp; Profile</h2>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                Choose the country schedule and filing status to evaluate your illustrative tax position.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-2xl">
              <label className="block">
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Country / Jurisdiction</span>
                <select
                  value={profile.countryCode}
                  onChange={(e) => {
                    const nextCode = e.target.value as CountryCode | '';
                    onUpdateProfile({
                      countryCode: nextCode,
                      ...(nextCode && !profile.defaultCurrency && TAX_RULES[nextCode]
                        ? { defaultCurrency: TAX_RULES[nextCode].currency }
                        : {}),
                    });
                  }}
                  className="w-full h-11 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                >
                  <option value="">Select your country</option>
                  {JURISDICTION_LIST.map((j) => (
                    <option key={j.countryCode} value={j.countryCode}>
                      {j.countryName} ({j.countryCode}) — {j.currency}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Filing Status</span>
                <select
                  value={profile.filingStatus}
                  onChange={(e) => onUpdateProfile({ filingStatus: e.target.value as FilingStatus })}
                  className="w-full h-11 px-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                >
                  <option value="single">Individual / Single</option>
                  <option value="married_joint">Married / Joint Filing</option>
                  <option value="sole_proprietor">Sole Proprietor / Freelancer</option>
                  <option value="company">Registered Company (MSME)</option>
                </select>
              </label>
            </div>

            {activeRule && taxEstimate ? (
              <div className="rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-4 text-xs text-[var(--text-secondary)] space-y-1.5 max-w-2xl">
                <p className="font-semibold text-[var(--text-primary)]">Active Rule Metadata</p>
                <p>Reference Schedule: {activeRule.authorityName}</p>
                <p>Rule Version: {serverRuleMeta?.ruleVersion || activeRule.ruleVersion} · Effective {serverRuleMeta?.effectiveDate || activeRule.effectiveDate}</p>
                <p className="tabular-nums">Standard Allowance Applied: {formatCurrency(taxEstimate.standardAllowance, taxEstimate.currency)}</p>
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] p-4 text-xs text-[var(--text-secondary)] max-w-2xl">
                <p className="font-semibold text-[var(--text-primary)]">Select your country to continue</p>
                <p className="mt-1">No country is preselected. Pick your jurisdiction above to see only its currency, tax authority, allowances, and rates.</p>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">2. Declared Income Summary</h2>
                <p className="text-sm text-[var(--text-secondary)] mt-1">
                  {taxEstimate
                    ? `Income is automatically aggregated and converted into ${taxEstimate.currency} using reference FX rates.`
                    : 'Select your country on Step 1 to aggregate income in your local currency.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('income')}
                className="text-xs font-semibold text-[var(--text-primary)] underline underline-offset-4 hover:opacity-75 cursor-pointer"
              >
                Manage Income Ledger
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <p className="text-xs text-[var(--text-secondary)]">Total Income Entries</p>
                <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums mt-1">{income.length}</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <p className="text-xs text-[var(--text-secondary)]">
                  {taxEstimate ? `Declared Income (${taxEstimate.currency})` : 'Declared Income'}
                </p>
                <p className="font-display text-2xl font-bold text-[#10B981] tabular-nums mt-1">
                  {taxEstimate ? formatCurrency(taxEstimate.declaredIncome, taxEstimate.currency) : '—'}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <p className="text-xs text-[var(--text-secondary)]">Entries Needing Review</p>
                <p className={`font-display text-2xl font-bold tabular-nums mt-1 ${needsReviewIncome > 0 ? 'text-[#D97706] dark:text-[#FBBF24]' : 'text-[#10B981]'}`}>
                  {needsReviewIncome}
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">3. Review Expenses &amp; Adjustments</h2>
                <p className="text-sm text-[var(--text-secondary)] mt-1">
                  Only expenses explicitly marked as potentially deductible enter the eligible adjustments pool.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="text-xs font-semibold text-[var(--text-primary)] underline underline-offset-4 hover:opacity-75 cursor-pointer"
              >
                Review Expenses
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <p className="text-xs text-[var(--text-secondary)]">Eligible Adjustments</p>
                <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums mt-1">
                  {taxEstimate ? formatCurrency(taxEstimate.eligibleAdjustments, taxEstimate.currency) : '—'}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <p className="text-xs text-[var(--text-secondary)]">Unreviewed Deductibility</p>
                <p className={`font-display text-2xl font-bold tabular-nums mt-1 ${unreviewedDeductibility > 0 ? 'text-[#D97706] dark:text-[#FBBF24]' : 'text-[#10B981]'}`}>
                  {unreviewedDeductibility}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                <p className="text-xs text-[var(--text-secondary)]">Flagged Expenses</p>
                <p className={`font-display text-2xl font-bold tabular-nums mt-1 ${needsReviewExpenses > 0 ? 'text-[#D97706] dark:text-[#FBBF24]' : 'text-[#10B981]'}`}>
                  {needsReviewExpenses}
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            {!activeRule || !taxEstimate ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-center space-y-3">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Select your country first
                </h2>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                  Choose your country before running a tax calculation. No free try is used until a calculation succeeds.
                </p>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-full bg-[#CCFF33] hover:brightness-95 text-[#111418] cursor-pointer"
                >
                  Choose country on Step 1
                </button>
              </div>
            ) : (
              <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">4. Illustrative Tax Estimate Breakdown</h2>
                <p className="text-sm text-[var(--text-secondary)] mt-1">
                  {taxEstimate.countryName} · {taxEstimate.taxYear} · Rule Version {taxEstimate.ruleVersion}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {!trialExhausted && (isSubscribed || calcRan) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#111418] bg-[#CCFF33] hover:brightness-95 disabled:opacity-60 rounded-full cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookmarkCheck className="w-4 h-4" />}
                    Save Estimate Snapshot
                  </button>
                )}
                {!trialExhausted && !isSubscribed && calcRan && (
                  <button
                    type="button"
                    disabled={calculating}
                    onClick={handleRunCalculation}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] bg-[var(--bg-panel-subtle)] hover:opacity-85 border border-[var(--border-hairline)] disabled:opacity-60 rounded-full cursor-pointer"
                  >
                    {calculating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-3.5 h-3.5" />}
                    Recalculate (1 try · {TRIAL_COST_PER_TRY} pts)
                  </button>
                )}
              </div>
            </div>

            {savedNotice && (
              <div className="p-3 text-xs font-medium text-[#047857] dark:text-[#6EE7B7] bg-[#10B981]/12 border border-[#10B981]/30 rounded-lg">
                {savedNotice}
              </div>
            )}

            {trialExhausted ? (
              <div className="p-6 rounded-2xl bg-[var(--accent-danger)]/8 border border-[var(--accent-danger)]/25 text-center space-y-3">
                <div className="w-10 h-10 rounded-full bg-[var(--accent-danger)]/12 text-[var(--accent-danger)] mx-auto flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <p className="font-display text-base font-bold text-[var(--text-primary)]">
                  You&apos;ve used your 3 free tries. Choose a plan to continue.
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                  Your saved assessment snapshots remain viewable below anytime. Upgrade to run new tax calculations, use AI insights, and export reports.
                </p>
                <button
                  type="button"
                  onClick={onOpenPlans}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold rounded-full bg-[#CCFF33] hover:brightness-95 text-[#111418] cursor-pointer"
                >
                  View plans
                </button>
              </div>
            ) : !isSubscribed && !calcRan ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-center space-y-3">
                <div className="w-10 h-10 rounded-full bg-[#CCFF33] text-[#111418] mx-auto flex items-center justify-center">
                  <Calculator className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Ready to calculate your tax estimate
                </h3>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                  Running a completed tax calculation uses <strong>1 free try ({TRIAL_COST_PER_TRY} points)</strong>. You have{' '}
                  <strong>
                    {triesLeft} of {TRIAL_TOTAL_TRIES} free {triesLeft === 1 ? 'try' : 'tries'} left
                  </strong>
                  . Viewing pages, saving records, and failed calculations never use points.
                </p>
                <button
                  type="button"
                  disabled={calculating || !activeRule}
                  onClick={handleRunCalculation}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold rounded-full bg-[#CCFF33] hover:brightness-95 disabled:opacity-60 text-[#111418] cursor-pointer"
                >
                  {calculating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
                  {calculating ? 'Calculating...' : `Run Tax Calculation (1 free try · ${TRIAL_COST_PER_TRY} pts)`}
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--text-secondary)]">Declared Income</p>
                    <p className="font-display text-xl font-bold text-[var(--text-primary)] tabular-nums mt-1">
                      {formatCurrency(taxEstimate.declaredIncome, taxEstimate.currency)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--text-secondary)]">Eligible Adjustments</p>
                    <p className="font-display text-xl font-bold text-[#059669] dark:text-[#34D399] tabular-nums mt-1">
                      -{formatCurrency(taxEstimate.eligibleAdjustments, taxEstimate.currency)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
                    <p className="text-xs text-[var(--text-secondary)]">Taxable Basis</p>
                    <p className="font-display text-xl font-bold text-[var(--text-primary)] tabular-nums mt-1">
                      {formatCurrency(taxEstimate.taxableBasis, taxEstimate.currency)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#CCFF33] text-[#111418]">
                    <p className="text-xs font-semibold text-[#111418]/75">Estimated Tax ({taxEstimate.effectiveRate.toFixed(1)}%)</p>
                    <p className="font-display text-xl font-extrabold text-[#111418] tabular-nums mt-1">
                      {formatCurrency(taxEstimate.estimatedTax, taxEstimate.currency)}
                    </p>
                  </div>
                </div>

                {taxEstimate.bandBreakdown.length > 0 && (
                  <div className="border border-[var(--border-hairline)] rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[440px] text-sm">
                      <thead className="bg-[var(--bg-panel-subtle)] text-xs text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                        <tr>
                          <th className="py-2.5 px-4 text-left font-medium">Schedule Band</th>
                          <th className="py-2.5 px-4 text-right font-medium">Amount in Band</th>
                          <th className="py-2.5 px-4 text-right font-medium">Rate</th>
                          <th className="py-2.5 px-4 text-right font-medium">Illustrative Tax</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {taxEstimate.bandBreakdown.map((band) => (
                          <tr key={band.label}>
                            <td className="py-2.5 px-4 text-[var(--text-primary)]">{band.label}</td>
                            <td className="py-2.5 px-4 text-right tabular-nums text-[var(--text-primary)]">
                              {formatCurrency(band.taxableAmount, taxEstimate.currency)}
                            </td>
                            <td className="py-2.5 px-4 text-right tabular-nums text-[var(--text-secondary)]">
                              {(band.rate * 100).toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-4 text-right tabular-nums font-medium text-[var(--accent-danger)]">
                              {formatCurrency(band.tax, taxEstimate.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <ul className="text-xs text-[var(--text-secondary)] space-y-1">
                  {taxEstimate.notes.map((note) => (
                    <li key={note}>· {note}</li>
                  ))}
                </ul>
              </>
            )}
              </>
            )}
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between mt-8 pt-5 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] disabled:opacity-40 rounded-full cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(4, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-bold text-[#111418] bg-[#CCFF33] hover:brightness-95 rounded-full cursor-pointer"
            >
              Next: {STEPS[step].title}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <span className="text-xs text-[var(--text-secondary)]">
              {taxEstimate ? `Rule ${taxEstimate.ruleVersion}` : 'No country selected'}
            </span>
          )}
        </div>
      </div>

      {/* Saved Snapshots History */}
      {savedAssessments.length > 0 && (
        <div className="noryva-card rounded-3xl p-6">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)] mb-4">Saved Assessment Snapshots</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                <tr>
                  <th className="py-2 pr-4 text-left font-medium">Jurisdiction</th>
                  <th className="py-2 pr-4 text-left font-medium">Rule Version</th>
                  <th className="py-2 pr-4 text-right font-medium">Taxable Basis</th>
                  <th className="py-2 pr-4 text-right font-medium">Est. Tax</th>
                  <th className="py-2 text-right font-medium">Completeness</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {savedAssessments.map((snap) => (
                  <tr key={snap.id}>
                    <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">{snap.countryCode} · {snap.taxYear}</td>
                    <td className="py-2.5 pr-4 tabular-nums text-[var(--text-secondary)]">{snap.ruleVersion}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[var(--text-primary)]">{formatCurrency(snap.taxableBasis, snap.currency)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-[var(--text-primary)] font-semibold">{formatCurrency(snap.estimatedTax, snap.currency)}</td>
                    <td className="py-2.5 text-right tabular-nums text-[#059669] dark:text-[#34D399]">{snap.completeness}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Embedded Interactive Excel-Style Tax Analysis Grid */}
      {trialExhausted ? (
        <div className="noryva-card rounded-3xl p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            You&apos;ve used your 3 free tries. Choose a plan to continue.
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            The interactive Tax Analysis spreadsheet and exports unlock again with any paid plan.
          </p>
          <button
            type="button"
            onClick={onOpenPlans}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-full bg-[#CCFF33] hover:brightness-95 text-[#111418] cursor-pointer"
          >
            View plans
          </button>
        </div>
      ) : !isSubscribed && !calcRan ? (
        <div className="noryva-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Tax Analysis Spreadsheet
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {activeRule
                ? `Run a tax calculation on Step 4 (uses 1 free try · ${TRIAL_COST_PER_TRY} pts) to unlock the live spreadsheet for this session.`
                : 'Select your country on Step 1 first to unlock the spreadsheet.'}
            </p>
          </div>
          <button
            type="button"
            disabled={calculating || !activeRule}
            onClick={() => {
              setStep(4);
              handleRunCalculation();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-full bg-[#CCFF33] hover:brightness-95 disabled:opacity-60 text-[#111418] shrink-0 cursor-pointer"
          >
            {calculating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-3.5 h-3.5" />}
            Run Tax Calculation
          </button>
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="h-64 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
              Loading Tax Analysis Spreadsheet...
            </div>
          }
        >
          <LazyTaxAnalysisSheet
            compactHeader
            complianceScore={completeness}
            initialCountry={profile.countryCode || null}
            initialCurrency={taxEstimate?.currency || profile.defaultCurrency || undefined}
            initialRows={
              income.length > 0 && taxEstimate
                ? income.slice(0, 12).map((inc) => ({
                    id: inc.id,
                    label: inc.source,
                    income: Math.round(convertCurrency(inc.amount, inc.currency, taxEstimate.currency) * 100) / 100,
                    deduction: 0,
                    taxRate: Number(taxEstimate.effectiveRate.toFixed(1)) || 20,
                  }))
                : undefined
            }
          />
        </Suspense>
      )}
    </div>
  );
}
