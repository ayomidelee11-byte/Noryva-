import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarPlus,
  CheckCircle2,
  User,
  X,
} from 'lucide-react';
import { JURISDICTION_LIST, TAX_RULES } from '@/src/lib/taxEngine';
import { CURRENCY_LIST } from '@/src/lib/currency';
import {
  getStatutoryDeadlinesForCountry,
  type AccountMode,
} from '@/src/lib/countryTaxModules';
import type { WorkspaceTaxPreferences } from '@/src/lib/workspacePrefs';
import type { CountryCode, CurrencyCode } from '@/src/types';

interface GuidedSetupModalProps {
  open: boolean;
  countryCode: CountryCode | '';
  defaultCurrency: CurrencyCode | '';
  initialPrefs: WorkspaceTaxPreferences;
  onClose: () => void;
  onComplete: (result: {
    countryCode: CountryCode;
    defaultCurrency: CurrencyCode;
    prefs: WorkspaceTaxPreferences;
    seedDeadlines: boolean;
  }) => Promise<void>;
}

export function GuidedSetupModal({
  open,
  countryCode: initialCountry,
  defaultCurrency: initialCurrency,
  initialPrefs,
  onClose,
  onComplete,
}: GuidedSetupModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [accountMode, setAccountMode] = useState<AccountMode>(initialPrefs.accountMode);
  const [countryCode, setCountryCode] = useState<CountryCode | ''>(initialCountry);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode | ''>(initialCurrency);
  const [annualRentPaid, setAnnualRentPaid] = useState<number>(initialPrefs.annualRentPaid || 0);
  const [pensionAnnual, setPensionAnnual] = useState<number>(initialPrefs.pensionAnnual || 0);
  const [companyTurnover, setCompanyTurnover] = useState<number>(initialPrefs.companyTurnover || 0);
  const [companyFixedAssets, setCompanyFixedAssets] = useState<number>(initialPrefs.companyFixedAssets || 0);
  const [isProfessionalService, setIsProfessionalService] = useState<boolean>(initialPrefs.isProfessionalService);
  const [vatRegistered, setVatRegistered] = useState<boolean>(initialPrefs.vatRegistered);
  const [hasEmployees, setHasEmployees] = useState<boolean>(initialPrefs.hasEmployees);
  const [seedDeadlines, setSeedDeadlines] = useState<boolean>(true);
  const [stepError, setStepError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const rule = countryCode ? TAX_RULES[countryCode] : null;
  const recommendedDeadlines = countryCode
    ? getStatutoryDeadlinesForCountry(countryCode, accountMode)
    : [];

  const handleFinish = async () => {
    if (!countryCode || !defaultCurrency) {
      setStep(2);
      setStepError('Please select your country and currency before saving.');
      return;
    }
    setSaving(true);
    try {
      await onComplete({
        countryCode,
        defaultCurrency,
        prefs: {
          ...initialPrefs,
          accountMode,
          guidedSetupCompleted: true,
          annualRentPaid: Math.max(0, Number(annualRentPaid) || 0),
          pensionAnnual: Math.max(0, Number(pensionAnnual) || 0),
          companyTurnover: Math.max(0, Number(companyTurnover) || 0),
          companyFixedAssets: Math.max(0, Number(companyFixedAssets) || 0),
          isProfessionalService,
          vatRegistered,
          hasEmployees,
          updatedAt: new Date().toISOString(),
        },
        seedDeadlines,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-setup-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-3xl shadow-[var(--shadow-hover)] p-5 sm:p-7 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              Guided setup · Step {step} of 4
            </p>
            <h2
              id="guided-setup-title"
              className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] mt-0.5"
            >
              {step === 1 && 'Are you using Noryva as an Individual or Business?'}
              {step === 2 && 'Choose your country & currency'}
              {step === 3 && (accountMode === 'individual' ? 'Optional personal reliefs' : 'Quick business profile')}
              {step === 4 && 'Your starting tax checklist'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided setup"
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-panel-subtle)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress dots bar */}
        <div className="grid grid-cols-4 gap-2" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-colors ${
                n <= step ? 'bg-[#111418] dark:bg-[#CCFF33]' : 'bg-[var(--bg-panel-subtle)]'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => setAccountMode('individual')}
              className={`text-left p-5 rounded-3xl border transition-all cursor-pointer min-h-[132px] flex flex-col justify-between ${
                accountMode === 'individual'
                  ? 'bg-[#CCFF33] text-[#111418] border-[#CCFF33]'
                  : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:opacity-90'
              }`}
            >
              <span className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                accountMode === 'individual' ? 'bg-[#111418] text-white' : 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
              }`}>
                <User className="w-5 h-5" />
              </span>
              <div className="mt-3">
                <p className="font-display text-base font-extrabold">Individual</p>
                <p className={`text-xs mt-1 leading-relaxed ${
                  accountMode === 'individual' ? 'text-[#111418]/80' : 'text-[var(--text-secondary)]'
                }`}>
                  Salaried earners, freelancers, remote workers, and sole proprietors.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAccountMode('business')}
              className={`text-left p-5 rounded-3xl border transition-all cursor-pointer min-h-[132px] flex flex-col justify-between ${
                accountMode === 'business'
                  ? 'bg-[#CCFF33] text-[#111418] border-[#CCFF33]'
                  : 'bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:opacity-90'
              }`}
            >
              <span className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                accountMode === 'business' ? 'bg-[#111418] text-white' : 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
              }`}>
                <Building2 className="w-5 h-5" />
              </span>
              <div className="mt-3">
                <p className="font-display text-base font-extrabold">Business</p>
                <p className={`text-xs mt-1 leading-relaxed ${
                  accountMode === 'business' ? 'text-[#111418]/80' : 'text-[var(--text-secondary)]'
                }`}>
                  Registered companies &amp; MSMEs tracking corporate income tax and VAT/GST.
                </p>
              </div>
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Primary tax country
              </span>
              <select
                required
                value={countryCode}
                onChange={(e) => {
                  const next = e.target.value as CountryCode | '';
                  setCountryCode(next);
                  setStepError(null);
                  if (next) {
                    const nextRule = TAX_RULES[next];
                    if (nextRule) setDefaultCurrency(nextRule.currency);
                  }
                }}
                className="w-full h-12 px-4 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
              >
                <option value="">Select your country</option>
                {JURISDICTION_LIST.map((j) => (
                  <option key={j.countryCode} value={j.countryCode}>
                    {j.countryName} ({j.countryCode}) — {j.currency}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Reporting currency
              </span>
              <select
                required
                value={defaultCurrency}
                onChange={(e) => {
                  setDefaultCurrency(e.target.value as CurrencyCode | '');
                  setStepError(null);
                }}
                className="w-full h-12 px-4 text-sm bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
              >
                <option value="">Select currency</option>
                {CURRENCY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </label>

            {stepError && (
              <p className="text-xs font-semibold text-[var(--accent-danger)]">{stepError}</p>
            )}

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {!rule
                ? 'Choose your country and currency above. Noryva only applies the tax rules of your selected country.'
                : countryCode === 'NG'
                  ? 'Nigeria uses our Phase 1 verified suite (PIT with Rent Relief, CIT + Development Levy, and VAT) under the Nigeria Tax Act 2025.'
                  : `${rule.countryName} uses its dedicated tax estimate schedule (${rule.ruleVersion}). Modules not yet live show "Coming soon".`}
            </p>
          </div>
        )}

        {step === 3 && accountMode === 'individual' && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              These figures stay editable anytime inside the Tax Centre and never consume free trial points.
            </p>
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Annual rent paid ({defaultCurrency})
              </span>
              <input
                type="number"
                min={0}
                value={annualRentPaid || ''}
                onChange={(e) => setAnnualRentPaid(Number(e.target.value) || 0)}
                placeholder="Enter annual amount"
                className="w-full h-12 px-4 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
              />
              <span className="block text-[11px] text-[var(--text-secondary)] mt-1">
                {countryCode === 'NG' ? 'Used for Rent Relief: 20% of annual rent paid, capped at ₦500,000.' : 'Optional reference for your records.'}
              </span>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Annual pension contribution ({defaultCurrency})
              </span>
              <input
                type="number"
                min={0}
                value={pensionAnnual || ''}
                onChange={(e) => setPensionAnnual(Number(e.target.value) || 0)}
                placeholder="Enter annual amount"
                className="w-full h-12 px-4 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
              />
            </label>
          </div>
        )}

        {step === 3 && accountMode === 'business' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block">
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Annual turnover ({defaultCurrency})
                </span>
                <input
                  type="number"
                  min={0}
                  value={companyTurnover || ''}
                  onChange={(e) => setCompanyTurnover(Number(e.target.value) || 0)}
                  placeholder="Enter annual turnover"
                  className="w-full h-12 px-4 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Total fixed assets ({defaultCurrency})
                </span>
                <input
                  type="number"
                  min={0}
                  value={companyFixedAssets || ''}
                  onChange={(e) => setCompanyFixedAssets(Number(e.target.value) || 0)}
                  placeholder="Enter fixed assets total"
                  className="w-full h-12 px-4 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
                />
              </label>
            </div>
            <div className="space-y-2.5 text-sm">
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={vatRegistered}
                  onChange={(e) => setVatRegistered(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111418]"
                />
                <span>
                  <span className="block font-semibold text-[var(--text-primary)] text-xs">VAT-registered or charging VAT</span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">Highlights monthly VAT filing reminders.</span>
                </span>
              </label>
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasEmployees}
                  onChange={(e) => setHasEmployees(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111418]"
                />
                <span>
                  <span className="block font-semibold text-[var(--text-primary)] text-xs">We have paid employees (PAYE)</span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">Adds monthly PAYE &amp; annual return dates to your calendar.</span>
                </span>
              </label>
              <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isProfessionalService}
                  onChange={(e) => setIsProfessionalService(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111418]"
                />
                <span>
                  <span className="block font-semibold text-[var(--text-primary)] text-xs">Professional services firm</span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {countryCode === 'NG'
                      ? 'Notes possible exclusion from small-company CIT exemption in Nigeria.'
                      : 'Notes professional-service classification for your business records.'}
                  </span>
                </span>
              </label>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-panel-subtle)] p-4 space-y-2 text-xs">
              <p className="font-bold text-[var(--text-primary)]">
                Profile ready: {accountMode === 'business' ? 'Business' : 'Individual'} · {rule ? rule.countryName : 'Country not selected'} ({defaultCurrency || '—'})
              </p>
              <p className="text-[var(--text-secondary)]">
                Recommended statutory milestones to track:
              </p>
              <ul className="space-y-1.5 pt-1">
                {recommendedDeadlines.slice(0, 4).map((d) => (
                  <li key={d.title} className="flex items-center gap-2 text-[var(--text-primary)]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="flex-1 min-w-0 truncate">{d.title}</span>
                    <span className="text-[var(--text-secondary)] tabular-nums shrink-0">{d.dueDate}</span>
                  </li>
                ))}
              </ul>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl border border-[var(--border-hairline)] cursor-pointer">
              <input
                type="checkbox"
                checked={seedDeadlines}
                onChange={(e) => setSeedDeadlines(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#111418]"
              />
              <span className="text-xs">
                <span className="block font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Add these deadlines to my Compliance Calendar
                </span>
                <span className="block text-[var(--text-secondary)] mt-0.5">
                  Duplicates are skipped automatically. You can export them as .ics reminders anytime.
                </span>
              </span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-hairline)]">
          {step === 1 ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[44px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Skip for now
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 2 && (!countryCode || !defaultCurrency)) {
                  setStepError('Please select your country and currency to continue.');
                  return;
                }
                setStepError(null);
                setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4));
              }}
              className="inline-flex items-center gap-1.5 px-6 min-h-[44px] text-xs font-bold rounded-full bg-[#CCFF33] text-[#111418] hover:brightness-95 cursor-pointer"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 px-6 min-h-[44px] text-xs font-bold rounded-full bg-[#CCFF33] text-[#111418] hover:brightness-95 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save setup'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
export default GuidedSetupModal;
