import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { formatDateTime } from '@/src/lib/currency';
import { DEFAULT_NGN_PLAN_PRICING, PLAN_PRICING, type PlanCadence, type TaxRuleMetadata } from '@/src/types';

interface AdminOverview {
  totalUsers: number;
  trialUsers: number;
  activeSubscriptions: number;
  subscriptionsByCadence: { weekly: number; monthly: number; quarterly: number; yearly: number };
  totalPointsConsumed: number;
  totalExports: number;
  exportCounts: { CSV: number; PDF: number; PNG: number };
  totalAiQueries: number;
  activeRulesCount: number;
  passcodeSource: 'env' | 'claimed';
}

interface AdminUserRow {
  userId: string;
  email: string;
  displayName: string;
  countryCode: string;
  defaultCurrency: string;
  planStatus: 'trial' | 'active';
  planCadence: string | null;
  creditsRemaining: number;
  pointsConsumed: number;
  pendingCreditGrant: number;
  lastActiveAt: string;
}

interface AdminLogRow {
  id: string;
  type: string;
  userId: string;
  detail: string;
  meta: string;
  createdAt: string;
}

interface AdminFeedbackRow {
  id: string;
  userId: string | null;
  type: 'Suggestion' | 'Problem' | 'Praise';
  rating: number;
  message: string;
  email: string | null;
  status: 'open' | 'resolved';
  source: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

interface AdminFeedbackCounts {
  total: number;
  open: number;
  resolved: number;
  avgRating: number;
}

interface AdminPanelProps {
  initialTab?: 'overview' | 'users' | 'rules' | 'pricing' | 'logs' | 'feedback';
  onBackToSite: () => void;
}

export function AdminPanel({ initialTab = 'overview', onBackToSite }: AdminPanelProps) {
  // Token kept strictly in React memory (never persisted to localStorage or sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [requiresSetup, setRequiresSetup] = useState(false);

  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<'overview' | 'users' | 'rules' | 'pricing' | 'logs' | 'feedback'>(initialTab);
  const [ngnPricesDraft, setNgnPricesDraft] = useState<Record<PlanCadence, string>>({
    weekly: String(DEFAULT_NGN_PLAN_PRICING.weekly),
    monthly: String(DEFAULT_NGN_PLAN_PRICING.monthly),
    quarterly: String(DEFAULT_NGN_PLAN_PRICING.quarterly),
    yearly: String(DEFAULT_NGN_PLAN_PRICING.yearly),
  });
  const [pricingPersisted, setPricingPersisted] = useState<boolean>(true);
  const [pricingBusy, setPricingBusy] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [rules, setRules] = useState<TaxRuleMetadata[]>([]);
  const [logs, setLogs] = useState<AdminLogRow[]>([]);
  const [feedbackRows, setFeedbackRows] = useState<AdminFeedbackRow[]>([]);
  const [feedbackCounts, setFeedbackCounts] = useState<AdminFeedbackCounts>({
    total: 0,
    open: 0,
    resolved: 0,
    avgRating: 0,
  });
  const [feedbackStorage, setFeedbackStorage] = useState<'supabase' | 'memory'>('supabase');
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [feedbackBusyId, setFeedbackBusyId] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [grantAmounts, setGrantAmounts] = useState<Record<string, string>>({});

  // New rule form
  const [newRule, setNewRule] = useState({
    countryCode: 'AU',
    countryName: 'Australia',
    taxYear: '2026',
    ruleVersion: 'AU-2026.1',
    effectiveDate: '2026-07-01',
    currency: 'AUD',
    status: 'draft' as 'active' | 'draft' | 'archived',
  });
  const [ruleBusy, setRuleBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Set noindex meta tag dynamically while viewing /admin
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow, noarchive';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  useEffect(() => {
    fetch('/api/admin/status')
      .then(async (r) => {
        if (!r.ok) {
          throw new Error(`Admin API returned HTTP ${r.status}. Ensure the latest deployment includes /api/index.ts.`);
        }
        return r.json();
      })
      .then((d) => setRequiresSetup(Boolean(d.requiresSetup)))
      .catch((err: unknown) => {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the admin backend API. Please verify your deployment.'
        );
      })
      .finally(() => setStatusLoading(false));
  }, []);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token || ''}`,
  });

  const parseJsonSafely = async (res: Response): Promise<Record<string, unknown>> => {
    const text = await res.text();
    try {
      return text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      return { error: `Unexpected server response (HTTP ${res.status}).` };
    }
  };

  const loadAdminData = async (activeToken?: string) => {
    const t = activeToken || token;
    if (!t) return;
    setDataLoading(true);
    try {
      const headers = { Authorization: `Bearer ${t}` };
      const [ovRes, uRes, rRes, lRes, fbRes, prRes] = await Promise.all([
        fetch('/api/admin/overview', { headers }),
        fetch('/api/admin/users', { headers }),
        fetch('/api/admin/tax-rules', { headers }),
        fetch('/api/admin/logs', { headers }),
        fetch('/api/admin/feedback', { headers }),
        fetch('/api/admin/pricing', { headers }),
      ]);
      if (ovRes.status === 401) {
        setToken(null);
        return;
      }
      const [ov, us, ru, lo, fb, pr] = await Promise.all([
        parseJsonSafely(ovRes),
        parseJsonSafely(uRes),
        parseJsonSafely(rRes),
        parseJsonSafely(lRes),
        parseJsonSafely(fbRes),
        parseJsonSafely(prRes),
      ]);
      if (ovRes.ok) setOverview(ov as unknown as AdminOverview);
      if (uRes.ok) setUsers((us.users as AdminUserRow[]) || []);
      if (rRes.ok) setRules((ru.rules as TaxRuleMetadata[]) || []);
      if (lRes.ok) setLogs((lo.logs as AdminLogRow[]) || []);
      if (fbRes.ok) {
        setFeedbackRows((fb.feedback as AdminFeedbackRow[]) || []);
        if (fb.counts) setFeedbackCounts(fb.counts as AdminFeedbackCounts);
        if (fb.storage === 'memory' || fb.storage === 'supabase') setFeedbackStorage(fb.storage);
      }
      if (prRes.ok && pr.ngnPrices && typeof pr.ngnPrices === 'object') {
        const np = pr.ngnPrices as Partial<Record<PlanCadence, number>>;
        setNgnPricesDraft({
          weekly: String(np.weekly ?? DEFAULT_NGN_PLAN_PRICING.weekly),
          monthly: String(np.monthly ?? DEFAULT_NGN_PLAN_PRICING.monthly),
          quarterly: String(np.quarterly ?? DEFAULT_NGN_PLAN_PRICING.quarterly),
          yearly: String(np.yearly ?? DEFAULT_NGN_PLAN_PRICING.yearly),
        });
        setPricingPersisted(Boolean(pr.persistedToDb));
      }
    } catch {
      setFeedback('Could not load admin data from the server.');
    } finally {
      setDataLoading(false);
    }
  };

  const handleSaveNgnPricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPricingBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/pricing', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          ngnPrices: {
            weekly: Number(ngnPricesDraft.weekly),
            monthly: Number(ngnPricesDraft.monthly),
            quarterly: Number(ngnPricesDraft.quarterly),
            yearly: Number(ngnPricesDraft.yearly),
          },
        }),
      });
      const data = await parseJsonSafely(res);
      if (!res.ok) {
        setFeedback(typeof data.error === 'string' ? data.error : 'Could not update NGN pricing.');
        return;
      }
      setPricingPersisted(Boolean(data.persistedToDb));
      setFeedback(
        typeof data.warning === 'string'
          ? data.warning
          : 'NGN plan prices updated successfully.'
      );
      await loadAdminData(token);
    } catch {
      setFeedback('Unable to save NGN pricing right now.');
    } finally {
      setPricingBusy(false);
    }
  };

  useEffect(() => {
    if (token) loadAdminData(token);
  }, [token]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.length < 8) {
      setAuthError('Choose a passcode with at least 8 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passcode }),
      });
      const data = await parseJsonSafely(res);
      if (!res.ok) {
        setAuthError(String(data.error || 'Could not initialize admin passcode.'));
        return;
      }
      setRequiresSetup(false);
      setToken(String(data.token));
      setPasscode('');
      setConfirmPasscode('');
    } catch {
      setAuthError('Unable to reach /api/admin/setup.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await parseJsonSafely(res);
      if (!res.ok) {
        setAuthError(String(data.error || 'Authentication failed.'));
        return;
      }
      setToken(String(data.token));
      setPasscode('');
    } catch {
      setAuthError('Unable to reach /api/admin/login.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGrantCredits = async (userId: string) => {
    const delta = Number(grantAmounts[userId] || '10');
    const res = await fetch(`/api/admin/users/${userId}/credits`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ delta, reason: 'admin_panel_adjustment' }),
    });
    const data = await parseJsonSafely(res);
    if (res.ok) {
      setFeedback(`Adjusted credits by ${delta > 0 ? `+${delta}` : delta}.`);
      setGrantAmounts((p) => ({ ...p, [userId]: '' }));
      await loadAdminData();
    } else {
      setFeedback(String(data.error || 'Failed to adjust credits.'));
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setRuleBusy(true);
    try {
      const res = await fetch('/api/admin/tax-rules', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ...newRule,
          taxYear: Number(newRule.taxYear),
        }),
      });
      const data = await parseJsonSafely(res);
      if (res.ok) {
        setFeedback(`Created rule ${newRule.ruleVersion}.`);
        await loadAdminData();
      } else {
        setFeedback(String(data.error || 'Failed to create tax rule.'));
      }
    } finally {
      setRuleBusy(false);
    }
  };

  const handleToggleRuleStatus = async (rule: TaxRuleMetadata, nextStatus: 'active' | 'draft' | 'archived') => {
    const res = await fetch(`/api/admin/tax-rules/${rule.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await parseJsonSafely(res);
    if (res.ok) {
      setFeedback(`Rule ${rule.ruleVersion} updated to ${nextStatus}.`);
      await loadAdminData();
    } else {
      setFeedback(String(data.error || 'Failed to update tax rule.'));
    }
  };

  const handleToggleFeedbackStatus = async (item: AdminFeedbackRow) => {
    const nextStatus: 'open' | 'resolved' = item.status === 'resolved' ? 'open' : 'resolved';
    setFeedbackBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/feedback/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await parseJsonSafely(res);
      if (res.ok) {
        setFeedback(`Feedback marked as ${nextStatus}.`);
        await loadAdminData();
      } else {
        setFeedback(String(data.error || 'Failed to update feedback status.'));
      }
    } finally {
      setFeedbackBusyId(null);
    }
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#EAB308]" />
      </div>
    );
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] border-t-2 border-t-[#EAB308] rounded-2xl p-8">
          <div className="flex items-center justify-between mb-6">
            <BrandMark />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={onBackToSite}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 mb-2">
            <Lock className="w-4 h-4 text-[#EAB308]" />
            <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
              {requiresSetup ? 'Claim Admin Passcode' : 'Authorized Admin Login'}
            </h1>
          </div>

          <p className="text-xs text-[var(--text-secondary)] mb-6 leading-relaxed">
            {requiresSetup
              ? 'ADMIN_PASSCODE is not yet configured in environment secrets. Set an initial operator passcode below (locked automatically once saved), or configure ADMIN_PASSCODE in Settings > Secrets.'
              : 'Isolated /admin/login route. Access is rate-limited, role-verified server-side, and excluded from search indexing.'}
          </p>

          <form onSubmit={requiresSetup ? handleSetup : handleLogin} className="space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {requiresSetup ? 'New Admin Passcode (min 8 chars)' : 'Admin Passcode'}
              </span>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                autoComplete={requiresSetup ? 'new-password' : 'current-password'}
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>

            {requiresSetup && (
              <label className="block">
                <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Confirm Passcode</span>
                <input
                  type="password"
                  required
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  autoComplete="new-password"
                  className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
            )}

            {authError && (
              <div className="p-3 text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full h-11 bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-60 text-[#0F172A] text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              {requiresSetup ? 'Set Passcode & Enter Console' : 'Unlock Admin Console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <BrandMark variant="auto" />
            <span className="text-xs text-[var(--text-secondary)]">Internal Admin Console</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => loadAdminData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-lg cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onBackToSite}
              className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] rounded-lg cursor-pointer transition-colors"
            >
              Exit
            </button>
            <button
              type="button"
              onClick={() => setToken(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[#EAB308] rounded-lg cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        {/* Nav Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl">
            {(
              [
                ['overview', 'Overview'],
                ['users', 'Users & Credits'],
                ['rules', 'Tax Rule Versions'],
                ['pricing', 'NGN Pricing'],
                ['feedback', `Feedback${feedbackCounts.open > 0 ? ` (${feedbackCounts.open})` : ''}`],
                ['logs', 'AI & Export Logs'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  tab === key
                    ? 'bg-[#CCFF33] text-[#111418] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {overview && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              Auth source: {overview.passcodeSource === 'env' ? 'ADMIN_PASSCODE secret' : 'First-run claimed hash'}
            </span>
          )}
        </div>

        {feedback && (
          <div className="px-4 py-2.5 bg-[#10B981]/12 border border-[#10B981]/30 text-[#047857] dark:text-[#6EE7B7] text-xs font-medium rounded-lg">
            {feedback}
          </div>
        )}

        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
                <p className="eyebrow-label">Total Workspace Users</p>
                <p className="font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums mt-2">{overview.totalUsers}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">{overview.trialUsers} on free trial</p>
              </div>
              <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
                <p className="eyebrow-label">Active Subscriptions</p>
                <p className="font-display text-3xl font-bold text-[#10B981] tabular-nums mt-2">{overview.activeSubscriptions}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                  W:{overview.subscriptionsByCadence.weekly} · M:{overview.subscriptionsByCadence.monthly} · Q:{overview.subscriptionsByCadence.quarterly} · Y:{overview.subscriptionsByCadence.yearly}
                </p>
              </div>
              <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
                <p className="eyebrow-label">Points Consumed</p>
                <p className="font-display text-3xl font-bold text-[#D97706] dark:text-[#FBBF24] tabular-nums mt-2">{overview.totalPointsConsumed}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">{overview.totalAiQueries} AI queries logged</p>
              </div>
              <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-xl p-5">
                <p className="eyebrow-label">Total Exports</p>
                <p className="font-display text-3xl font-bold text-[var(--accent-cobalt)] tabular-nums mt-2">{overview.totalExports}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                  CSV:{overview.exportCounts.CSV} · PDF:{overview.exportCounts.PDF} · PNG:{overview.exportCounts.PNG}
                </p>
              </div>
            </div>

            <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)] mb-2">Active Jurisdiction Coverage</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {overview.activeRulesCount} active tax rule versions served to workspace clients. Updates made in the Tax Rule Versions tab synchronize automatically with the Tax Centre.
              </p>
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[var(--border-hairline)]">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">User &amp; Credit Management</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Shows active workspace sessions synced with this server instance.
              </p>
            </div>
            {users.length === 0 ? (
              <p className="p-10 text-center text-sm text-[var(--text-secondary)]">
                No workspace users have synced yet. Sign into the workspace to inspect live accounts here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">User</th>
                      <th className="py-3 px-4 text-left font-medium">Region</th>
                      <th className="py-3 px-4 text-left font-medium">Plan</th>
                      <th className="py-3 px-4 text-right font-medium">Remaining</th>
                      <th className="py-3 px-4 text-right font-medium">Consumed</th>
                      <th className="py-3 px-4 text-right font-medium">Adjust Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {users.map((u) => (
                      <tr key={u.userId} className="hover:bg-[var(--bg-panel-subtle)]/60 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[var(--text-primary)]">{u.displayName}</p>
                          <p className="text-[var(--text-secondary)]">{u.email || u.userId}</p>
                        </td>
                        <td className="py-3 px-4 text-[var(--text-primary)]">{u.countryCode} · {u.defaultCurrency}</td>
                        <td className="py-3 px-4 font-medium">
                          {u.planStatus === 'active' ? (
                            <span className="text-[#10B981]">Active ({u.planCadence})</span>
                          ) : (
                            <span className="text-[var(--text-secondary)]">Trial</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold text-[var(--text-primary)]">{u.creditsRemaining}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-[var(--text-secondary)]">{u.pointsConsumed}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              placeholder="+10"
                              value={grantAmounts[u.userId] ?? ''}
                              onChange={(e) => setGrantAmounts((p) => ({ ...p, [u.userId]: e.target.value }))}
                              className="w-16 h-8 px-2 text-xs tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleGrantCredits(u.userId)}
                              className="h-8 px-2.5 bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] font-semibold rounded inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Coins className="w-3 h-3" />
                              Apply
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'rules' && (
          <div className="space-y-6">
            <form onSubmit={handleCreateRule} className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-5 grid grid-cols-2 md:grid-cols-7 gap-3 items-end">
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Country</span>
                <input
                  required
                  maxLength={2}
                  value={newRule.countryCode}
                  onChange={(e) => setNewRule((p) => ({ ...p, countryCode: e.target.value.toUpperCase() }))}
                  className="w-full h-9 px-2.5 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Name</span>
                <input
                  required
                  value={newRule.countryName}
                  onChange={(e) => setNewRule((p) => ({ ...p, countryName: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Tax Year</span>
                <input
                  type="number"
                  required
                  value={newRule.taxYear}
                  onChange={(e) => setNewRule((p) => ({ ...p, taxYear: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Rule Version</span>
                <input
                  required
                  value={newRule.ruleVersion}
                  onChange={(e) => setNewRule((p) => ({ ...p, ruleVersion: e.target.value }))}
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Effective Date</span>
                <input
                  type="date"
                  required
                  value={newRule.effectiveDate}
                  onChange={(e) => setNewRule((p) => ({ ...p, effectiveDate: e.target.value }))}
                  className="w-full h-9 px-2 text-xs bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">Currency</span>
                <input
                  required
                  maxLength={3}
                  value={newRule.currency}
                  onChange={(e) => setNewRule((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </label>
              <button
                type="submit"
                disabled={ruleBusy}
                className="h-9 bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Rule
              </button>
            </form>

            <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">Jurisdiction</th>
                      <th className="py-3 px-4 text-left font-medium">Tax Year</th>
                      <th className="py-3 px-4 text-left font-medium">Rule Version</th>
                      <th className="py-3 px-4 text-left font-medium">Effective Date</th>
                      <th className="py-3 px-4 text-left font-medium">Status</th>
                      <th className="py-3 px-4 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {rules.map((r) => (
                      <tr key={r.id} className="hover:bg-[var(--bg-panel-subtle)]/60 transition-colors">
                        <td className="py-3 px-4 font-medium text-[var(--text-primary)]">{r.countryName} ({r.countryCode})</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-primary)]">{r.taxYear}</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-primary)]">{r.ruleVersion}</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)]">{r.effectiveDate}</td>
                        <td className="py-3 px-4 font-medium">
                          <span
                            className={
                              r.status === 'active'
                                ? 'text-[#10B981]'
                                : r.status === 'draft'
                                  ? 'text-[#D97706] dark:text-[#FBBF24]'
                                  : 'text-[var(--text-secondary)]'
                            }
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {(['active', 'draft', 'archived'] as const)
                            .filter((st) => st !== r.status)
                            .map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleToggleRuleStatus(r, st)}
                                className="text-[11px] font-medium text-[var(--accent-cobalt)] hover:underline cursor-pointer capitalize"
                              >
                                Set {st}
                              </button>
                            ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'feedback' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="noryva-card p-5">
                <p className="eyebrow-label">Total Feedback</p>
                <p className="font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
                  {feedbackCounts.total}
                </p>
              </div>
              <div className="noryva-card p-5">
                <p className="eyebrow-label">Open</p>
                <p className="font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
                  {feedbackCounts.open}
                </p>
              </div>
              <div className="noryva-card p-5">
                <p className="eyebrow-label">Resolved</p>
                <p className="font-display text-3xl font-bold text-[#059669] dark:text-[#34D399] tabular-nums mt-2">
                  {feedbackCounts.resolved}
                </p>
              </div>
              <div className="noryva-card p-5">
                <p className="eyebrow-label">Avg. Rating</p>
                <p className="font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums mt-2">
                  {feedbackCounts.total > 0 ? `${feedbackCounts.avgRating}/5` : '—'}
                </p>
              </div>
            </div>

            <div className="noryva-card overflow-hidden">
              <div className="p-5 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    User Feedback
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Admin-only view.{' '}
                    {feedbackStorage === 'supabase'
                      ? 'Stored in Supabase PostgreSQL with Row Level Security.'
                      : 'Currently using temporary server memory until the Supabase feedback table is created.'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] shrink-0">
                  {(['all', 'open', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFeedbackFilter(st)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-full capitalize cursor-pointer transition-colors ${
                        feedbackFilter === st
                          ? 'bg-[#CCFF33] text-[#111418] font-bold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {feedbackRows.filter((r) => feedbackFilter === 'all' || r.status === feedbackFilter).length === 0 ? (
                <p className="p-10 text-center text-sm text-[var(--text-secondary)]">
                  No {feedbackFilter === 'all' ? '' : `${feedbackFilter} `}feedback submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {feedbackRows
                    .filter((r) => feedbackFilter === 'all' || r.status === feedbackFilter)
                    .map((item) => (
                      <div key={item.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]">
                              {item.type}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[var(--text-primary)] tabular-nums">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= item.rating
                                      ? 'fill-current text-[#111418] dark:text-[#CCFF33]'
                                      : 'text-[var(--border-strong)]'
                                  }`}
                                />
                              ))}
                              <span className="ml-1">{item.rating}/5</span>
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                                item.status === 'resolved'
                                  ? 'bg-[#059669]/12 text-[#059669] dark:text-[#34D399]'
                                  : 'bg-[#CCFF33] text-[#111418]'
                              }`}
                            >
                              {item.status}
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                              {formatDateTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-[var(--text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                            {item.message}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {item.email ? `Email: ${item.email}` : 'No email provided'}
                            {item.source ? ` · Source: ${item.source}` : ''}
                            {item.resolvedAt ? ` · Resolved ${formatDateTime(item.resolvedAt)}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={feedbackBusyId === item.id}
                          onClick={() => handleToggleFeedbackStatus(item)}
                          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full shrink-0 cursor-pointer disabled:opacity-60 transition-opacity hover:opacity-90 ${
                            item.status === 'resolved'
                              ? 'border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] text-[var(--text-primary)]'
                              : 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                          }`}
                        >
                          {feedbackBusyId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {item.status === 'resolved' ? 'Reopen' : 'Mark resolved'}
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'pricing' && (
          <form
            onSubmit={handleSaveNgnPricing}
            className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 space-y-5 max-w-2xl"
          >
            <div>
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Nigeria (NGN) Subscription Prices
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Only administrators can edit these amounts. Nigerian accounts see the USD list price
                and confirm these NGN amounts before paying via Paystack. All other countries are
                charged in USD.
              </p>
            </div>

            {!pricingPersisted && (
              <div className="p-3 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                Using in-memory storage. Run <code className="font-mono">docs/NGN_PRICING_SQL.sql</code> in Supabase to persist edits across server restarts.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(['weekly', 'monthly', 'quarterly', 'yearly'] as PlanCadence[]).map((cadence) => (
                <label key={cadence} className="block space-y-1.5">
                  <span className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                    <span>{PLAN_PRICING[cadence].label}</span>
                    <span className="text-[var(--text-secondary)] tabular-nums">
                      USD ${PLAN_PRICING[cadence].priceUsd}
                    </span>
                  </span>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-secondary)]">
                      ₦
                    </span>
                    <input
                      type="number"
                      min={100}
                      max={100000000}
                      step={1}
                      required
                      value={ngnPricesDraft[cadence]}
                      onChange={(e) =>
                        setNgnPricesDraft((prev) => ({ ...prev, [cadence]: e.target.value }))
                      }
                      className="w-full h-11 pl-8 pr-3 text-sm tabular-nums bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
                    />
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pricingBusy}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {pricingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save NGN Prices
              </button>
            </div>
          </form>
        )}

        {tab === 'logs' && (
          <div className="bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-[var(--border-hairline)]">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">AI &amp; Export Audit Logs</h2>
            </div>
            {logs.length === 0 ? (
              <p className="p-10 text-center text-sm text-[var(--text-secondary)]">
                No AI, export, or administrative events recorded in this session yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                    <tr>
                      <th className="py-3 px-4 text-left font-medium">Time</th>
                      <th className="py-3 px-4 text-left font-medium">Type</th>
                      <th className="py-3 px-4 text-left font-medium">Detail</th>
                      <th className="py-3 px-4 text-left font-medium">Actor</th>
                      <th className="py-3 px-4 text-right font-medium">Meta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {logs.map((l) => (
                      <tr key={l.id} className="hover:bg-[var(--bg-panel-subtle)]/60 transition-colors">
                        <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                          {formatDateTime(l.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[var(--text-primary)]">{l.type}</td>
                        <td className="py-3 px-4 text-[var(--text-primary)]">{l.detail}</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)]">{l.userId.slice(0, 12)}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-[var(--text-secondary)]">{l.meta}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
