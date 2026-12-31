import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { requestPasswordReset } from '@/src/lib/supabase';

interface ForgotPasswordPageProps {
  initialEmail?: string;
  onBackHome: () => void;
  onBackToLogin: () => void;
  onCreateAccount: (email: string) => void;
}

export function ForgotPasswordPage({
  initialEmail = '',
  onBackHome,
  onBackToLogin,
  onCreateAccount,
}: ForgotPasswordPageProps) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [notFoundEmail, setNotFoundEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentMessage(null);
    setNotFoundEmail(null);

    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      const result = await requestPasswordReset(normalized);
      if (result.status === 'sent') {
        setSentMessage(result.message);
      } else if (result.status === 'not_found') {
        setNotFoundEmail(normalized);
        setError(result.message);
      } else {
        setError(result.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <button type="button" onClick={onBackHome} className="cursor-pointer">
            <BrandMark />
          </button>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Sign In
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md min-w-0 noryva-card p-6 sm:p-8 space-y-5 overflow-hidden">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center">
              {sentMessage ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <KeyRound className="w-5 h-5" />
              )}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Reset your password
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Enter the email address for your Noryva account and we&apos;ll send you a secure link to choose a new password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Email Address
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                  if (notFoundEmail) setNotFoundEmail(null);
                  if (sentMessage) setSentMessage(null);
                }}
                placeholder="you@company.com"
                className="w-full h-10 px-3 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>

            {sentMessage && (
              <div
                role="status"
                className="p-3.5 text-xs font-semibold text-[#111418] bg-[#CCFF33] rounded-2xl leading-relaxed"
              >
                {sentMessage}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3.5 text-xs font-medium text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl space-y-2"
              >
                <p>{error}</p>
                {notFoundEmail && (
                  <button
                    type="button"
                    onClick={() => onCreateAccount(notFoundEmail)}
                    className="inline-flex items-center font-bold underline underline-offset-2 text-[var(--text-primary)] hover:opacity-80 cursor-pointer"
                  >
                    Create account
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 text-sm font-bold rounded-full transition-opacity cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending link...
                </>
              ) : sentMessage ? (
                'Send another link'
              ) : (
                'Send reset link'
              )}
            </button>
          </form>

          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={onBackToLogin}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline cursor-pointer"
            >
              Return to Sign In
            </button>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            Isolated customer authentication &amp; RLS via Supabase
          </p>
        </div>
      </main>
    </div>
  );
}

export default ForgotPasswordPage;
