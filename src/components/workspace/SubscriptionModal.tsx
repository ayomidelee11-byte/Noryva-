import { useState } from 'react';
import { Check, Clock, Coins, Loader2, ShieldCheck, X } from 'lucide-react';
import { formatDateShort, formatDateTime } from '@/src/lib/currency';
import { PLAN_CARD_META, PLAN_ORDER } from '@/src/lib/planLimits';
import {
  PLAN_PRICING,
  type CreditLedgerEntry,
  type CreditWallet,
  type PlanCadence,
  type SubscriptionRecord,
} from '@/src/types';

interface SubscriptionModalProps {
  open: boolean;
  onClose: () => void;
  wallet: CreditWallet;
  creditLedger: CreditLedgerEntry[];
  subscription: SubscriptionRecord | null;
  initialPlan?: PlanCadence | null;
  onActivatePlan: (cadence: PlanCadence) => Promise<void>;
}

export function SubscriptionModal({
  open,
  onClose,
  wallet,
  creditLedger,
  subscription,
  initialPlan,
  onActivatePlan,
}: SubscriptionModalProps) {
  const [tab, setTab] = useState<'plans' | 'ledger'>(initialPlan ? 'plans' : wallet.balance === 0 ? 'plans' : 'plans');
  const [activating, setActivating] = useState<PlanCadence | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const isSubscribed = subscription?.status === 'active';

  const handleActivate = async (cadence: PlanCadence) => {
    setActivating(cadence);
    setNotice(null);
    try {
      await onActivatePlan(cadence);
      setNotice(`${PLAN_PRICING[cadence].label} All-Access plan activated. Full platform access is unlocked.`);
    } finally {
      setActivating(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-panel)] rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="bg-[#101E32] dark:bg-[#0B0F14] text-white px-6 py-5 flex items-center justify-between shrink-0 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold">Subscription &amp; Trial Points</h2>
            <p className="text-xs text-[#CBD5E1] mt-0.5">
              {isSubscribed
                ? `All-Access Active · ${PLAN_PRICING[subscription.planCadence].label} · Renews ${formatDateShort(subscription.renewalDate.slice(0, 10))}`
                : `${wallet.balance} / ${wallet.initialAllocation} Trial Points remaining`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#CBD5E1] hover:bg-white/10 rounded-lg cursor-pointer"
            aria-label="Close subscription modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 border-b border-[var(--border-hairline)] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'plans'
                ? 'border-[#EAB308] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            All-Access Plans
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'ledger'
                ? 'border-[#EAB308] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Points Ledger ({creditLedger.length})
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {!isSubscribed && wallet.balance === 0 && (
            <div className="p-4 rounded-xl bg-[#EAB308]/10 border border-[#EAB308]/35 text-xs text-[#92400E] dark:text-[#FDE68A]">
              Your 60 free trial points have been used. Choose any All-Access billing cadence below to continue running AI explanations, tax estimates, and PDF/PNG exports.
            </div>
          )}

          {notice && (
            <div className="p-3.5 rounded-xl bg-[#10B981]/12 border border-[#10B981]/30 text-xs font-medium text-[#047857] dark:text-[#6EE7B7]">
              {notice}
            </div>
          )}

          {tab === 'plans' ? (
            <>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Active subscriptions unlock full access to all platform features during the billing period. Switch cadences any time.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {PLAN_ORDER.map((cadence) => {
                  const plan = PLAN_PRICING[cadence];
                  const meta = PLAN_CARD_META[cadence];
                  const isCurrent = isSubscribed && subscription?.planCadence === cadence;
                  const isSelected = initialPlan === cadence;
                  const isYearly = cadence === 'yearly';
                  return (
                    <div
                      key={cadence}
                      className={`rounded-xl p-5 border flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-[#10B981]/8 border-[#10B981]'
                          : isSelected || isYearly
                            ? 'bg-[var(--bg-panel-subtle)] border-[#EAB308]'
                            : 'bg-[var(--bg-panel)] border-[var(--border-hairline)]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="font-display text-base font-bold text-[var(--text-primary)]">{plan.label}</h3>
                          <div className="flex items-center gap-2">
                            {meta.badge && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EAB308] text-[#0F172A]">
                                {meta.badge}
                              </span>
                            )}
                            {plan.savingsTag && (
                              <span className="text-xs font-semibold text-[#10B981]">{plan.savingsTag}</span>
                            )}
                          </div>
                        </div>
                        <p className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                          ${plan.priceUsd}{' '}
                          <span className="text-xs font-normal text-[var(--text-secondary)]">USD {plan.periodLabel}</span>
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-2 mb-4">{plan.description}</p>
                        <ul className="space-y-1.5 text-xs mb-5">
                          {meta.features.map((item) => (
                            <li key={item.text} className="flex items-start gap-2">
                              {item.comingSoon ? (
                                <Clock className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                              )}
                              <span className={item.comingSoon ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}>
                                {item.text}
                                {item.comingSoon && (
                                  <span className="ml-1 text-[11px] italic text-[var(--text-secondary)]">Coming soon</span>
                                )}
                                {item.note && (
                                  <span className="block text-[11px] italic text-[var(--text-secondary)]">{item.note}</span>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        disabled={activating !== null || isCurrent}
                        onClick={() => handleActivate(cadence)}
                        className={`w-full py-2.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                          isCurrent
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A]'
                        }`}
                      >
                        {activating === cadence && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {isCurrent ? 'Current Active Plan' : meta.ctaLabel}
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                Demo billing activation updates your Firestore subscription record immediately with zero real card charges.
              </p>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-4 bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-xl text-xs">
                <Coins className="w-5 h-5 text-[#EAB308] shrink-0" />
                <div>
                  <p className="font-semibold text-[var(--text-primary)] tabular-nums">
                    Current balance: {wallet.balance} points · Total spent: {wallet.totalSpent} points
                  </p>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    AI question: 2 pts · Tax snapshot: 5 pts · PDF export: 3 pts · PNG capture: 2 pts · CSV export: Free
                  </p>
                </div>
              </div>

              {creditLedger.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)] py-6 text-center">No ledger entries recorded yet.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                    <tr>
                      <th className="py-2 text-left font-medium">Event</th>
                      <th className="py-2 text-left font-medium">Date</th>
                      <th className="py-2 text-right font-medium">Change</th>
                      <th className="py-2 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {creditLedger.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 pr-3 text-[var(--text-primary)] font-medium">{entry.reason}</td>
                        <td className="py-2.5 pr-3 text-[var(--text-secondary)] whitespace-nowrap tabular-nums">
                          {formatDateTime(entry.createdAt)}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right tabular-nums font-semibold ${
                            entry.delta >= 0 ? 'text-[#10B981]' : 'text-[#D97706] dark:text-[#FBBF24]'
                          }`}
                        >
                          {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                        </td>
                        <td className="py-2.5 text-right tabular-nums text-[var(--text-primary)]">
                          {entry.balanceAfter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
