import { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  MessageSquareText,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isSubscriptionActive } from '@/src/lib/planLimits';
import {
  getTrialTriesLeft,
  TRIAL_COST_PER_TRY,
  TRIAL_TOTAL_TRIES,
  type AiConversationMessage,
  type CreditWallet,
  type SubscriptionRecord,
} from '@/src/types';

interface AiAssistantDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  messages: AiConversationMessage[];
  recordsUsedCount: number;
  ruleVersion: string;
  countryName: string;
  wallet: CreditWallet;
  subscription: SubscriptionRecord | null;
  onSendQuestion: (question: string) => Promise<void>;
  onOpenUpgrade: () => void;
}

const SUGGESTIONS = [
  'Summarize my current income, expenses, and net position.',
  'How many transactions still need review?',
  'Explain my illustrative tax estimate under this rule version.',
];

export function AiAssistantDrawer({
  open,
  onOpen,
  onClose,
  messages,
  recordsUsedCount,
  ruleVersion,
  countryName,
  wallet,
  subscription,
  onSendQuestion,
  onOpenUpgrade,
}: AiAssistantDrawerProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const isSubscribed = isSubscriptionActive(subscription);
  const triesLeft = getTrialTriesLeft(wallet.balance);
  const canAfford = isSubscribed || wallet.balance >= TRIAL_COST_PER_TRY;

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages.length]);

  const submit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    if (!canAfford) {
      onOpenUpgrade();
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onSendQuestion(trimmed);
      setInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant right now.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {!open && (
        <div
          data-export-ignore="true"
          className="fixed bottom-6 right-6 z-50"
        >
          <span
            aria-hidden="true"
            className="fab-ring-pulse absolute inset-0 rounded-full border-2 border-[#EAB308] pointer-events-none"
          />
          <button
            type="button"
            onClick={onOpen}
            aria-label="Open Noryva AI Assistant"
            className="relative w-13 h-13 rounded-full bg-[var(--bg-panel)] text-[var(--text-primary)] border-2 border-[#EAB308] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          >
            <MessageSquareText className="w-5 h-5 text-[#EAB308]" />
          </button>
        </div>
      )}

      {open && (
        <div
          data-export-ignore="true"
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
        >
          <div className="w-full max-w-md bg-[var(--bg-panel)] h-full border-l border-[var(--border-hairline)] flex flex-col">
            {/* Header */}
            <div className="bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full border border-[#EAB308] bg-[var(--bg-panel)] flex items-center justify-center">
                  <MessageSquareText className="w-4 h-4 text-[#EAB308]" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold">Noryva Assistant</h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">Grounded financial explanations</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg cursor-pointer"
                aria-label="Close assistant drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Context Transparency Panel */}
            <div className="bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] px-5 py-3 text-[11px] text-[var(--text-secondary)] space-y-1 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">Records Used</span>
                <span className="tabular-nums">{recordsUsedCount} entries</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">Rule Version</span>
                <span>{countryName} · {ruleVersion}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">Access Status</span>
                <span className={isSubscribed ? 'text-[#10B981] font-semibold' : 'tabular-nums'}>
                  {isSubscribed
                    ? 'Plan Active'
                    : `${triesLeft} of ${TRIAL_TOTAL_TRIES} free ${triesLeft === 1 ? 'try' : 'tries'} left (${wallet.balance} pts)`}
                </span>
              </div>
            </div>

            <div className="px-5 py-2 bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] flex items-center gap-2 text-[11px] text-[var(--text-secondary)] shrink-0">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>Explains only your records &amp; rule output—never invents tax rates.</span>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="space-y-4">
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    Ask me to summarize your cash flow, highlight items needing review, or walk through your current illustrative tax estimate.
                  </p>
                  <div className="space-y-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => submit(s)}
                        className="w-full text-left px-3.5 py-2.5 text-xs text-[var(--text-primary)] bg-[var(--bg-canvas)] hover:border-[#EAB308] border border-[var(--border-hairline)] rounded-lg transition-colors cursor-pointer"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#EAB308] text-[#0F172A] font-medium'
                          : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      {msg.content}
                    </div>
                    {msg.role === 'assistant' && msg.ruleVersion && (
                      <span className="text-[10px] text-[var(--text-secondary)] mt-1 tabular-nums">
                        {msg.recordsUsedCount ?? 0} records · {msg.ruleVersion}
                      </span>
                    )}
                  </div>
                ))
              )}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#EAB308]" />
                  Reviewing your ledger snapshot...
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs text-[#EF4444]">
                  {error}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Composer */}
            <div className="p-4 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] shrink-0">
              {!canAfford ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-center font-medium text-[#991B1B] dark:text-[#FCA5A5]">
                    You&apos;ve used your 3 free tries. Choose a plan to continue.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenUpgrade}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-[#0F172A] bg-[#EAB308] hover:bg-[#CA8A04] rounded-lg cursor-pointer"
                  >
                    View plans
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit(input);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about your records or tax estimate..."
                    maxLength={1200}
                    className="flex-1 h-10 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    aria-label="Send message"
                    className="h-10 w-10 rounded-lg bg-[#EAB308] hover:bg-[#CA8A04] disabled:opacity-50 text-[#0F172A] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              )}
              {!isSubscribed && canAfford && (
                <p className="text-[10px] text-[var(--text-secondary)] mt-2 text-center">
                  Included while free tries remain · Only completed tax calculations use 20 pts
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export default AiAssistantDrawer;
