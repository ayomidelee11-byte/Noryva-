import { useEffect, useState } from 'react';
import { Check, Clock, Coins, ExternalLink, Loader2, ShieldCheck, X } from 'lucide-react';
import { formatDateShort, formatDateTime } from '@/src/lib/currency';
import { getPaystackConfig, type PaystackConfigInfo } from '@/src/lib/paystack';
import {
  isSubscriptionActive,
  isSubscriptionExpired,
  PLAN_CARD_META,
  PLAN_ORDER,
} from '@/src/lib/planLimits';
import {
  DEFAULT_NGN_PLAN_PRICING,
  getTrialTriesLeft,
  PLAN_PRICING,
  TRIAL_COST_PER_TRY,
  TRIAL_TOTAL_TRIES,
  type CountryCode,
  type CreditLedgerEntry,
  type CreditWallet,
  type PlanCadence,
  type SubscriptionRecord,
} from '@/src/types';

interface SubscriptionModalProps {
  open: boolean;
  onClose: () => void;
  countryCode: CountryCode | '';
  wallet: CreditWallet;
  creditLedger: CreditLedgerEntry[];
  subscription: SubscriptionRecord | null;
  initialPlan?: PlanCadence | null;
  onStartCheckout: (cadence: PlanCadence) => Promise<{ authorizationUrl?: string; openedNewTab?: boolean }>;
}

export function SubscriptionModal({
  open,
  onClose,
  countryCode,
  wallet,
  creditLedger,
  subscription,
  initialPlan,
  onStartCheckout,
}: SubscriptionModalProps) {
  const [tab, setTab] = useState<'plans' | 'ledger'>('plans');
  const [busyPlan, setBusyPlan] = useState<PlanCadence | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<PlanCadence | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutLink, setCheckoutLink] = useState<string | null>(null);
  const [paystackConfig, setPaystackConfig] = useState<PaystackConfigInfo | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab('plans');
    setConfirmPlan(null);
    setErrorMsg(null);
    setCheckoutLink(null);
    getPaystackConfig()
      .then((cfg) => setPaystackConfig(cfg))
      .catch(() => setPaystackConfig(null));
  }, [open]);

  if (!open) return null;

  const isSubscribed = isSubscriptionActive(subscription);
  const isExpired = isSubscriptionExpired(subscription);
  const isNigeria = countryCode === 'NG';
  const ngnPrices = paystackConfig?.ngnPrices || DEFAULT_NGN_PLAN_PRICING;
  const triesLeft = getTrialTriesLeft(wallet.balance);

  const handleCheckout = async (cadence: PlanCadence) => {
    setBusyPlan(cadence);
    setErrorMsg(null);
    setCheckoutLink(null);
    try {
      const result = await onStartCheckout(cadence);
      if (result.authorizationUrl && result.openedNewTab) {
        setCheckoutLink(result.authorizationUrl);
      }
      setConfirmPlan(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Paystack checkout.');
    } finally {
      setBusyPlan(null);
    }
  };

  const handlePlanClick = (cadence: PlanCadence) => {
    setErrorMsg(null);
    setCheckoutLink(null);
    if (isNigeria) {
      setConfirmPlan(cadence);
      return;
    }
    void handleCheckout(cadence);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div className="bg-[var(--bg-panel)] rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="bg-[#111418] dark:bg-[#0D1326] text-white px-6 py-5 flex items-center justify-between shrink-0 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-extrabold">Subscription &amp; Free Tries</h2>
            <p className="text-xs text-[#AEB6D0] mt-0.5">
              {isSubscribed && subscription
                ? `Active · ${PLAN_PRICING[subscription.planCadence].label} · Expires ${formatDateShort(subscription.renewalDate.slice(0, 10))}`
                : isExpired && subscription
                  ? `${PLAN_PRICING[subscription.planCadence].label} expired on ${formatDateShort(subscription.renewalDate.slice(0, 10))}`
                  : `${triesLeft} of ${TRIAL_TOTAL_TRIES} free ${triesLeft === 1 ? 'try' : 'tries'} left (${wallet.balance} points)`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#AEB6D0] hover:bg-white/10 rounded-full cursor-pointer"
            aria-label="Close subscription modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-[var(--border-hairline)] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`px-4 py-1.5 text-xs font-bold rounded-full transition-colors cursor-pointer ${
              tab === 'plans'
                ? 'bg-[#CCFF33] text-[#111418]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]'
            }`}
          >
            Plans
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`px-4 py-1.5 text-xs font-bold rounded-full transition-colors cursor-pointer ${
              tab === 'ledger'
                ? 'bg-[#CCFF33] text-[#111418]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]'
            }`}
          >
            Points Ledger ({creditLedger.length})
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {isExpired && subscription && (
            <div className="p-4 rounded-2xl bg-[#CCFF33] text-[#111418] text-xs font-semibold">
              Your {PLAN_PRICING[subscription.planCadence].label} plan expired on{' '}
              {formatDateShort(subscription.renewalDate.slice(0, 10))}. Paid features are locked
              until you choose a plan again.
            </div>
          )}

          {!isSubscribed && !isExpired && triesLeft === 0 && (
            <div className="p-4 rounded-2xl bg-[var(--accent-danger-soft)] text-xs font-semibold text-[var(--accent-danger)]">
              You&apos;ve used your 3 free tries. Choose a plan to continue.
            </div>
          )}

          {!isSubscribed && initialPlan && (
            <div className="p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]">
              Selected plan: <strong>{PLAN_PRICING[initialPlan].label}</strong> ($
              {PLAN_PRICING[initialPlan].priceUsd} {PLAN_PRICING[initialPlan].periodLabel}). Click{' '}
              <strong>{PLAN_CARD_META[initialPlan].ctaLabel}</strong> below to continue to Paystack
              checkout.
            </div>
          )}

          {paystackConfig && paystackConfig.mode === 'test' && (
            <div className="p-3 rounded-2xl bg-[var(--bg-surface-secondary)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
              Paystack is running in <strong>test mode</strong>. No real money is charged when
              testing checkout.
            </div>
          )}

          {paystackConfig && !paystackConfig.configured && (
            <div className="p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]">
              Paystack checkout is waiting for server configuration (
              <code className="text-[11px]">PAYSTACK_SECRET_KEY</code>). Add your Paystack test
              secret key in your server environment variables to enable checkout.
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-[var(--accent-danger-soft)] text-xs font-medium text-[var(--accent-danger)]">
              {errorMsg}
            </div>
          )}

          {checkoutLink && (
            <div className="p-3.5 rounded-2xl bg-[#CCFF33] text-xs font-semibold text-[#111418] flex flex-wrap items-center justify-between gap-2">
              <span>Paystack checkout opened in a new tab. Complete payment there to activate your plan.</span>
              <a
                href={checkoutLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold underline underline-offset-4"
              >
                Open Paystack Checkout
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {tab === 'plans' ? (
            confirmPlan && isNigeria ? (
              <div className="max-w-md mx-auto rounded-3xl p-6 sm:p-7 bg-[var(--bg-panel-subtle)] border border-[var(--border-strong)] space-y-5">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                    Confirm your {PLAN_PRICING[confirmPlan].label} plan
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    Your account country is Nigeria, so this payment is charged in Nigerian naira (NGN) via Paystack.
                  </p>
                </div>

                <div className="rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] p-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Plan price (USD)</span>
                    <span className="font-bold text-[var(--text-primary)] tabular-nums">
                      ${PLAN_PRICING[confirmPlan].priceUsd} USD
                    </span>
                  </div>
                  <div className="border-t border-[var(--border-hairline)] pt-3 flex items-center justify-between gap-4">
                    <span className="text-[var(--text-secondary)]">Amount to pay (NGN)</span>
                    <span className="font-display text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                      ₦{ngnPrices[confirmPlan].toLocaleString('en-NG')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row gap-3">
                  <button
                    type="button"
                    disabled={busyPlan !== null}
                    onClick={() => {
                      setConfirmPlan(null);
                      setErrorMsg(null);
                    }}
                    className="flex-1 py-2.5 px-4 text-xs font-bold rounded-full border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-panel)] cursor-pointer disabled:opacity-60"
                  >
                    Go back
                  </button>
                  <button
                    type="button"
                    disabled={busyPlan !== null}
                    onClick={() => void handleCheckout(confirmPlan)}
                    className="flex-1 py-2.5 px-4 text-xs font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 hover:opacity-90"
                  >
                    {busyPlan === confirmPlan && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Proceed to payment
                  </button>
                </div>
              </div>
            ) : (
            <>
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
                      className={`rounded-3xl p-5 border flex flex-col justify-between ${
                        isCurrent
                          ? 'bg-[#CCFF33]/25 border-[var(--border-strong)]'
                          : isSelected || isYearly
                            ? 'bg-[var(--bg-panel-subtle)] border-[var(--border-strong)] shadow-[var(--shadow-soft)]'
                            : 'bg-[var(--bg-panel)] border-[var(--border-hairline)]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                            {plan.label}
                          </h3>
                          <div className="flex items-center gap-2">
                            {meta.badge && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#CCFF33] text-[#111418]">
                                {meta.badge}
                              </span>
                            )}
                            {plan.savingsTag && (
                              <span className="text-[11px] font-bold text-[var(--text-primary)]">
                                {plan.savingsTag}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="font-display text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mb-4">
                          ${plan.priceUsd}{' '}
                          <span className="text-xs font-medium text-[var(--text-secondary)]">
                            USD {plan.periodLabel}
                          </span>
                        </p>
                        <ul className="space-y-1.5 text-xs mb-5 border-t border-[var(--border-hairline)] pt-3.5">
                          {meta.features.map((item) => (
                            <li key={item.text} className="flex items-start gap-2">
                              {item.comingSoon ? (
                                <Clock className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0 mt-0.5" />
                              )}
                              <span
                                className={
                                  item.comingSoon
                                    ? 'text-[var(--text-secondary)]'
                                    : 'text-[var(--text-primary)]'
                                }
                              >
                                {item.text}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        disabled={busyPlan !== null || isCurrent}
                        onClick={() => handlePlanClick(cadence)}
                        className={`w-full py-2.5 text-xs font-bold rounded-full inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed transition-opacity hover:opacity-90 ${
                          isCurrent
                            ? 'bg-[#CCFF33] text-[#111418]'
                            : 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                        }`}
                      >
                        {busyPlan === cadence && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {isCurrent ? 'Current Active Plan' : meta.ctaLabel}
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="flex items-start gap-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0 mt-0.5" />
                <span>
                  Payments are processed securely by Paystack. Plans activate only after server
                  webhook verification of payment, amount, and currency. Plans do not auto-renew—you
                  pay again when a plan ends. Full refund within 7 days of a first purchase, on
                  request by email.
                </span>
              </p>
            </>
            )
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-4 bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-xs">
                <Coins className="w-5 h-5 text-[var(--text-primary)] shrink-0" />
                <div>
                  <p className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {triesLeft} of {TRIAL_TOTAL_TRIES} free {triesLeft === 1 ? 'try' : 'tries'} left ({wallet.balance} points) · Total spent: {wallet.totalSpent} points
                  </p>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    1 free try = {TRIAL_COST_PER_TRY} points per completed tax calculation · Viewing pages, saving records, and failed calculations use 0 points.
                  </p>
                </div>
              </div>

              {creditLedger.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)] py-6 text-center">No ledger entries recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-xs">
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
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
