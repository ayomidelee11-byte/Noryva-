import { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquareHeart,
  Send,
  Star,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { ThemeToggle } from '@/src/components/ThemeToggle';
import { supabase } from '@/src/lib/supabase';

export type FeedbackTypeOption = 'Suggestion' | 'Problem' | 'Praise';

interface FeedbackPageProps {
  isAuthenticated: boolean;
  defaultEmail?: string;
  source?: 'footer' | 'dashboard' | 'web';
  onBackHome: () => void;
  onOpenWorkspace: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

const FEEDBACK_TYPES: Array<{ id: FeedbackTypeOption; label: string; hint: string }> = [
  { id: 'Suggestion', label: 'Suggestion', hint: 'An idea to improve Noryva' },
  { id: 'Problem', label: 'Problem', hint: 'Something broke or looks wrong' },
  { id: 'Praise', label: 'Praise', hint: 'Share what worked well' },
];

export function FeedbackPage({
  isAuthenticated,
  defaultEmail = '',
  source = 'web',
  onBackHome,
  onOpenWorkspace,
  onOpenPrivacy,
  onOpenTerms,
}: FeedbackPageProps) {
  const [type, setType] = useState<FeedbackTypeOption>('Suggestion');
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(defaultEmail);
  // Honeypot anti-spam field — real visitors leave this empty
  const [website, setWebsite] = useState('');
  const startedAtRef = useRef<number>(Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const activeStars = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rating < 1 || rating > 5) {
      setError('Please select a star rating from 1 to 5.');
      return;
    }
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 10) {
      setError('Please write at least 10 characters so we can understand your feedback.');
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address or leave the field blank.');
      return;
    }

    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          headers.Authorization = `Bearer ${data.session.access_token}`;
        }
      } catch {
        // Anonymous feedback is also allowed
      }

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type,
          rating,
          message: trimmedMessage,
          email: trimmedEmail || undefined,
          website,
          formStartedAt: startedAtRef.current,
          source,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Could not send your feedback right now. Please try again.');
        return;
      }

      setSubmittedRef(json.id || null);
      setSubmittedMessage(
        json.message || 'Thank you for your feedback! We read every note to improve Noryva.'
      );
      setMessage('');
      setRating(0);
      setHoverRating(0);
      setWebsite('');
      startedAtRef.current = Date.now();
    } catch {
      setError('Network error while sending feedback. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmittedMessage(null);
    setSubmittedRef(null);
    setError(null);
    setType('Suggestion');
    setRating(0);
    setMessage('');
    startedAtRef.current = Date.now();
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-header)] backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button type="button" onClick={onBackHome} className="cursor-pointer shrink-0">
            <BrandMark />
          </button>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={isAuthenticated ? onOpenWorkspace : onBackHome}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">
                {isAuthenticated ? 'Back to Workspace' : 'Back to Home'}
              </span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="mb-8">
          <div className="w-12 h-12 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center mb-4">
            <MessageSquareHeart className="w-5 h-5" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Send feedback
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-2 leading-relaxed">
            Tell us what&apos;s working well, report a problem, or suggest what we should improve next.
          </p>
        </div>

        {submittedMessage ? (
          <div className="noryva-card p-8 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-[#CCFF33] text-[#111418] mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                Feedback received
              </h2>
              <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                {submittedMessage}
              </p>
              {submittedRef && submittedRef !== 'received' && (
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Reference: {submittedRef.slice(0, 12)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-5 py-2.5 text-sm font-bold rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] hover:opacity-90 cursor-pointer"
              >
                Send another note
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? onOpenWorkspace : onBackHome}
                className="px-6 py-2.5 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 cursor-pointer"
              >
                {isAuthenticated ? 'Return to Workspace' : 'Back to Home'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="noryva-card p-6 sm:p-8 space-y-6" noValidate>
            {/* Feedback Type */}
            <fieldset className="space-y-2.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Type
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {FEEDBACK_TYPES.map((item) => {
                  const selected = type === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setType(item.id)}
                      aria-pressed={selected}
                      className={`text-left px-4 py-3 rounded-2xl border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#CCFF33] text-[#111418] border-transparent font-bold shadow-xs'
                          : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:opacity-90'
                      }`}
                    >
                      <span className="block text-sm font-bold">{item.label}</span>
                      <span
                        className={`block text-[11px] mt-0.5 ${
                          selected ? 'text-[#111418]/75' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {item.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Star Rating */}
            <fieldset className="space-y-2.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Star rating
              </legend>
              <div className="flex items-center gap-2" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= activeStars;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                      aria-checked={rating === star}
                      role="radio"
                      className={`w-11 h-11 rounded-full flex items-center justify-center border transition-transform hover:scale-105 cursor-pointer ${
                        filled
                          ? 'bg-[#CCFF33] text-[#111418] border-transparent'
                          : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      <Star className={`w-5 h-5 ${filled ? 'fill-current' : ''}`} />
                    </button>
                  );
                })}
                {rating > 0 && (
                  <span className="ml-2 text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                    {rating} / 5
                  </span>
                )}
              </div>
            </fieldset>

            {/* Message */}
            <label className="block space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Message
              </span>
              <textarea
                rows={5}
                required
                minLength={10}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share details about what happened or what you'd like to see..."
                className="w-full p-4 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33] resize-y"
              />
              <span className="block text-[11px] text-[var(--text-secondary)] text-right tabular-nums">
                {message.length} / 2000
              </span>
            </label>

            {/* Optional Email */}
            <label className="block space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Email <span className="font-normal normal-case">(optional — if you&apos;d like a reply)</span>
              </span>
              <input
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="w-full h-11 px-4 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] rounded-full focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              />
            </label>

            {/* Invisible honeypot field for basic spam blocking */}
            <div className="absolute -left-[9999px] w-px h-px overflow-hidden" aria-hidden="true">
              <label>
                Website
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </label>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] text-xs font-semibold"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Feedback is private and only visible to the Noryva team. See our{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenPrivacy();
                  }}
                  className="underline underline-offset-2 hover:text-[var(--text-primary)]"
                >
                  Privacy Policy
                </a>
                .
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 transition-opacity shrink-0 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {submitting ? 'Sending...' : 'Submit feedback'}
              </button>
            </div>
          </form>
        )}
      </main>

      <footer className="border-t border-[var(--border-hairline)] py-6 mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                onOpenPrivacy();
              }}
              className="hover:text-[var(--text-primary)]"
            >
              Privacy
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                onOpenTerms();
              }}
              className="hover:text-[var(--text-primary)]"
            >
              Terms
            </a>
          </div>
          <span>Estimates only — not professional tax advice.</span>
        </div>
      </footer>
    </div>
  );
}

export default FeedbackPage;
