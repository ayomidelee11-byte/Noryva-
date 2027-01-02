import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CalendarClock,
  ChevronDown,
  Coins,
  FileSpreadsheet,
  FolderArchive,
  Globe2,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  MessageSquareText,
  PlayCircle,
  Settings,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { UserAvatar } from '@/src/components/workspace/UserAvatar';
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
  exportReceiptIndexCsv,
  exportSummaryPdf,
  exportTaxReadyPackPdf,
  exportTransactionsCsv,
} from '@/src/lib/exports';
import {
  getStatutoryDeadlinesForCountry,
  LAST_CHECKED_DATE,
  type AccountMode,
} from '@/src/lib/countryTaxModules';
import {
  DEFAULT_TAX_PREFS,
  loadReceiptVault,
  loadTaxPreferences,
  saveTaxPreferences,
  type ReceiptVaultRecord,
  type WorkspaceTaxPreferences,
} from '@/src/lib/workspacePrefs';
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
  getTrialTriesLeft,
  PLAN_PRICING,
  TRIAL_COST_PER_TRY,
  TRIAL_TOTAL_POINTS,
  TRIAL_TOTAL_TRIES,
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
const LazyReceiptVaultView = lazy(() => import('@/src/components/workspace/ReceiptVaultView'));
const LazyAskTaxExpertView = lazy(() => import('@/src/components/workspace/AskTaxExpertView'));
const LazyGuidedSetupModal = lazy(() => import('@/src/components/workspace/GuidedSetupModal'));
const LazyProfileSettingsView = lazy(() => import('@/src/components/workspace/ProfileSettingsView'));
const LazyBankStatementsView = lazy(() => import('@/src/components/workspace/BankStatementsView'));
const LazyB2BWorkspaceView = lazy(() => import('@/src/components/workspace/B2BWorkspaceView'));

export type WorkspaceTab = 'overview' | 'income' | 'expenses' | 'statements' | 'b2b' | 'tax' | 'receipts' | 'reports' | 'expert' | 'profile';

interface WorkspaceShellProps {
  profile: UserProfile;
  wallet: CreditWallet;
  subscription: SubscriptionRecord | null;
  pendingPlan: PlanCadence | null;
  initialTab?: WorkspaceTab;
  onTabChange?: (tab: WorkspaceTab) => void;
  onClearPendingPlan: () => void;
  onProfileChange: (next: UserProfile) => void;
  onWalletChange: (next: CreditWallet) => void;
  onSubscriptionChange: (next: SubscriptionRecord) => void;
  onSignOut: () => void;
  onGoHome: () => void;
  onGoHelp: () => void;
  onGoFeedback: () => void;
}

export function WorkspaceShell({
  profile,
  wallet,
  subscription,
  pendingPlan,
  initialTab = 'overview',
  onTabChange,
  onClearPendingPlan,
  onProfileChange,
  onWalletChange,
  onSubscriptionChange,
  onSignOut,
  onGoHome,
  onGoHelp,
  onGoFeedback,
}: WorkspaceShellProps) {
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<'CSV' | 'PDF' | 'PNG' | 'QUARTERLY' | 'ANNUAL' | 'PACK' | null>(null);
  const [supportTickets, setSupportTickets] = useState<PriorityTicketItem[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [guidedSetupOpen, setGuidedSetupOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(Boolean(pendingPlan));
  const [upgradeTargetPlan, setUpgradeTargetPlan] = useState<PlanCadence | null>(pendingPlan);
  const [upgradePrompt, setUpgradePrompt] = useState<UpgradePromptState | null>(null);

  const setActiveTab = (next: WorkspaceTab) => {
    setActiveTabState(next);
    onTabChange?.(next);
  };

  useEffect(() => {
    if (initialTab && initialTab !== activeTab) {
      setActiveTabState(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [profileMenuOpen]);

  const [income, setIncome] = useState<IncomeTransaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseTransaction[]>([]);
  const [calendarItems, setCalendarItems] = useState<CalendarItem[]>([]);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerEntry[]>([]);
  const [savedAssessments, setSavedAssessments] = useState<TaxAssessment[]>([]);
  const [aiMessages, setAiMessages] = useState<AiConversationMessage[]>([]);
  const [exportEvents, setExportEvents] = useState<ExportEvent[]>([]);
  const [liveRules, setLiveRules] = useState<TaxRuleMetadata[]>([]);
  const [taxPrefs, setTaxPrefs] = useState<WorkspaceTaxPreferences>(DEFAULT_TAX_PREFS);
  const [receipts, setReceipts] = useState<ReceiptVaultRecord[]>([]);
  const [receiptStorageReady, setReceiptStorageReady] = useState(false);

  const dashboardRef = useRef<HTMLDivElement>(null);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3500);
  };

  const [reloadNonce, setReloadNonce] = useState(0);

  // Load workspace records + live rule catalog
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [data, supaRules, loadedPrefs, vault] = await Promise.all([
          loadWorkspaceData(profile.uid),
          fetchTaxRulesFromSupabase().catch(() => []),
          loadTaxPreferences(profile.uid, profile.filingStatus),
          loadReceiptVault(profile.uid),
        ]);
        if (!active) return;
        setIncome(data.income);
        setExpenses(data.expenses);
        setCalendarItems(data.calendarItems);
        setCreditLedger(data.creditLedger);
        setSavedAssessments(data.taxAssessments);
        setAiMessages(data.aiMessages);
        setExportEvents(data.exports);
        setTaxPrefs(loadedPrefs);
        setReceipts(vault.records);
        setReceiptStorageReady(vault.storageReady);
        if (!loadedPrefs.guidedSetupCompleted || !profile.countryCode || !profile.defaultCurrency) {
          try {
            const seenKey = `noryva-setup-prompted:${profile.uid}`;
            if (!window.sessionStorage.getItem(seenKey) || !profile.countryCode || !profile.defaultCurrency) {
              window.sessionStorage.setItem(seenKey, '1');
              setGuidedSetupOpen(true);
            }
          } catch {
            setGuidedSetupOpen(true);
          }
        }
        // Hydrate authoritative per-account trial balance from the server
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const token = sessionData.session?.access_token;
          if (token && active) {
            const trialRes = await fetch('/api/trial/status', {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (trialRes.ok) {
              const tJson = await trialRes.json();
              if (active && typeof tJson.balance === 'number') {
                onWalletChange({
                  userId: profile.uid,
                  balance: tJson.balance,
                  initialAllocation: Number(tJson.initialAllocation) || TRIAL_TOTAL_POINTS,
                  totalSpent: Number(tJson.totalSpent) || 0,
                  updatedAt: String(tJson.updatedAt || new Date().toISOString()),
                });
              }
            }
          }
        } catch {
          // Keep Supabase-loaded wallet if trial endpoint is unreachable
        }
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
      } catch {
        if (active) {
          setLoadError('We could not load your workspace records right now. Please check your connection and try again.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [profile.uid, reloadNonce]);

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
  const triesLeft = getTrialTriesLeft(wallet.balance);
  const trialExhausted = !isSubscribed && triesLeft === 0;
  const trialHeaderLabel = `${triesLeft} of ${TRIAL_TOTAL_TRIES} free ${triesLeft === 1 ? 'try' : 'tries'} left (${wallet.balance} points)`;

  // Tax calculations in jurisdiction currency (strictly scoped to selected country)
  const activeRule = profile.countryCode ? TAX_RULES[profile.countryCode] || null : null;
  const serverRuleMeta = profile.countryCode
    ? liveRules.find((r) => r.countryCode === profile.countryCode && r.status === 'active')
    : undefined;

  const taxEstimate = useMemo(() => {
    if (!activeRule || !profile.countryCode) return null;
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
  }, [income, expenses, profile.countryCode, profile.filingStatus, activeRule, serverRuleMeta?.ruleVersion]);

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
      if (res.status === 403 && data.code === 'TRIAL_EXHAUSTED') {
        onWalletChange({
          ...wallet,
          balance: Number(data.balance) || 0,
        });
        setUpgradePrompt({
          featureLabel: data.featureLabel || 'this feature',
          message: "You've used your 3 free tries. Choose a plan to continue.",
          requiredPlan: 'weekly',
        });
        return false;
      }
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

  // Only completed tax calculations consume 1 free try (20 points), enforced on the server.
  // Viewing pages, saving records, and failed calculations never consume points.
  const handleRunTaxCalculation = async (): Promise<boolean> => {
    if (!profile.countryCode || !taxEstimate || !Number.isFinite(taxEstimate.estimatedTax)) {
      showToast('Select your country first. No free try was used.');
      setGuidedSetupOpen(true);
      return false;
    }
    if (isSubscribed) {
      showToast(`Tax calculation completed (${taxEstimate.ruleVersion}).`);
      return true;
    }
    if (trialExhausted) {
      setUpgradePrompt({
        featureLabel: 'tax calculations',
        message: "You've used your 3 free tries. Choose a plan to continue.",
        requiredPlan: 'weekly',
      });
      return false;
    }

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/trial/consume', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          calculationStatus: 'completed',
          label: `${taxEstimate.countryCode} ${taxEstimate.taxYear}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && data.code === 'TRIAL_EXHAUSTED') {
          onWalletChange({
            ...wallet,
            balance: Number(data.balance) || 0,
            totalSpent: Number(data.totalSpent) || wallet.totalSpent,
          });
          setUpgradePrompt({
            featureLabel: 'tax calculations',
            message: "You've used your 3 free tries. Choose a plan to continue.",
            requiredPlan: 'weekly',
          });
          return false;
        }
        showToast(data.error || 'Calculation could not be recorded. No free try was used.');
        return false;
      }

      if (typeof data.balance === 'number') {
        onWalletChange({
          ...wallet,
          balance: data.balance,
          totalSpent: Number(data.totalSpent) || wallet.totalSpent + (data.charged ? TRIAL_COST_PER_TRY : 0),
          updatedAt: String(data.updatedAt || new Date().toISOString()),
        });
      }
      if (data.entry) {
        setCreditLedger((prev) => [data.entry, ...prev]);
      }
      const remaining = Number(data.triesLeft);
      if (remaining === 0) {
        showToast("You've used your 3 free tries. Choose a plan to continue.");
      } else {
        showToast(`Tax calculation complete. ${remaining} of ${TRIAL_TOTAL_TRIES} free ${remaining === 1 ? 'try' : 'tries'} left.`);
      }
      return true;
    } catch {
      showToast('Network error during calculation. No free try was used.');
      return false;
    }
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
    if (!profile.defaultCurrency || !taxEstimate) {
      showToast('Select your country and currency in Guided setup before exporting PDF.');
      setGuidedSetupOpen(true);
      return;
    }
    const serverAllowed = await checkServerEntitlement('export_pdf');
    if (!serverAllowed) return;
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
    if (!activeRule || !profile.countryCode || !profile.defaultCurrency) {
      showToast('Select your country and currency in Guided setup before exporting reports.');
      setGuidedSetupOpen(true);
      return;
    }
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
    if (!activeRule || !profile.countryCode || !profile.defaultCurrency) {
      showToast('Select your country and currency in Guided setup before exporting reports.');
      setGuidedSetupOpen(true);
      return;
    }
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

  const handleExportTaxReadyPack = async (year: number) => {
    if (!activeRule || !profile.countryCode || !profile.defaultCurrency) {
      showToast('Select your country and currency in Guided setup before exporting your Tax-Ready Pack.');
      setGuidedSetupOpen(true);
      return;
    }
    setExportBusy('PACK');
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
      const yearReceipts = receipts.filter((r) => r.taxYear === year);

      await exportTaxReadyPackPdf({
        displayName: profile.displayName,
        accountMode: taxPrefs.accountMode,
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
        receiptCount: yearReceipts.length,
        formulaText:
          profile.countryCode === 'NG' && taxPrefs.accountMode === 'business'
            ? 'Small company (<= NGN 100M turnover & <= NGN 250M assets): NGN 0. Else: Profit x (30% CIT + 4% Development Levy).'
            : profile.countryCode === 'NG'
              ? 'Taxable = Gross - (Pension + NHF + NHIS + min(20% x Rent, NGN 500,000)), then progressive bands 0%-25%.'
              : 'Taxable Basis = Declared Income - Standard Allowance - Eligible Adjustments, then statutory progressive brackets.',
        legalSource:
          profile.countryCode === 'NG'
            ? 'Nigeria Tax Act 2025 & Nigeria Tax Administration Act 2025'
            : `${activeRule.countryName} statutory reference (${activeRule.ruleVersion})`,
        lastChecked: LAST_CHECKED_DATE,
        receipts: yearReceipts.map((r) => ({
          fileName: r.fileName,
          taxYear: r.taxYear,
          deductibility: r.deductibility,
          notes: r.notes,
        })),
        notes: [
          'Estimates only — verify final amounts with a licensed tax professional or tax authority before filing.',
          ...activeRule.notes,
        ],
      });
      await recordExport('PDF', `${year} Tax-Ready Report Pack`, yInc.length + yExp.length + yearReceipts.length);
      showToast(`${year} Tax-Ready Report Pack PDF downloaded. No points used.`);
    } catch {
      showToast('Could not generate Tax-Ready Report Pack.');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportReceiptIndexCsv = () => {
    if (receipts.length === 0) {
      showToast('No receipts in your vault yet.');
      return;
    }
    const count = exportReceiptIndexCsv(receipts);
    recordExport('CSV', 'Receipt Vault Index', count).catch(() => undefined);
    showToast(`Receipt index CSV exported (${count} files).`);
  };

  const handleChangeAccountMode = async (mode: AccountMode) => {
    const nextPrefs: WorkspaceTaxPreferences = {
      ...taxPrefs,
      accountMode: mode,
    };
    setTaxPrefs(nextPrefs);
    await saveTaxPreferences(profile.uid, nextPrefs);
    const nextFiling = mode === 'business' ? 'company' : 'single';
    if (profile.filingStatus !== nextFiling) {
      await handleUpdateProfile({ filingStatus: nextFiling });
    }
    showToast(`Switched to ${mode === 'business' ? 'Business' : 'Individual'} mode.`);
  };

  const handleAddDeadlinesBatch = async (
    items: Array<Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
  ) => {
    const existingKeys = new Set(
      calendarItems.map((c) => `${c.title.trim().toLowerCase()}|${c.dueDate.slice(0, 10)}`)
    );
    const toAdd = items.filter(
      (i) => !existingKeys.has(`${i.title.trim().toLowerCase()}|${i.dueDate.slice(0, 10)}`)
    );
    if (toAdd.length === 0) {
      showToast('All selected statutory deadlines are already in your calendar.');
      return;
    }
    const added: CalendarItem[] = [];
    for (const item of toAdd) {
      const created = await addCalendarItemDoc(profile.uid, item);
      added.push(created);
    }
    setCalendarItems((prev) => [...prev, ...added].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
    showToast(`Added ${added.length} deadline ${added.length === 1 ? 'reminder' : 'reminders'} to your calendar.`);
  };

  const handleSeedStatutoryDeadlines = async () => {
    if (!profile.countryCode) {
      showToast('Select your country in Guided setup or Settings to load statutory deadlines.');
      setGuidedSetupOpen(true);
      return;
    }
    const deadlines = getStatutoryDeadlinesForCountry(profile.countryCode, taxPrefs.accountMode);
    await handleAddDeadlinesBatch(
      deadlines.map((d) => ({
        title: d.title,
        dueDate: d.dueDate,
        category: d.category,
        countryCode: profile.countryCode,
        completed: false,
      }))
    );
  };

  const handleCompleteGuidedSetup = async (result: {
    countryCode: UserProfile['countryCode'];
    defaultCurrency: CurrencyCode;
    prefs: WorkspaceTaxPreferences;
    seedDeadlines: boolean;
  }) => {
    setTaxPrefs(result.prefs);
    await saveTaxPreferences(profile.uid, result.prefs);
    const patch: Partial<Pick<UserProfile, 'countryCode' | 'defaultCurrency' | 'filingStatus'>> = {
      defaultCurrency: result.defaultCurrency,
      filingStatus: result.prefs.accountMode === 'business' ? 'company' : 'single',
    };
    if (result.countryCode !== profile.countryCode) {
      patch.countryCode = result.countryCode;
    }
    await handleUpdateProfile(patch);
    if (result.seedDeadlines && result.countryCode) {
      const deadlines = getStatutoryDeadlinesForCountry(result.countryCode, result.prefs.accountMode);
      await handleAddDeadlinesBatch(
        deadlines.map((d) => ({
          title: d.title,
          dueDate: d.dueDate,
          category: d.category,
          countryCode: result.countryCode,
          completed: false,
        }))
      );
    }
    setGuidedSetupOpen(false);
    showToast('Guided setup saved. You can update this anytime.');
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
    patch: Partial<Pick<UserProfile, 'displayName' | 'countryCode' | 'defaultCurrency' | 'userType' | 'filingStatus'>>
  ) => {
    if (patch.countryCode && patch.countryCode !== profile.countryCode) {
      const allowed = await checkServerEntitlement(`country:${patch.countryCode}`, patch.countryCode);
      if (!allowed) return;
    }
    await updateUserProfile(profile.uid, patch);
    onProfileChange({ ...profile, ...patch });
  };

  const handleLoadSampleData = async () => {
    if (!profile.countryCode || !profile.defaultCurrency) {
      showToast('Select your country and currency in Guided setup first.');
      setGuidedSetupOpen(true);
      return;
    }
    await seedSampleFinancialWorkspace(profile.uid, profile.defaultCurrency, profile.countryCode);
    const refreshed = await loadWorkspaceData(profile.uid);
    setIncome(refreshed.income);
    setExpenses(refreshed.expenses);
    setCalendarItems(refreshed.calendarItems);
    showToast('Sample financial ledger loaded.');
  };

  // Saving records never uses free trial points
  const handleSaveAssessment = async () => {
    if (!taxEstimate) {
      showToast('Select your country first before saving an assessment.');
      return;
    }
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
    showToast(`Assessment saved (${taxEstimate.ruleVersion}). No points used.`);
  };

  const handleSendAiQuestion = async (question: string) => {
    if (trialExhausted) {
      setAiOpen(false);
      setUpgradePrompt({
        featureLabel: 'AI assistant questions',
        message: "You've used your 3 free tries. Choose a plan to continue.",
        requiredPlan: 'weekly',
      });
      return;
    }

    const rc = profile.defaultCurrency;
    const convOrRaw = (amount: number, from: CurrencyCode) => (rc ? convertCurrency(amount, from, rc) : amount);
    const totalIncome = income.reduce((s, i) => s + convOrRaw(i.amount, i.currency), 0);
    const totalExpenses = expenses.reduce((s, e) => s + convOrRaw(e.amount, e.currency), 0);
    const estTax = taxEstimate ? convOrRaw(taxEstimate.estimatedTax, taxEstimate.currency) : 0;
    const needsReviewCount =
      income.filter((i) => i.status === 'needs_review').length +
      expenses.filter((e) => e.status === 'needs_review').length;

    const topCats = (arr: Array<{ category: string; amount: number; currency: CurrencyCode }>) => {
      const m = new Map<string, number>();
      for (const x of arr) {
        m.set(x.category, (m.get(x.category) || 0) + convOrRaw(x.amount, x.currency));
      }
      return Array.from(m.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, v]) => (rc ? `${k}: ${Math.round(v)} ${rc}` : `${k}: ${Math.round(v)}`))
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
          countryCode: taxEstimate?.countryCode || '',
          countryName: taxEstimate?.countryName || 'Not selected',
          taxYear: taxEstimate?.taxYear || new Date().getFullYear(),
          ruleVersion: taxEstimate?.ruleVersion || 'Unselected',
          currency: rc || '',
          recordsUsedCount: income.length + expenses.length,
          summary: {
            totalIncome: Math.round(totalIncome * 100) / 100,
            totalExpenses: Math.round(totalExpenses * 100) / 100,
            netPosition: Math.round((totalIncome - totalExpenses - estTax) * 100) / 100,
            needsReviewCount,
            declaredIncome: taxEstimate ? Math.round(convOrRaw(taxEstimate.declaredIncome, taxEstimate.currency) * 100) / 100 : 0,
            eligibleAdjustments: taxEstimate ? Math.round(convOrRaw(taxEstimate.eligibleAdjustments, taxEstimate.currency) * 100) / 100 : 0,
            taxableBasis: taxEstimate ? Math.round(convOrRaw(taxEstimate.taxableBasis, taxEstimate.currency) * 100) / 100 : 0,
            estimatedTax: Math.round(estTax * 100) / 100,
            effectiveRate: taxEstimate ? Math.round(taxEstimate.effectiveRate * 100) / 100 : 0,
            topIncomeCategories: topCats(income),
            topExpenseCategories: topCats(expenses),
          },
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 403 && data.code === 'TRIAL_EXHAUSTED') {
        onWalletChange({
          ...wallet,
          balance: Number(data.balance) || 0,
        });
        setAiOpen(false);
        setUpgradePrompt({
          featureLabel: 'AI assistant questions',
          message: "You've used your 3 free tries. Choose a plan to continue.",
          requiredPlan: 'weekly',
        });
        return;
      }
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

    const userMsg = await saveAiMessageDoc(profile.uid, { role: 'user', content: question });
    const assistantMsg = await saveAiMessageDoc(profile.uid, {
      role: 'assistant',
      content: data.reply,
      recordsUsedCount: data.recordsUsedCount,
      ruleVersion: data.ruleVersion,
      creditCharged: 0,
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

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'income', label: 'Income', icon: ArrowDownLeft },
    { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
    { id: 'statements', label: 'Bank Statements', icon: FileSpreadsheet },
    { id: 'b2b', label: 'B2B Workspace', icon: Building2 },
    { id: 'tax', label: 'Tax Centre', icon: Globe2 },
    { id: 'receipts', label: 'Receipt Vault', icon: FolderArchive },
    { id: 'reports', label: 'Reports & Calendar', icon: CalendarClock },
    { id: 'expert', label: 'Ask a Tax Expert', icon: UserCheck, badge: 'Soon' },
    { id: 'profile', label: 'Profile & Settings', icon: Settings },
  ];

  const ProfileDropdownMenu = profileMenuOpen ? (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={() => setProfileMenuOpen(false)}
        aria-hidden="true"
      />
      <div
        role="menu"
        className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-[var(--shadow-hover)] p-1.5 z-50"
      >
        <div className="px-3 py-2.5 border-b border-[var(--border-hairline)] mb-1 flex items-center gap-2.5">
          <UserAvatar
            displayName={profile.displayName}
            email={profile.email}
            photoURL={profile.photoURL}
            size="sm"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--text-primary)] truncate">
              {profile.displayName}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {profile.email}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setProfileMenuOpen(false);
            setActiveTab('profile');
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          Profile &amp; Settings
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setProfileMenuOpen(false);
            setGuidedSetupOpen(true);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          Guided Setup
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setProfileMenuOpen(false);
            setDemoOpen(true);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
        >
          <PlayCircle className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          Watch Demo
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setProfileMenuOpen(false);
            onGoHome();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
        >
          <Home className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          Return to homepage
        </button>
        <div className="my-1 border-t border-[var(--border-hairline)]" />
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setProfileMenuOpen(false);
            onSignOut();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-xl text-[var(--accent-danger)] hover:bg-[var(--accent-danger-soft)] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Log out
        </button>
      </div>
    </>
  ) : null;

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[var(--bg-sidebar)] text-[var(--text-primary)] lg:rounded-3xl lg:border lg:border-[var(--border-hairline)] lg:shadow-[var(--shadow-soft)] overflow-hidden">
      <div className="px-5 h-16 flex items-center justify-between border-b border-[var(--border-hairline)] shrink-0">
        <button type="button" onClick={onGoHome} className="cursor-pointer" aria-label="Return to homepage">
          <BrandMark />
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-1">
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
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm transition-colors cursor-pointer ${
                active
                  ? 'bg-[#CCFF33] text-[#111418] font-bold shadow-xs'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-subtle)] hover:text-[var(--text-primary)] font-semibold'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">{item.label}</span>
              {item.badge && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    active ? 'bg-[#111418]/15 text-[#111418]' : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            onGoFeedback();
          }}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm transition-colors cursor-pointer text-[var(--text-secondary)] hover:bg-[var(--bg-panel-subtle)] hover:text-[var(--text-primary)] font-semibold"
        >
          <MessageSquareHeart className="w-4 h-4 shrink-0" />
          <span className="truncate">Feedback</span>
        </button>
      </nav>

      {/* Subscription / Credit Wallet Badge */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={() => setSubModalOpen(true)}
          className="w-full text-left rounded-2xl bg-[var(--bg-panel-subtle)] hover:opacity-95 border border-[var(--border-hairline)] p-3.5 transition-opacity cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              {isSubscribed ? 'Plan Active' : trialHeaderLabel}
            </span>
          </div>
          {isSubscribed && subscription ? (
            <p className="text-[11px] text-[var(--text-secondary)]">
              {PLAN_PRICING[subscription.planCadence].label} · Expires {formatDateShort(subscription.renewalDate.slice(0, 10))}
            </p>
          ) : (
            <div className="space-y-1.5 mt-2">
              <div className="w-full h-1.5 bg-[var(--border-hairline)] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    triesLeft === 0 ? 'bg-[var(--accent-danger)]' : 'bg-[#111418] dark:bg-[#CCFF33]'
                  }`}
                  style={{ width: `${Math.min(100, (triesLeft / TRIAL_TOTAL_TRIES) * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {triesLeft === 0 ? 'View plans to continue' : '20 pts per completed tax calculation'}
              </p>
            </div>
          )}
        </button>
      </div>

      {/* Pinned Footer Profile & Actions (always visible while scrolling) */}
      <div className="px-3.5 py-3.5 border-t border-[var(--border-hairline)] space-y-2.5 shrink-0 bg-[var(--bg-sidebar)]">
        <button
          type="button"
          onClick={() => {
            setActiveTab('profile');
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center gap-2.5 p-2 rounded-2xl hover:bg-[var(--bg-panel-subtle)] transition-colors text-left cursor-pointer"
        >
          <UserAvatar
            displayName={profile.displayName}
            email={profile.email}
            photoURL={profile.photoURL}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[var(--text-primary)] truncate">{profile.displayName}</p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">Profile &amp; Settings</p>
          </div>
          <Settings className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
        </button>

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onGoHome();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            Return to homepage
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onSignOut();
            }}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold text-[var(--accent-danger)] hover:bg-[var(--accent-danger-soft)] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            Log out
          </button>
        </div>

        <div className="flex items-center justify-between px-3 text-[11px] font-semibold text-[var(--text-secondary)] pt-0.5">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setDemoOpen(true);
            }}
            title="Watch Demo Walkthrough"
            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            Demo
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onGoHelp();
            }}
            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Help
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Desktop Persistent Rounded Sidebar Rail */}
      <aside className="hidden lg:block w-68 shrink-0 sticky top-0 h-screen p-4 pr-0" data-export-ignore="true">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/55" onClick={() => setMobileNavOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 w-full max-w-full overflow-x-clip flex flex-col">
        {/* Desktop Sticky Utility Bar with Free Tries Balance, Theme Toggle & Profile Menu */}
        <div
          className="hidden lg:flex items-center justify-between gap-3 px-8 py-3.5 sticky top-0 z-30 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-b border-transparent"
          data-export-ignore="true"
        >
          <div>
            {isSubscribed && subscription ? (
              <button
                type="button"
                onClick={() => setSubModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold cursor-pointer shadow-xs"
              >
                <Coins className="w-3.5 h-3.5" />
                {PLAN_PRICING[subscription.planCadence].label} plan active
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSubModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold tabular-nums cursor-pointer ${
                  triesLeft === 0
                    ? 'border-transparent bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]'
                    : triesLeft === 1
                      ? 'border-transparent bg-[#CCFF33] text-[#111418]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-[var(--shadow-soft)]'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                {trialHeaderLabel}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              title="Watch Demo Walkthrough"
              aria-label="Watch Demo Walkthrough"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              Demo
            </button>
            <button
              type="button"
              onClick={onGoHelp}
              className="px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel)] transition-colors cursor-pointer"
            >
              Help &amp; Guides
            </button>
            <ThemeToggle />
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Open profile menu"
                className="inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer shadow-[var(--shadow-soft)]"
              >
                <UserAvatar
                  displayName={profile.displayName}
                  email={profile.email}
                  photoURL={profile.photoURL}
                  size="sm"
                />
                <span className="max-w-[120px] truncate text-xs font-bold text-[var(--text-primary)]">
                  {profile.displayName.split(/\s+/)[0] || profile.displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
              </button>
              {ProfileDropdownMenu}
            </div>
          </div>
        </div>

        {/* Sticky Mobile Header with Profile Menu */}
        <header className="lg:hidden bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] text-[var(--text-primary)] h-14 px-3 sm:px-4 flex items-center justify-between gap-2 sticky top-0 z-30 w-full max-w-full" data-export-ignore="true">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="p-2 -ml-1.5 hover:bg-[var(--bg-panel-subtle)] rounded-full cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <BrandMark className="gap-2" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setSubModalOpen(true)}
              className="px-2 py-1 rounded-full bg-[#CCFF33] text-[#111418] text-[10px] tabular-nums font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              {isSubscribed ? 'PRO' : `${triesLeft}/${TRIAL_TOTAL_TRIES}`}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Open profile menu"
                className="p-0.5 rounded-full hover:opacity-90 transition-opacity cursor-pointer shrink-0"
              >
                <UserAvatar
                  displayName={profile.displayName}
                  email={profile.email}
                  photoURL={profile.photoURL}
                  size="sm"
                />
              </button>
              {ProfileDropdownMenu}
            </div>
          </div>
        </header>

        <main ref={dashboardRef} className="flex-1 p-4 sm:p-8 max-w-7xl w-full min-w-0 mx-auto">
          {!loading && loadError && (
            <div
              data-export-ignore="true"
              className="mb-5 p-4 rounded-3xl bg-[var(--accent-danger-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--accent-danger)]"
            >
              <span className="font-semibold">{loadError}</span>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="px-4 py-2 text-xs font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] shrink-0 cursor-pointer"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !isSubscribed && triesLeft === 1 && (
            <div
              data-export-ignore="true"
              className="mb-5 p-4 rounded-3xl bg-[#CCFF33] text-[#111418] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-[var(--shadow-soft)]"
            >
              <span className="font-semibold">
                Warning: <strong>{trialHeaderLabel}</strong>. Your next completed tax calculation will use your final free try.
              </span>
              <button
                type="button"
                onClick={() => setSubModalOpen(true)}
                className="px-4 py-2 text-xs font-bold rounded-full bg-[#111418] text-white shrink-0 cursor-pointer"
              >
                View plans
              </button>
            </div>
          )}

          {!loading && trialExhausted && (
            <div
              data-export-ignore="true"
              className="mb-5 p-4 rounded-3xl bg-[var(--accent-danger-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--accent-danger)]"
            >
              <span className="font-bold">
                You&apos;ve used your 3 free tries. Choose a plan to continue.
              </span>
              <button
                type="button"
                onClick={() => setSubModalOpen(true)}
                className="px-4 py-2 text-xs font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] shrink-0 cursor-pointer"
              >
                View plans
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-8 w-56 bg-[var(--bg-panel-subtle)] rounded-full" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-[var(--bg-panel)] rounded-3xl border border-[var(--border-hairline)]" />
                ))}
              </div>
              <div className="h-80 bg-[var(--bg-panel)] rounded-3xl border border-[var(--border-hairline)]" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  profile={profile}
                  accountMode={taxPrefs.accountMode}
                  calendarItems={calendarItems}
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
                  onOpenGuidedSetup={() => setGuidedSetupOpen(true)}
                  onLoadSampleData={handleLoadSampleData}
                  onOpenAi={() => setAiOpen(true)}
                />
              )}

              {activeTab === 'income' && (
                <TransactionsView
                  userId={profile.uid}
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
                  userId={profile.uid}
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

              {activeTab === 'statements' && (
                <Suspense
                  fallback={
                    <div className="h-64 rounded-3xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] animate-pulse" />
                  }
                >
                  <LazyBankStatementsView
                    uid={profile.uid}
                    countryCode={profile.countryCode}
                    filingStatus={profile.filingStatus}
                    reportingCurrency={profile.defaultCurrency}
                    existingIncome={income}
                    existingExpenses={expenses}
                    onIncomeAdded={(created) => setIncome((prev) => [created, ...prev])}
                    onExpenseAdded={(created) => setExpenses((prev) => [created, ...prev])}
                    onToast={showToast}
                  />
                </Suspense>
              )}

              {activeTab === 'b2b' && (
                <Suspense
                  fallback={
                    <div className="h-64 rounded-3xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] animate-pulse" />
                  }
                >
                  <LazyB2BWorkspaceView profile={profile} onToast={showToast} />
                </Suspense>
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
                  isSubscribed={isSubscribed}
                  triesLeft={triesLeft}
                  trialExhausted={trialExhausted}
                  taxPrefs={taxPrefs}
                  onChangeAccountMode={handleChangeAccountMode}
                  onOpenGuidedSetup={() => setGuidedSetupOpen(true)}
                  onOpenTaxExpert={() => setActiveTab('expert')}
                  onAddDeadlines={handleAddDeadlinesBatch}
                  onRunTaxCalculation={handleRunTaxCalculation}
                  onOpenPlans={() => setSubModalOpen(true)}
                  onUpdateProfile={handleUpdateProfile}
                  onSaveAssessment={handleSaveAssessment}
                  onNavigate={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'receipts' && (
                <Suspense
                  fallback={
                    <div className="h-64 rounded-3xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] animate-pulse" />
                  }
                >
                  <LazyReceiptVaultView
                    uid={profile.uid}
                    receipts={receipts}
                    storageReady={receiptStorageReady}
                    expenses={expenses}
                    onReceiptsChange={setReceipts}
                    onToast={showToast}
                  />
                </Suspense>
              )}

              {activeTab === 'reports' && (
                <ReportsCalendarView
                  userId={profile.uid}
                  countryCode={profile.countryCode}
                  accountMode={taxPrefs.accountMode}
                  receiptCount={receipts.length}
                  calendarItems={calendarItems}
                  exportEvents={exportEvents}
                  exportBusy={exportBusy}
                  supportTickets={supportTickets}
                  onExportCsv={handleExportCsv}
                  onExportPdf={handleExportPdf}
                  onExportPng={handleExportPng}
                  onExportQuarterlyReport={handleExportQuarterlyReport}
                  onExportAnnualReport={handleExportAnnualReport}
                  onExportTaxReadyPack={handleExportTaxReadyPack}
                  onExportReceiptIndexCsv={handleExportReceiptIndexCsv}
                  onSeedStatutoryDeadlines={handleSeedStatutoryDeadlines}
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

              {activeTab === 'expert' && (
                <Suspense
                  fallback={
                    <div className="h-64 rounded-3xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] animate-pulse" />
                  }
                >
                  <LazyAskTaxExpertView
                    uid={profile.uid}
                    email={profile.email}
                    countryCode={profile.countryCode}
                    currency={profile.defaultCurrency}
                    accountMode={taxPrefs.accountMode}
                    incomeCount={income.length}
                    expenseCount={expenses.length}
                    receiptCount={receipts.length}
                    assessmentCount={savedAssessments.length}
                  />
                </Suspense>
              )}

              {activeTab === 'profile' && (
                <Suspense
                  fallback={
                    <div className="h-64 rounded-3xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] animate-pulse" />
                  }
                >
                  <LazyProfileSettingsView
                    profile={profile}
                    accountMode={taxPrefs.accountMode}
                    isSubscribed={isSubscribed}
                    subscription={subscription}
                    triesLeft={triesLeft}
                    pointsBalance={wallet.balance}
                    onSaveProfile={handleUpdateProfile}
                    onChangeAccountMode={handleChangeAccountMode}
                    onOpenGuidedSetup={() => setGuidedSetupOpen(true)}
                    onOpenPlans={() => setSubModalOpen(true)}
                    onOpenDemo={() => setDemoOpen(true)}
                    onGoHelp={onGoHelp}
                    onGoFeedback={onGoFeedback}
                    onGoHome={onGoHome}
                    onSignOut={onSignOut}
                  />
                </Suspense>
              )}
            </>
          )}
        </main>
      </div>

      {/* Floating AI Assistant FAB */}
      {!aiOpen && (
        <div data-export-ignore="true" className="fixed bottom-6 right-6 z-50">
          <span
            aria-hidden="true"
            className="fab-ring-pulse absolute inset-0 rounded-full bg-[#CCFF33]/50 pointer-events-none"
          />
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            aria-label="Open Noryva AI Assistant"
            className="relative w-13 h-13 rounded-full bg-[#CCFF33] text-[#111418] shadow-[var(--shadow-hover)] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          >
            <MessageSquareText className="w-5 h-5" />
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
            ruleVersion={taxEstimate?.ruleVersion || 'Unselected'}
            countryName={taxEstimate?.countryName || 'Global'}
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
        countryCode={profile.countryCode}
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
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] bg-[#111418] text-white text-xs font-semibold px-5 py-3 rounded-full shadow-xl text-center"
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
      {/* Guided Setup Modal (skippable, never uses free tries) */}
      {guidedSetupOpen && (
        <Suspense fallback={null}>
          <LazyGuidedSetupModal
            open={guidedSetupOpen}
            countryCode={profile.countryCode}
            defaultCurrency={profile.defaultCurrency}
            initialPrefs={taxPrefs}
            onClose={() => setGuidedSetupOpen(false)}
            onComplete={handleCompleteGuidedSetup}
          />
        </Suspense>
      )}
    </div>
  );
}
