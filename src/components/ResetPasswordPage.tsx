import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { updateRecoveredPassword } from '@/src/lib/supabase';

export type RecoveryState = 'checking' | 'ready' | 'invalid';

interface ResetPasswordPageProps {
  recoveryState: RecoveryState;
  expiredMessage?: string | null;
  onBackHome: () => void;
  onBackToLogin: () => void;
  onRequestNewLink: () => void;
  onPasswordUpdated: () => Promise<void>;
}

export function ResetPasswordPage({
  recoveryState,
  expiredMessage,
  onBackHome,
  onBackToLogin,
  onRequestNewLink,
  onPasswordUpdated,
}: ResetPasswordPageProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkExpired, setLinkExpired] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter both fields.');
      return;
    }

    setSaving(true);
    try {
      await updateRecoveredPassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      await onPasswordUpdated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update password.';
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('already used')) {
        setLinkExpired(true);
      }
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const showInvalid = recoveryState === 'invalid' || linkExpired;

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
          {recoveryState === 'checking' && !linkExpired ? (
            <div className="py-8 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--text-primary)]" />
              <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Checking your reset link...
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Hold on while we verify your recovery session.
              </p>
            </div>
          ) : showInvalid ? (
            <>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Reset link expired or invalid
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {expiredMessage ||
                    error ||
                    'This password reset link has expired, was already used, or is incomplete. Request a new link to continue.'}
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onRequestNewLink}
                  className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 text-sm font-bold rounded-full transition-opacity cursor-pointer"
                >
                  Request a new reset link
                </button>
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="w-full h-11 flex items-center justify-center text-sm font-semibold rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center">
                  <LockKeyhole className="w-5 h-5" />
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Set a new password
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Choose a new password for your Noryva account. You&apos;ll be asked to log in again once it&apos;s updated.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    New password
                  </span>
                  <div className="relative">
                    <input
                      type={showNew ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="At least 6 characters"
                      className="w-full h-10 pl-3 pr-11 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                      className="absolute right-0 top-0 h-10 w-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Confirm password
                  </span>
                  <div className="relative">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Re-enter your new password"
                      className="w-full h-10 pl-3 pr-11 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-0 top-0 h-10 w-10 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <p className="text-xs text-[var(--text-secondary)]">
                  Password must be at least 6 characters long.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="p-3 text-xs font-medium text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] rounded-2xl"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-11 flex items-center justify-center gap-2 bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 text-sm font-bold rounded-full transition-opacity cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Updating password...
                    </>
                  ) : (
                    'Update password'
                  )}
                </button>
              </form>
            </>
          )}

          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="w-4 h-4 text-[#10B981]" />
            Isolated customer authentication &amp; RLS via Supabase
          </p>
        </div>
      </main>
    </div>
  );
}

export default ResetPasswordPage;
