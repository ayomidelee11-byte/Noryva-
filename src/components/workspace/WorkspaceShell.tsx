import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Coins,
  Globe2,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PlayCircle,
  X,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { OverviewView } from '@/src/components/workspace/OverviewView';
import { TransactionsView } from '@/src/components/workspace/TransactionsView';
import { TaxCentreView } from '@/src/components/workspace/TaxCentreView';
import { ReportsCalendarView, type PriorityTicketItem } from '@/src/components/workspace/ReportsCalendarView';
import { SubscriptionModal } from '@/src/components/workspace/SubscriptionModal';
import {
  UpgradePromptModal,
  type UpgradePromptState,
} from '@/src/components/workspace/UpgradePromptModal';
import { convertCurrency, formatDateShort } from '@/src/lib/currency';
import { calculateTaxEstimate, computeAssessmentCompleteness, TAX_RULES } from '@/src/lib/taxEngine';
import {
  exportAnnualTaxReportPdf,
  exportDashboardPng,
  exportQuarterlyTaxReportPdf,
  exportSummaryPdf,
  exportTransactionsCsv,
} from '@/src/lib/exports';
import {
  addCalendarItemDoc,
  addExpenseDoc,
  addIncomeDoc,
  deleteCalendarItemDoc,
  deleteExpenseDoc,
  deleteIncomeDoc,
  fetchTaxRulesFromSupabase,
  isInsideIframe,
  loadWorkspaceData,
  logExportEventDoc,
  saveAiMessageDoc,
  saveTaxAssessmentDoc,
  seedSampleFinancialWorkspace,
  spendCreditsDoc,
  supabase,
  toggleCalendarItemDoc,
  updateExpenseDoc,
  updateIncomeDoc,
  updateUserProfile,
} from '@/src/lib/supabase';
import {
  checkPaystackPaymentStatus,
  initializePaystackCheckout,
} from '@/src/lib/paystack';
import { isSubscriptionActive } from '@/src/lib/planLimits';
import {
  CREDIT_COSTS,
  PLAN_PRICING,
  type AiConversationMessage,
  type CalendarItem,
  type CreditLedgerEntry,
  type CreditWallet,
  type CurrencyCode,
  type ExpenseTransaction,
  type ExportEvent,
  type IncomeTransaction,
  type PlanCadence,
  type SubscriptionRecord,
  type TaxAssessment,
  type TaxRuleMetadata,
  type UserProfile,
} from '@/src/types';

const LazyAiAssistantDrawer = lazy(() => import('@/src/components/workspace/AiAssistantDrawer'));
const LazyDemoWalkthroughModal = lazy(() => import('@/src/components/demo/DemoWalkthroughModal'));

type WorkspaceTab = 'overview' | 'income' | 'expenses' | 'tax' | 'reports';

interface WorkspaceShellProps {
  profile: UserProfile;
  wallet: CreditWallet;
  subscription: SubscriptionRecord | null;
  pendingPlan: PlanCadence | null;
  onClearPendingPlan: () => void;
  onProfileChange: (next: UserProfile) => void;
  onWalletChange: (next: CreditWallet) => void;
  onSubscriptionChange: (next: SubscriptionRecord) => void;
  onSignOut: () => void;
  onGoHome: () => void;
  onGoHelp: () => void;
}

const AVATAR_FALLBACK = '/src/assets/images/avatar_profile_maya.webp';

export function WorkspaceShell({
  profile,
  wallet,
  subscription,
  pendingPlan,
  onClearPendingPlan,
  onProfileChange,
  onWalletChange,
  onSubscriptionChange,
  onSignOut,
  onGoHome,
  onGoHelp,
}: WorkspaceShellProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<'CSV' | 'PDF' | 'PNG' | 'QUARTERLY' | 'ANNUAL' | null>(null);
  const [supportTickets, setSupportTickets] = useState<PriorityTicketItem[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(Boolean(pendingPlan));
  const [upgradeTargetPlan, setUpgradeTargetPlan] = useState<PlanCadence | null>(pendingPlan);
  const [upgradePrompt, setUpgradePrompt] = useState<UpgradePromptState | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [income, setIncome] = useState<IncomeTransaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseTransaction[]>([]);
  const [calendarItems, setCalendarItems] = useState<CalendarItem[]>([]);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerEntry[]>([]);
  const [savedAssessments, setSavedAssessments] = useState<TaxAssessment[]>([]);
  const [aiMessages, setAiMessages] = useState<AiConversationMessage[]>([]);
  const [exportEvents, setExportEvents] = useState<ExportEvent[]>([]);
  const [liveRules, setLiveRules] = useState<TaxRuleMetadata[]>([]);

  const dashboardRef = useRef<HTMLDivElement>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3500);
  };

  // Load workspace records + live rule catalog
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      try {
        const [data, supaRules] = await Promise.all([
          loadWorkspaceData(profile.uid),
          fetchTaxRulesFromSupabase().catch(() => []),
        ]);
        if (!active) return;
        setIncome(data.income);
        setExpenses(data.expenses);
        setCalendarItems(data.calendarItems);
        setCreditLedger(data.creditLedger);
        setSavedAssessments(data.taxAssessments);
        setAiMessages(data.aiMessages);
        setExportEvents(data.exports);
        if (supaRules.length > 0) {
          setLiveRules(supaRules);
        } else {
          fetch('/api/tax-rules')
            .then((r) => (r.ok ? r.json() : { rules: [] }))
            .then((json) => {
              if (active && Array.isArray(json.rules)) setLiveRules(json.rules);
            })
            .catch(() => {});
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  // Sync user status with server admin overview
  useEffect(() => {
    fetch('/api/audit/sync-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: profile.uid,
        email: profile.email,
        displayName: profile.displayName,
        countryCode: profile.countryCode,
        defaultCurrency: profile.defaultCurrency,
        planStatus: isSubscriptionActive(subscription) ? 'active' : 'trial',
        planCadence: isSubscriptionActive(subscription) && subscription ? subscription.planCadence : null,
        creditsRemaining: wallet.balance,
        pointsConsumed: wallet.totalSpent,
      }),
    }).catch(() => undefined);
  }, [profile, subscription, wallet.balance, wallet.totalSpent]);

  useEffect(() => {
    if (pendingPlan) {
      setUpgradeTargetPlan(pendingPlan);
      setSubModalOpen(true);
    }
  }, [pendingPlan]);

  // Read-only status polling after returning from Paystack checkout (webhook activates plans)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') !== 'verify') return;
    const reference = params.get('reference') || '';
    if (!reference) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 8;
    showToast('Confirming your payment with Paystack...');

    const poll = async () => {
      while (!cancelled && attempts < maxAttempts) {
        attempts += 1;
        try {
          const result = await checkPaystackPaymentStatus(reference);
          if (cancelled) return;
          if (result.subscription) {
            onSubscriptionChange(result.subscription);
          }
          if (result.paymentStatus === 'verified') {
            window.history.replaceState({}, '', '/workspace');
            showToast('Payment verified! Your plan is now active.');
            return;
          }
          if (result.paymentStatus === 'failed') {
            window.history.replaceState({}, '', '/workspace');
            showToast('Payment verification failed. No plan was activated.');
            return;
          }
        } catch {
          // Retry briefly while webhook settles
        }
        await new Promise((r) => window.setTimeout(r, 2000));
      }
      if (!cancelled) {
        window.history.replaceState({}, '', '/workspace');
        showToast('Still waiting for Paystack webhook confirmation. Please refresh shortly.');
      }
    };
    poll();
    return () => {
      cancelled = true;
    };
  }, [onSubscriptionChange]);

  const isSubscribed = isSubscriptionActive(subscription);

  // Tax calculations in jurisdiction currency
  const activeRule = TAX_RULES[profile.countryCode] || TAX_RULES.US;
  const serverRuleMeta = liveRules.find((r) => r.countryCode === profile.countryCode && r.status === 'active');

  const taxEstimate = useMemo(() => {
    const declaredIncome = income.reduce(
      (sum, i) => sum + convertCurrency(i.amount, i.currency, activeRule.currency),
      0
    );
    const eligibleAdjustments = expenses
      .filter((e) => e.deductibility === 'deductible')
      .reduce((sum, e) => sum + convertCurrency(e.amount, e.currency, activeRule.currency), 0);
    return calculateTaxEstimate({
      countryCode: profile.countryCode,
      filingStatus: profile.filingStatus,
      declaredIncome,
      eligibleAdjustments,
      overrideRuleVersion: serverRuleMeta?.ruleVersion,
    });
  }, [income, expenses, profile.countryCode, profile.filingStatus, activeRule.currency, serverRuleMeta?.ruleVersion]);

  const completeness = useMemo(() => {
    const needsReviewCount =
      income.filter((i) => i.status === 'needs_review').length +
      expenses.filter((e) => e.status === 'needs_review').length;
    const hasReviewedDeductibility = expenses.some((e) => e.deductibility !== 'unreviewed');
    return computeAssessmentCompleteness({
      hasProfile: Boolean(profile.countryCode && profile.filingStatus),
      incomeCount: income.length,
      expenseCount: expenses.length,
      needsReviewCount,
      hasReviewedDeductibility,
    });
  }, [profile.countryCode, profile.filingStatus, income, expenses]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    } catch {
      // Unauthenticated requests fail closed server-side
    }
    return headers;
  };

  const checkServerEntitlement = async (feature: string, countryCode?: string): Promise<boolean> => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/entitlements/check', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: profile.uid, feature, countryCode }),
      });
      if (res.ok) return true;
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 && data.code === 'UPGRADE_REQUIRED') {
        const reqPlan: PlanCadence =
          data.requiredPlan === 'weekly' ||
          data.requiredPlan === 'monthly' ||
          data.requiredPlan === 'quarterly' ||
          data.requiredPlan === 'yearly'
            ? data.requiredPlan
            : 'monthly';
        setUpgradePrompt({
          featureLabel: data.featureLabel || 'this feature',
          message: data.error || 'Upgrade your plan to unlock this feature.',
          requiredPlan: reqPlan,
        });
        return false;
      }
      return true;
    } catch {
      return true;
    }
  };

  const chargeCreditsIfNeeded = async (
    feature: 'ai_assistant' | 'tax_estimate' | 'export_pdf' | 'export_png',
    reason: string
  ): Promise<boolean> => {
    if (isSubscribed) return true;
    const cost = CREDIT_COSTS[feature];
    if (wallet.balance < cost) {
      setUpgradePrompt({
        featureLabel: reason,
        message: 'Your 60 free trial points have been used. Choose a plan to keep using Noryva.',
        requiredPlan: 'weekly',
      });
      return false;
    }
    const { wallet: nextWallet, entry } = await spendCreditsDoc(profile.uid, wallet, cost, feature, reason);
    onWalletChange(nextWallet);
    setCreditLedger((prev) => [entry, ...prev]);
    return true;
  };

  const recordExport = async (format: 'CSV' | 'PDF' | 'PNG', scope: string, recordCount: number) => {
    const ev = await logExportEventDoc(profile.uid, { format, scope, recordCount });
    setExportEvents((prev) => [ev, ...prev]);
    fetch('/api/audit/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'export',
        userId: profile.uid,
        detail: `${scope} (${recordCount} records)`,
        meta: format,
      }),
    }).catch(() => undefined);
  };

  const handleExportCsv = async () => {
    const serverAllowed = await checkServerEntitlement('export_csv');
    if (!serverAllowed) return;
    setExportBusy('CSV');
    try {
      const count = exportTransactionsCsv({ income, expenses });
      await recordExport('CSV', 'Full Ledger', count);
      showToast(`CSV exported (${count} records).`);
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportPng = async () => {
    if (!dashboardRef.current) return;
    const serverAllowed = await checkServerEntitlement('export_png');
    if (!serverAllowed) return;
    const allowed = await chargeCreditsIfNeeded('export_png', 'Dashboard PNG snapshot export');
    if (!allowed) return;
    setExportBusy('PNG');
    try {
      await exportDashboardPng({ targetElement: dashboardRef.current });
      await recordExport('PNG', 'Overview Snapshot', income.length + expenses.length);
      showToast('Dashboard PNG downloaded.');
    } catch {
      showToast('Could not capture PNG snapshot.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportPdf = async () => {
    const serverAllowed = await checkServerEntitlement('export_pdf');
    if (!serverAllowed) return;
    const allowed = await chargeCreditsIfNeeded('export_pdf', 'Summary PDF report export');
    if (!allowed) return;
    setExportBusy('PDF');
    try {
      const rc = profile.defaultCurrency;
      const totalIncome = income.reduce((s, i) => s + convertCurrency(i.amount, i.currency, rc), 0);
      const totalExpenses = expenses.reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);
      const estTax = convertCurrency(taxEstimate.estimatedTax, taxEstimate.currency, rc);
      await exportSummaryPdf({
        targetElement: activeTab === 'overview' ? dashboardRef.current : null,
        displayName: profile.displayName,
        countryName: taxEstimate.countryName,
        ruleVersion: taxEstimate.ruleVersion,
        taxYear: taxEstimate.taxYear,
        currency: rc,
        totalIncome,
        totalExpenses,
        estimatedTax: estTax,
        netPosition: totalIncome - totalExpenses - estTax,
        effectiveRate: taxEstimate.effectiveRate,
        recordCount: income.length + expenses.length,
        assumptions: taxEstimate.notes,
      });
      await recordExport('PDF', 'Financial Summary Report', income.length + expenses.length);
      showToast('PDF summary report downloaded.');
    } catch {
      showToast('Could not generate PDF report.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportQuarterlyReport = async (year: number, quarter: 1 | 2 | 3 | 4) => {
    const serverAllowed = await checkServerEntitlement('quarterly_report');
    if (!serverAllowed) return;
    setExportBusy('QUARTERLY');
    try {
      const rc = profile.defaultCurrency;
      const startMonth = (quarter - 1) * 3 + 1;
      const endMonth = startMonth + 2;
      const inQuarter = (dateStr: string) => {
        const y = Number(dateStr.slice(0, 4));
        const m = Number(dateStr.slice(5, 7));
        return y === year && m >= startMonth && m <= endMonth;
      };
      const qInc = income.filter((i) => inQuarter(i.date));
      const qExp = expenses.filter((e) => inQuarter(e.date));
      const incomeTotal = qInc.reduce((s, i) => s + convertCurrency(i.amount, i.currency, rc), 0);
      const expenseTotal = qExp.reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);
      const deductibleTotal = qExp
        .filter((e) => e.deductibility === 'deductible')
        .reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);

      const estAnnual = calculateTaxEstimate({
        countryCode: profile.countryCode,
        filingStatus: profile.filingStatus,
        declaredIncome: convertCurrency(incomeTotal * 4, rc, activeRule.currency),
        eligibleAdjustments: convertCurrency(deductibleTotal * 4, rc, activeRule.currency),
        overrideRuleVersion: serverRuleMeta?.ruleVersion,
      });
      const estimatedTax = convertCurrency(estAnnual.estimatedTax / 4, estAnnual.currency, rc);
      const taxableBasis = Math.max(0, incomeTotal - deductibleTotal - convertCurrency(estAnnual.standardAllowance / 4, estAnnual.currency, rc));

      const catTotals = new Map<string, number>();
      for (const x of [...qInc, ...qExp]) {
        catTotals.set(x.category, (catTotals.get(x.category) || 0) + convertCurrency(x.amount, x.currency, rc));
      }
      const topCategories = Array.from(catTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([label, amount]) => ({ label, amount }));

      await exportQuarterlyTaxReportPdf({
        displayName: profile.displayName,
        countryName: activeRule.countryName,
        ruleVersion: serverRuleMeta?.ruleVersion || activeRule.ruleVersion,
        taxYear: year,
        quarter,
        currency: rc,
        incomeTotal,
        expenseTotal,
        deductibleTotal,
        taxableBasis,
        estimatedTax,
        effectiveRate: incomeTotal > 0 ? (estimatedTax / incomeTotal) * 100 : 0,
        recordCount: qInc.length + qExp.length,
        topCategories,
        notes: activeRule.notes,
      });
      await recordExport('PDF', `Q${quarter} ${year} Tax Summary`, qInc.length + qExp.length);
      showToast(`Q${quarter} ${year} tax summary PDF downloaded.`);
    } catch {
      showToast('Could not generate quarterly tax report.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportAnnualReport = async (year: number) => {
    const serverAllowed = await checkServerEntitlement('annual_report');
    if (!serverAllowed) return;
    setExportBusy('ANNUAL');
    try {
      const rc = profile.defaultCurrency;
      const inYear = (dateStr: string) => Number(dateStr.slice(0, 4)) === year;
      const yInc = income.filter((i) => inYear(i.date));
      const yExp = expenses.filter((e) => inYear(e.date));
      const totalIncome = yInc.reduce((s, i) => s + convertCurrency(i.amount, i.currency, rc), 0);
      const totalExpenses = yExp.reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);
      const deductibleTotal = yExp
        .filter((e) => e.deductibility === 'deductible')
        .reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);

      const estAnnual = calculateTaxEstimate({
        countryCode: profile.countryCode,
        filingStatus: profile.filingStatus,
        declaredIncome: convertCurrency(totalIncome, rc, activeRule.currency),
        eligibleAdjustments: convertCurrency(deductibleTotal, rc, activeRule.currency),
        overrideRuleVersion: serverRuleMeta?.ruleVersion,
      });
      const estimatedTax = convertCurrency(estAnnual.estimatedTax, estAnnual.currency, rc);
      const taxableBasis = convertCurrency(estAnnual.taxableBasis, estAnnual.currency, rc);

      const quarters = ([1, 2, 3, 4] as const).map((q) => {
        const sm = (q - 1) * 3 + 1;
        const em = sm + 2;
        const inQ = (d: string) => {
          const m = Number(d.slice(5, 7));
          return m >= sm && m <= em;
        };
        const qi = yInc.filter((i) => inQ(i.date)).reduce((s, i) => s + convertCurrency(i.amount, i.currency, rc), 0);
        const qe = yExp.filter((e) => inQ(e.date)).reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);
        const qTax = totalIncome > 0 ? estimatedTax * (qi / totalIncome) : 0;
        return {
          quarter: `Q${q} ${year}`,
          income: qi,
          expenses: qe,
          estimatedTax: qTax,
          net: qi - qe - qTax,
        };
      });

      const catTotals = new Map<string, number>();
      for (const x of [...yInc, ...yExp]) {
        catTotals.set(x.category, (catTotals.get(x.category) || 0) + convertCurrency(x.amount, x.currency, rc));
      }
      const topCategories = Array.from(catTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([label, amount]) => ({ label, amount }));

      await exportAnnualTaxReportPdf({
        displayName: profile.displayName,
        countryName: activeRule.countryName,
        ruleVersion: serverRuleMeta?.ruleVersion || activeRule.ruleVersion,
        taxYear: year,
        currency: rc,
        totalIncome,
        totalExpenses,
        deductibleTotal,
        taxableBasis,
        estimatedTax,
        effectiveRate: estAnnual.effectiveRate,
        recordCount: yInc.length + yExp.length,
        quarters,
        topCategories,
        notes: activeRule.notes,
      });
      await recordExport('PDF', `${year} Annual Tax Report`, yInc.length + yExp.length);
      showToast(`${year} annual tax report PDF downloaded.`);
    } catch {
      showToast('Could not generate annual tax report.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleSubmitSupportTicket = async (payload: {
    subject: string;
    category: 'Tax Calculation' | 'Reports & Exports' | 'Billing & Plan' | 'Account & Security' | 'General';
    message: string;
  }): Promise<boolean> => {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/support/tickets', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId: profile.uid,
        email: profile.email,
        ...payload,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 403 && data.code === 'UPGRADE_REQUIRED') {
        setUpgradePrompt({
          featureLabel: data.featureLabel || 'Priority support',
          message: data.error || 'Priority support is included on the Yearly plan.',
          requiredPlan: 'yearly',
        });
        return false;
      }
      throw new Error(data.error || 'Could not submit priority support request.');
    }
    if (data.ticket) {
      setSupportTickets((prev) => [data.ticket as PriorityTicketItem, ...prev]);
      showToast(`Priority ticket ${data.ticket.id} created (under 4h SLA).`);
    }
    return true;
  };

  const handleUpdateProfile = async (
    patch: Partial<Pick<UserProfile, 'countryCode' | 'defaultCurrency' | 'filingStatus'>>
  ) => {
    if (patch.countryCode && patch.countryCode !== profile.countryCode && patch.countryCode !== 'NG') {
      const allowed = await checkServerEntitlement(`country:${patch.countryCode}`, patch.countryCode);
      if (!allowed) return;
    }
    await updateUserProfile(profile.uid, patch);
    onProfileChange({ ...profile, ...patch });
  };

  const handleLoadSampleData = async () => {
    await seedSampleFinancialWorkspace(profile.uid, profile.defaultCurrency, profile.countryCode);
    const refreshed = await loadWorkspaceData(profile.uid);
    setIncome(refreshed.income);
    setExpenses(refreshed.expenses);
    setCalendarItems(refreshed.calendarItems);
    showToast('Sample financial ledger loaded.');
  };

  const handleSaveAssessment = async () => {
    const allowed = await chargeCreditsIfNeeded('tax_estimate', `Saved tax snapshot (${taxEstimate.ruleVersion})`);
    if (!allowed) return;
    const saved = await saveTaxAssessmentDoc(profile.uid, {
      countryCode: taxEstimate.countryCode,
      taxYear: taxEstimate.taxYear,
      ruleVersion: taxEstimate.ruleVersion,
      filingStatus: taxEstimate.filingStatus,
      currency: taxEstimate.currency,
      declaredIncome: taxEstimate.declaredIncome,
      eligibleAdjustments: taxEstimate.eligibleAdjustments,
      taxableBasis: taxEstimate.taxableBasis,
      estimatedTax: taxEstimate.estimatedTax,
      effectiveRate: taxEstimate.effectiveRate,
      completeness,
    });
    setSavedAssessments((prev) => [saved, ...prev]);
    showToast(`Assessment saved (${taxEstimate.ruleVersion}).`);
  };

  const handleSendAiQuestion = async (question: string) => {
    if (!isSubscribed && wallet.balance < CREDIT_COSTS.ai_assistant) {
      setAiOpen(false);
      setUpgradePrompt({
        featureLabel: 'AI assistant questions',
        message: 'Your 60 free trial points have been used. Choose a plan to keep asking questions.',
        requiredPlan: 'weekly',
      });
      return;
    }

    const rc = profile.defaultCurrency;
    const totalIncome = income.reduce((s, i) => s + convertCurrency(i.amount, i.currency, rc), 0);
    const totalExpenses = expenses.reduce((s, e) => s + convertCurrency(e.amount, e.currency, rc), 0);
    const estTax = convertCurrency(taxEstimate.estimatedTax, taxEstimate.currency, rc);
    const needsReviewCount =
      income.filter((i) => i.status === 'needs_review').length +
      expenses.filter((e) => e.status === 'needs_review').length;

    const topCats = (arr: Array<{ category: string; amount: number; currency: CurrencyCode }>) => {
      const m = new Map<string, number>();
      for (const x of arr) {
        m.set(x.category, (m.get(x.category) || 0) + convertCurrency(x.amount, x.currency, rc));
      }
      return Array.from(m.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${Math.round(v)} ${rc}`)
        .join(', ');
    };

    const headers = await getAuthHeaders();
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId: profile.uid,
        question,
        history: aiMessages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        context: {
          countryCode: taxEstimate.countryCode,
          countryName: taxEstimate.countryName,
          taxYear: taxEstimate.taxYear,
          ruleVersion: taxEstimate.ruleVersion,
          currency: rc,
          recordsUsedCount: income.length + expenses.length,
          summary: {
            totalIncome: Math.round(totalIncome * 100) / 100,
            totalExpenses: Math.round(totalExpenses * 100) / 100,
            netPosition: Math.round((totalIncome - totalExpenses - estTax) * 100) / 100,
            needsReviewCount,
            declaredIncome: Math.round(convertCurrency(taxEstimate.declaredIncome, taxEstimate.currency, rc) * 100) / 100,
            eligibleAdjustments: Math.round(convertCurrency(taxEstimate.eligibleAdjustments, taxEstimate.currency, rc) * 100) / 100,
            taxableBasis: Math.round(convertCurrency(taxEstimate.taxableBasis, taxEstimate.currency, rc) * 100) / 100,
            estimatedTax: Math.round(estTax * 100) / 100,
            effectiveRate: Math.round(taxEstimate.effectiveRate * 100) / 100,
            topIncomeCategories: topCats(income),
            topExpenseCategories: topCats(expenses),
          },
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 429 && data.code === 'QUOTA_EXCEEDED') {
        const reqPlan: PlanCadence =
          data.requiredPlan === 'weekly' ||
          data.requiredPlan === 'monthly' ||
          data.requiredPlan === 'quarterly' ||
          data.requiredPlan === 'yearly'
            ? data.requiredPlan
            : 'monthly';
        setAiOpen(false);
        setUpgradePrompt({
          featureLabel: 'AI assistant questions',
          message: data.error || 'You reached your AI question limit for this period.',
          requiredPlan: reqPlan,
          quotaInfo: {
            used: Number(data.aiUsed) || 0,
            limit: Number(data.aiLimit) || 0,
            periodLabel: String(data.aiPeriodLabel || ''),
          },
        });
        return;
      }
      throw new Error(data.error || 'Assistant request failed.');
    }

    if (!isSubscribed) {
      const { wallet: nextWallet, entry } = await spendCreditsDoc(
        profile.uid,
        wallet,
        CREDIT_COSTS.ai_assistant,
        'ai_assistant',
        'Guided AI assistant query'
      );
      onWalletChange(nextWallet);
      setCreditLedger((prev) => [entry, ...prev]);
    }

    const userMsg = await saveAiMessageDoc(profile.uid, { role: 'user', content: question });
    const assistantMsg = await saveAiMessageDoc(profile.uid, {
      role: 'assistant',
      content: data.reply,
      recordsUsedCount: data.recordsUsedCount,
      ruleVersion: data.ruleVersion,
      creditCharged: isSubscribed ? 0 : CREDIT_COSTS.ai_assistant,
    });
    setAiMessages((prev) => [...prev, userMsg, assistantMsg]);
  };

  const handleStartCheckout = async (
    cadence: PlanCadence
  ): Promise<{ authorizationUrl?: string; openedNewTab?: boolean }> => {
    const result = await initializePaystackCheckout(cadence);
    onClearPendingPlan();
    if (isInsideIframe()) {
      window.open(result.authorizationUrl, '_blank', 'noopener,noreferrer');
      showToast('Paystack checkout opened in a new tab.');
      return { authorizationUrl: result.authorizationUrl, openedNewTab: true };
    }
    window.location.assign(result.authorizationUrl);
    return { authorizationUrl: result.authorizationUrl, openedNewTab: false };
  };

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'income', label: 'Income', icon: ArrowDownLeft },
    { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
    { id: 'tax', label: 'Tax Centre', icon: Globe2 },
    { id: 'reports', label: 'Reports & Calendar', icon: CalendarClock },
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#101E32] text-white">
      <div className="px-5 h-16 flex items-center justify-between border-b border-white/10 shrink-0">
        <button type="button" onClick={onGoHome} className="cursor-pointer">
          <BrandMark variant="light" />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-[#CBD5E1] hover:bg-white/10 rounded-lg cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[#3478F6] text-white'
                  : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Subscription / Credit Wallet Badge */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={() => setSubModalOpen(true)}
          className="w-full text-left rounded-xl bg-[#182B47] hover:bg-[#1E3557] border border-white/10 p-3.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Coins className="w-3.5 h-3.5 text-[#FCD34D]" />
              {isSubscribed ? 'All-Access Active' : `${wallet.balance} / ${wallet.initialAllocation} Trial Points`}
            </span>
          </div>
          {isSubscribed && subscription ? (
            <p className="text-[11px] text-[#94A8C4]">
              {PLAN_PRICING[subscription.planCadence].label} · Expires {formatDateShort(subscription.renewalDate.slice(0, 10))}
            </p>
          ) : (
            <div className="space-y-1.5 mt-1.5">
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${wallet.balance === 0 ? 'bg-[#DC2626]' : 'bg-[#3478F6]'}`}
                  style={{ width: `${Math.min(100, (wallet.balance / wallet.initialAllocation) * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[#93B8FA]">View ledger or upgrade plan</p>
            </div>
          )}
        </button>
      </div>

      {/* Footer Profile & Links */}
      <div className="px-4 py-4 border-t border-white/10 space-y-3 shrink-0">
        <div className="flex items-center gap-3">
          <img
            src={!avatarFailed && profile.photoURL ? profile.photoURL : AVATAR_FALLBACK}
            alt={profile.displayName}
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{profile.displayName}</p>
            <p className="text-[11px] text-[#94A8C4] truncate">{profile.email}</p>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#94A8C4] pt-1">
          <button type="button" onClick={onGoHome} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
            <Home className="w-3.5 h-3.5" />
            Site
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setDemoOpen(true);
            }}
            title="Watch Demo Walkthrough"
            className="inline-flex items-center gap-1 hover:text-[#EAB308] cursor-pointer"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            Demo
          </button>
          <button type="button" onClick={onGoHelp} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
            <HelpCircle className="w-3.5 h-3.5" />
            Help
          </button>
          <button type="button" onClick={onSignOut} className="inline-flex items-center gap-1 hover:text-white cursor-pointer">
            <LogOut className="w-3.5 h-3.5" />
            Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop Persistent Sidebar Rail */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen" data-export-ignore="true">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/55" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-64 max-w-[85vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Utility Bar with Demo Video Icon & Theme Toggle */}
        <div className="hidden lg:flex items-center justify-end gap-3 px-8 pt-4" data-export-ignore="true">
          <button
            type="button"
            onClick={() => setDemoOpen(true)}
            title="Watch Demo Walkthrough"
            aria-label="Watch Demo Walkthrough"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-xs font-medium text-[var(--text-secondary)] hover:text-[#EAB308] hover:border-[#EAB308] transition-colors cursor-pointer"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            Demo
          </button>
          <button
            type="button"
            onClick={onGoHelp}
            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Help &amp; Guides
          </button>
          <ThemeToggle />
        </div>

        {/* Mobile Header */}
        <header className="lg:hidden bg-[#101E32] text-white h-14 px-4 flex items-center justify-between sticky top-0 z-30" data-export-ignore="true">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="p-2 -ml-2 hover:bg-white/10 rounded-lg cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandMark variant="light" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              title="Watch Demo Walkthrough"
              aria-label="Watch Demo Walkthrough"
              className="p-1.5 rounded-lg text-[#CBD5E1] hover:text-[#EAB308] hover:bg-white/10 transition-colors cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setSubModalOpen(true)}
              className="text-xs tabular-nums text-[#EAB308] font-semibold cursor-pointer"
            >
              {isSubscribed ? 'PRO' : `${wallet.balance}p`}
            </button>
          </div>
        </header>

        <main ref={dashboardRef} className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-8 w-56 bg-[var(--bg-panel-subtle)] rounded-lg" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-[var(--bg-panel)] rounded-xl border border-[var(--border-hairline)]" />
                ))}
              </div>
              <div className="h-80 bg-[var(--bg-panel)] rounded-2xl border border-[var(--border-hairline)]" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  profile={profile}
                  reportingCurrency={profile.defaultCurrency}
                  onChangeCurrency={(c) => handleUpdateProfile({ defaultCurrency: c })}
                  income={income}
                  expenses={expenses}
                  taxEstimate={taxEstimate}
                  completeness={completeness}
                  exportBusy={exportBusy === 'CSV' || exportBusy === 'PDF' || exportBusy === 'PNG' ? exportBusy : null}
                  onExportCsv={handleExportCsv}
                  onExportPdf={handleExportPdf}
                  onExportPng={handleExportPng}
                  onNavigate={setActiveTab}
                  onLoadSampleData={handleLoadSampleData}
                  onOpenAi={() => setAiOpen(true)}
                />
              )}

              {activeTab === 'income' && (
                <TransactionsView
                  mode="income"
                  reportingCurrency={profile.defaultCurrency}
                  items={income}
                  onAdd={async (data) => {
                    const created = await addIncomeDoc(profile.uid, data);
                    setIncome((prev) => [created, ...prev]);
                    showToast('Income transaction saved.');
                  }}
                  onUpdate={async (id, data) => {
                    await updateIncomeDoc(profile.uid, id, data);
                    setIncome((prev) => prev.map((item) => (item.id === id ? { ...item, ...data } : item)));
                    showToast('Income transaction updated.');
                  }}
                  onDelete={async (id) => {
                    await deleteIncomeDoc(profile.uid, id);
                    setIncome((prev) => prev.filter((item) => item.id !== id));
                    showToast('Income transaction removed.');
                  }}
                />
              )}

              {activeTab === 'expenses' && (
                <TransactionsView
                  mode="expenses"
                  reportingCurrency={profile.defaultCurrency}
                  items={expenses}
                  onAdd={async (data) => {
                    const created = await addExpenseDoc(profile.uid, data);
                    setExpenses((prev) => [created, ...prev]);
                    showToast('Expense transaction saved.');
                  }}
                  onUpdate={async (id, data) => {
                    await updateExpenseDoc(profile.uid, id, data);
                    setExpenses((prev) => prev.map((item) => (item.id === id ? { ...item, ...data } : item)));
                    showToast('Expense transaction updated.');
                  }}
                  onDelete={async (id) => {
                    await deleteExpenseDoc(profile.uid, id);
                    setExpenses((prev) => prev.filter((item) => item.id !== id));
                    showToast('Expense transaction removed.');
                  }}
                />
              )}

              {activeTab === 'tax' && (
                <TaxCentreView
                  profile={profile}
                  income={income}
                  expenses={expenses}
                  taxEstimate={taxEstimate}
                  completeness={completeness}
                  liveRules={liveRules}
                  savedAssessments={savedAssessments}
                  onUpdateProfile={handleUpdateProfile}
                  onSaveAssessment={handleSaveAssessment}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsCalendarView
                  countryCode={profile.countryCode}
                  calendarItems={calendarItems}
                  exportEvents={exportEvents}
                  exportBusy={exportBusy}
                  supportTickets={supportTickets}
                  onExportCsv={handleExportCsv}
                  onExportPdf={handleExportPdf}
                  onExportPng={handleExportPng}
                  onExportQuarterlyReport={handleExportQuarterlyReport}
                  onExportAnnualReport={handleExportAnnualReport}
                  onSubmitSupportTicket={handleSubmitSupportTicket}
                  onAddCalendarItem={async (payload) => {
                    const created = await addCalendarItemDoc(profile.uid, payload);
                    setCalendarItems((prev) => [...prev, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
                    showToast('Compliance reminder added.');
                  }}
                  onToggleCalendarItem={async (id, completed) => {
                    await toggleCalendarItemDoc(profile.uid, id, completed);
                    setCalendarItems((prev) => prev.map((c) => (c.id === id ? { ...c, completed } : c)));
                  }}
                  onDeleteCalendarItem={async (id) => {
                    await deleteCalendarItemDoc(profile.uid, id);
                    setCalendarItems((prev) => prev.filter((c) => c.id !== id));
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Lightweight Signal Gold Hovering AI FAB — lazy-loads drawer strictly on click */}
      {!aiOpen && (
        <div data-export-ignore="true" className="fixed bottom-6 right-6 z-50">
          <span
            aria-hidden="true"
            className="fab-ring-pulse absolute inset-0 rounded-full border-2 border-[#EAB308] pointer-events-none"
          />
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            aria-label="Open Noryva AI Assistant"
            className="relative w-13 h-13 rounded-full bg-[var(--bg-panel)] text-[var(--text-primary)] border-2 border-[#EAB308] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          >
            <MessageSquareText className="w-5 h-5 text-[#EAB308]" />
          </button>
        </div>
      )}

      {aiOpen && (
        <Suspense fallback={null}>
          <LazyAiAssistantDrawer
            open={aiOpen}
            onOpen={() => setAiOpen(true)}
            onClose={() => setAiOpen(false)}
            messages={aiMessages}
            recordsUsedCount={income.length + expenses.length}
            ruleVersion={taxEstimate.ruleVersion}
            countryName={taxEstimate.countryName}
            wallet={wallet}
            subscription={subscription}
            onSendQuestion={handleSendAiQuestion}
            onOpenUpgrade={() => {
              setAiOpen(false);
              setSubModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Subscription & Credits Modal */}
      <SubscriptionModal
        open={subModalOpen}
        onClose={() => {
          setSubModalOpen(false);
          setUpgradeTargetPlan(null);
          onClearPendingPlan();
        }}
        wallet={wallet}
        creditLedger={creditLedger}
        subscription={subscription}
        initialPlan={upgradeTargetPlan || pendingPlan}
        onStartCheckout={handleStartCheckout}
      />

      {/* Upgrade Prompt Modal (triggered by server-enforced limits & quotas) */}
      <UpgradePromptModal
        prompt={upgradePrompt}
        onClose={() => setUpgradePrompt(null)}
        onUpgrade={(plan) => {
          setUpgradePrompt(null);
          setUpgradeTargetPlan(plan);
          setSubModalOpen(true);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          data-export-ignore="true"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#141A22] text-[#F1F5F9] text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl border border-[#EAB308]/40"
        >
          {toast}
        </div>
      )}
      {/* Interactive Demo Walkthrough Video Modal */}
      {demoOpen && (
        <Suspense fallback={null}>
          <LazyDemoWalkthroughModal
            open={demoOpen}
            onClose={() => setDemoOpen(false)}
            isAuthenticated
          />
        </Suspense>
      )}
    </div>
  );
}
