import { useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  Coins,
  HelpCircle,
  Home,
  Loader2,
  LogOut,
  MessageSquareHeart,
  PlayCircle,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import { UserAvatar } from '@/src/components/workspace/UserAvatar';
import { JURISDICTION_LIST, TAX_RULES } from '@/src/lib/taxEngine';
import { CURRENCY_LIST, formatDateShort } from '@/src/lib/currency';
import { clearUserDraft, loadUserDraft, saveUserDraft } from '@/src/lib/sessionState';
import type { AccountMode } from '@/src/lib/countryTaxModules';
import {
  PLAN_PRICING,
  TRIAL_TOTAL_TRIES,
  type CountryCode,
  type CurrencyCode,
  type FilingStatus,
  type SubscriptionRecord,
  type UserProfile,
  type UserType,
} from '@/src/types';

interface ProfileDraft {
  displayName: string;
  userType: UserType;
  countryCode: CountryCode | '';
  defaultCurrency: CurrencyCode | '';
  filingStatus: FilingStatus;
}

interface ProfileSettingsViewProps {
  profile: UserProfile;
  accountMode: AccountMode;
  isSubscribed: boolean;
  subscription: SubscriptionRecord | null;
  triesLeft: number;
  pointsBalance: number;
  onSaveProfile: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'countryCode' | 'defaultCurrency' | 'userType' | 'filingStatus'>>
  ) => Promise<void>;
  onChangeAccountMode: (mode: AccountMode) => Promise<void>;
  onOpenGuidedSetup: () => void;
  onOpenPlans: () => void;
  onOpenDemo: () => void;
  onGoHelp: () => void;
  onGoFeedback: () => void;
  onGoHome: () => void;
  onSignOut: () => void;
}

const DRAFT_KEY = 'profile-settings';

export function ProfileSettingsView({
  profile,
  accountMode,
  isSubscribed,
  subscription,
  triesLeft,
  pointsBalance,
  onSaveProfile,
  onChangeAccountMode,
  onOpenGuidedSetup,
  onOpenPlans,
  onOpenDemo,
  onGoHelp,
  onGoFeedback,
  onGoHome,
  onSignOut,
}: ProfileSettingsViewProps) {
  const savedDraft = loadUserDraft<ProfileDraft>(profile.uid, DRAFT_KEY);

  const [displayName, setDisplayName] = useState(savedDraft?.displayName ?? profile.displayName);
  const [userType, setUserType] = useState<UserType>(savedDraft?.userType ?? profile.userType);
  const [countryCode, setCountryCode] = useState<CountryCode | ''>(
    savedDraft?.countryCode ?? profile.countryCode
  );
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode | ''>(
    savedDraft?.defaultCurrency ?? profile.defaultCurrency
  );
  const [filingStatus, setFilingStatus] = useState<FilingStatus>(
    savedDraft?.filingStatus ?? profile.filingStatus
  );
  const [draftRestored, setDraftRestored] = useState(Boolean(savedDraft));
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty =
    displayName.trim() !== profile.displayName.trim() ||
    userType !== profile.userType ||
    countryCode !== profile.countryCode ||
    defaultCurrency !== profile.defaultCurrency ||
    filingStatus !== profile.filingStatus;

  // Keep unfinished edits saved for this user only until saved or logged out
  useEffect(() => {
    if (!isDirty) {
      clearUserDraft(profile.uid, DRAFT_KEY);
      return;
    }
    saveUserDraft<ProfileDraft>(profile.uid, DRAFT_KEY, {
      displayName,
      userType,
      countryCode,
      defaultCurrency,
      filingStatus,
    });
  }, [profile.uid, isDirty, displayName, userType, countryCode, defaultCurrency, filingStatus]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedOk(false);
    const cleanName = displayName.trim();
    if (!cleanName) {
      setError('Please enter your display name.');
      return;
    }
    if (!countryCode || !defaultCurrency) {
      setError('Please select your country and default currency.');
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: cleanName,
        userType,
        countryCode,
        defaultCurrency,
        filingStatus,
      });
      clearUserDraft(profile.uid, DRAFT_KEY);
      setDraftRestored(false);
      setSavedOk(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardDraft = () => {
    clearUserDraft(profile.uid, DRAFT_KEY);
    setDisplayName(profile.displayName);
    setUserType(profile.userType);
    setCountryCode(profile.countryCode);
    setDefaultCurrency(profile.defaultCurrency);
    setFilingStatus(profile.filingStatus);
    setDraftRestored(false);
    setError(null);
    setSavedOk(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[28px] font-extrabold text-[var(--text-primary)] tracking-tight">
            Profile &amp; Settings
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Manage your account details, default country, currency, and workspace mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenGuidedSetup}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 text-xs font-bold rounded-full bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer self-start"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Open Guided Setup
        </button>
      </div>

      {/* Account Summary Card */}
      <div className="noryva-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <UserAvatar
            displayName={profile.displayName}
            email={profile.email}
            photoURL={profile.photoURL}
            size="lg"
          />
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)] truncate">
              {profile.displayName}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] truncate">{profile.email}</p>
            <p className="text-xs text-[var(--text-secondary)] mt-1 inline-flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              {isSubscribed && subscription
                ? `${PLAN_PRICING[subscription.planCadence].label} plan active · Renews ${formatDateShort(subscription.renewalDate.slice(0, 10))}`
                : `${triesLeft} of ${TRIAL_TOTAL_TRIES} free ${triesLeft === 1 ? 'try' : 'tries'} left (${pointsBalance} points)`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPlans}
          className="min-h-[40px] px-5 text-xs font-bold rounded-full bg-[#CCFF33] text-[#111418] hover:brightness-95 transition-all cursor-pointer shrink-0 self-start sm:self-center"
        >
          {isSubscribed ? 'Manage plan' : 'View plans'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Editable Profile Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-8 noryva-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Account Details
            </h3>
            {draftRestored && isDirty && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)] font-medium">Unsaved draft restored</span>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="font-bold text-[var(--accent-danger)] hover:underline cursor-pointer"
                >
                  Discard
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block sm:col-span-2">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Full Name
              </span>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setSavedOk(false);
                }}
                maxLength={120}
                className="w-full h-11 px-4 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Country / Tax Jurisdiction
              </span>
              <select
                required
                value={countryCode}
                onChange={(e) => {
                  const next = e.target.value as CountryCode | '';
                  setCountryCode(next);
                  if (next) {
                    setDefaultCurrency(TAX_RULES[next].currency);
                  }
                  setSavedOk(false);
                }}
                className="w-full h-11 px-4 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              >
                <option value="">Select your country</option>
                {JURISDICTION_LIST.map((j) => (
                  <option key={j.countryCode} value={j.countryCode}>
                    {j.countryName}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Default Currency
              </span>
              <select
                required
                value={defaultCurrency}
                onChange={(e) => {
                  setDefaultCurrency(e.target.value as CurrencyCode | '');
                  setSavedOk(false);
                }}
                className="w-full h-11 px-4 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              >
                <option value="">Select currency</option>
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Profile Type
              </span>
              <select
                value={userType}
                onChange={(e) => {
                  setUserType(e.target.value as UserType);
                  setSavedOk(false);
                }}
                className="w-full h-11 px-4 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              >
                <option value="individual">Individual</option>
                <option value="freelancer">Freelancer / Independent</option>
                <option value="entrepreneur">Entrepreneur / Founder</option>
                <option value="msme">MSME / Small Business</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Filing Status
              </span>
              <select
                value={filingStatus}
                onChange={(e) => {
                  setFilingStatus(e.target.value as FilingStatus);
                  setSavedOk(false);
                }}
                className="w-full h-11 px-4 text-sm bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#111418] dark:focus:ring-[#CCFF33]"
              >
                <option value="single">Individual / Single</option>
                <option value="married">Married / Joint</option>
                <option value="company">Company / Business</option>
              </select>
            </label>
          </div>

          <div className="pt-2 space-y-2">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Workspace Mode
            </span>
            <div className="inline-flex p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => onChangeAccountMode('individual')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                  accountMode === 'individual'
                    ? 'bg-[#CCFF33] text-[#111418]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Individual
              </button>
              <button
                type="button"
                onClick={() => onChangeAccountMode('business')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full transition-colors cursor-pointer ${
                  accountMode === 'business'
                    ? 'bg-[#CCFF33] text-[#111418]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Business
              </button>
            </div>
          </div>

          {savedOk && (
            <div className="p-3 rounded-2xl bg-[#CCFF33] text-[#111418] text-xs font-semibold inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Profile settings saved.
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] text-xs font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 text-sm font-bold rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
            {isDirty && (
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="min-h-[44px] px-5 text-xs font-semibold rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] hover:opacity-85 cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </form>

        {/* Quick Links & Session */}
        <div className="lg:col-span-4 space-y-4">
          <div className="noryva-card p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Shortcuts
            </h3>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={onGoHome}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4 text-[var(--text-secondary)]" />
                Return to homepage
              </button>
              <button
                type="button"
                onClick={onOpenDemo}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
              >
                <PlayCircle className="w-4 h-4 text-[var(--text-secondary)]" />
                Watch Demo Walkthrough
              </button>
              <button
                type="button"
                onClick={onGoHelp}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-[var(--text-secondary)]" />
                Help &amp; Guides
              </button>
              <button
                type="button"
                onClick={onGoFeedback}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer"
              >
                <MessageSquareHeart className="w-4 h-4 text-[var(--text-secondary)]" />
                Send Feedback
              </button>
            </div>
          </div>

          <div className="noryva-card p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Session Security
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              For your protection, you&apos;ll be signed out automatically after 30 minutes of inactivity across all tabs (with a 1-minute warning).
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 text-xs font-bold rounded-full bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Log out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProfileSettingsView;
