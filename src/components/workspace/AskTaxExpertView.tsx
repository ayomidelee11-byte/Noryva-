import { useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { supabase } from '@/src/lib/supabase';
import {
  loadExpertWaitlistLocal,
  saveExpertWaitlistLocal,
  type AccountMode,
} from '@/src/lib/workspacePrefs';
import type { CountryCode, CurrencyCode } from '@/src/types';

interface AskTaxExpertViewProps {
  uid: string;
  email: string;
  countryCode: CountryCode | '';
  currency: CurrencyCode | '';
  accountMode: AccountMode;
  incomeCount: number;
  expenseCount: number;
  receiptCount: number;
  assessmentCount: number;
}

const SHARE_SCOPES = [
  { id: 'income_summary', label: 'Income totals & category summary', detail: 'Aggregated figures only, no full bank details.' },
  { id: 'expense_ledger', label: 'Deductible expense ledger', detail: 'Vendors, amounts, dates, and deductibility flags.' },
  { id: 'receipt_vault', label: 'Selected Receipt Vault files', detail: 'Only files you explicitly approve for review.' },
  { id: 'saved_assessments', label: 'Saved tax estimate snapshots', detail: 'Rule versions, formulas, and calculation dates.' },
] as const;

export function AskTaxExpertView({
  uid,
  email,
  countryCode,
  currency,
  accountMode,
  incomeCount,
  expenseCount,
  receiptCount,
  assessmentCount,
}: AskTaxExpertViewProps) {
  const existing = loadExpertWaitlistLocal(uid);
  const [selected, setSelected] = useState<string[]>(
    existing?.selectedScopes || ['income_summary', 'saved_assessments']
  );
  const [note, setNote] = useState(existing?.note || '');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(Boolean(existing));
  const [error, setError] = useState<string | null>(null);

  const toggleScope = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleJoinWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        uid,
        email,
        accountMode,
        countryCode,
        currency,
        selectedScopes: selected,
        note: note.trim().slice(0, 400),
      };
      // Save early-access preference server-side if configured; never share actual ledger data.
      try {
        const { data } = await supabase.auth.getSession();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (data.session?.access_token) {
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
        await fetch('/api/tax-expert/waitlist', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            accountMode,
            countryCode,
            selectedScopes: selected,
            note: payload.note,
          }),
        });
      } catch {
        // Store locally if offline or endpoint not yet live
      }
      saveExpertWaitlistLocal(payload);
      setSubmitted(true);
    } catch {
      setError('Could not save your early-access request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Ask a Tax Expert · Coming soon
          </p>
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] tracking-tight mt-0.5">
            Verified tax professional review
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
            This feature is <strong className="text-[var(--text-primary)]">Coming soon</strong> while we onboard licensed, verified tax partners. No records are shared with anyone today.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold shrink-0 w-fit">
          <Lock className="w-3.5 h-3.5" />
          Coming soon
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 noryva-card p-6 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                Preview: choose what you would share
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                When partner reviews launch, you stay in full control of every shared item.
              </p>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
            {SHARE_SCOPES.map((scope) => {
              const checked = selected.includes(scope.id);
              const countText =
                scope.id === 'income_summary'
                  ? `${incomeCount} income rows`
                  : scope.id === 'expense_ledger'
                    ? `${expenseCount} expense rows`
                    : scope.id === 'receipt_vault'
                      ? `${receiptCount} receipt files`
                      : `${assessmentCount} saved snapshots`;
              return (
                <label
                  key={scope.id}
                  className="flex items-start gap-3 p-4 hover:bg-[var(--bg-panel-subtle)]/60 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleScope(scope.id)}
                    className="mt-1 w-4 h-4 accent-[#111418] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{scope.label}</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{scope.detail}</p>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] tabular-nums shrink-0">
                    {countText}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--text-primary)]" />
            <p>
              Noryva does not auto-share your data or process expert review fees yet. Checking boxes above only previews your preferred scope and saves it with an optional early-access request.
            </p>
          </div>
        </div>

        <form onSubmit={handleJoinWaitlist} className="lg:col-span-5 noryva-card p-6 space-y-4 h-fit">
          <h2 className="font-display text-base font-extrabold text-[var(--text-primary)]">
            Notify me when partners launch
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Leave an optional note about the type of review you need (e.g., personal income reliefs, corporate tax exemptions, VAT/GST, withholding tax, or capital gains).
          </p>

          <label className="block">
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Optional question or topic
            </span>
            <textarea
              rows={4}
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Confirm which deductions and filing dates apply to my income or business this year."
              className="w-full p-3 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] resize-none"
            />
          </label>

          {error && (
            <p className="text-xs font-medium text-[var(--accent-danger)]">{error}</p>
          )}

          {submitted ? (
            <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)] text-xs space-y-1.5">
              <p className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Early-access request saved
              </p>
              <p className="text-[var(--text-secondary)]">
                We noted your interest for <strong className="text-[var(--text-primary)]">{accountMode}</strong> reviews{countryCode ? <> in <strong className="text-[var(--text-primary)]">{countryCode}</strong></> : ''}. No records were shared.
              </p>
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-5 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Join early-access list'}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
export default AskTaxExpertView;
