import { ArrowRight, Lock, X } from 'lucide-react';
import { PLAN_PRICING, type PlanCadence } from '@/src/types';

export interface UpgradePromptState {
  featureLabel: string;
  message: string;
  requiredPlan: PlanCadence;
  quotaInfo?: { used: number; limit: number; periodLabel: string };
}

interface UpgradePromptModalProps {
  prompt: UpgradePromptState | null;
  onClose: () => void;
  onUpgrade: (plan: PlanCadence) => void;
}

export function UpgradePromptModal({
  prompt,
  onClose,
  onUpgrade,
}: UpgradePromptModalProps) {
  if (!prompt) return null;

  const target = PLAN_PRICING[prompt.requiredPlan];

  return (
    <div className="fixed inset-0 z-[60] bg-black/55 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-prompt-title"
        className="noryva-card max-w-md w-full p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </span>
            <div>
              <h3
                id="upgrade-prompt-title"
                className="font-display text-base font-bold text-[var(--text-primary)]"
              >
                Upgrade to unlock {prompt.featureLabel}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Available on {target.label} (${target.priceUsd} {target.periodLabel})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upgrade prompt"
            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
          {prompt.message}
        </p>

        {prompt.quotaInfo && (
          <div className="mb-5 p-3.5 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-[var(--text-primary)]">AI questions used</span>
              <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                {prompt.quotaInfo.used} / {prompt.quotaInfo.limit} {prompt.quotaInfo.periodLabel}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden">
              <div
                className="h-full bg-[#111418] dark:bg-[#CCFF33] rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((prompt.quotaInfo.used / Math.max(1, prompt.quotaInfo.limit)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-5">
          Paid plans are billed securely via Paystack with no auto-renewal. Full refund within 7 days of a first purchase on request by email.
        </p>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-bold rounded-full border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={() => onUpgrade(prompt.requiredPlan)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 transition-opacity cursor-pointer"
          >
            Choose {target.label}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
