import { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, HelpCircle, Lock, RotateCcw } from 'lucide-react';
import {
  getStatutoryDeadlinesForCountry,
  LAST_CHECKED_DATE,
  type AccountMode,
} from '@/src/lib/countryTaxModules';
import type { CalendarItem, CountryCode } from '@/src/types';

interface WhatDoIOweWizardProps {
  countryCode: CountryCode | '';
  accountMode: AccountMode;
  onAddDeadlines: (
    items: Array<Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
}

interface ObligationCard {
  id: string;
  name: string;
  phaseLabel: string;
  status: 'Check now' | 'Coming soon' | 'Specialist only';
  why: string;
  dueWhen: string;
  source: string;
}

export function WhatDoIOweWizard({
  countryCode,
  accountMode: initialMode,
  onAddDeadlines,
}: WhatDoIOweWizardProps) {
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [paysRent, setPaysRent] = useState(true);
  const [turnoverBand, setTurnoverBand] = useState<'under_100m' | 'over_100m'>('under_100m');
  const [chargesVat, setChargesVat] = useState(false);
  const [hasEmployees, setHasEmployees] = useState(false);
  const [paysContractors, setPaysContractors] = useState(false);
  const [soldAssets, setSoldAssets] = useState(false);
  const [oilAndGas, setOilAndGas] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  const obligations = useMemo<ObligationCard[]>(() => {
    if (!countryCode) return [];
    if (countryCode !== 'NG') {
      const ds = getStatutoryDeadlinesForCountry(countryCode, mode);
      return [
        {
          id: 'global-core',
          name: mode === 'business' ? 'Corporate Income Tax Estimate' : 'Personal Income Tax Estimate',
          phaseLabel: 'Phase 1 · Live',
          status: 'Check now',
          why: `Applies based on your selected ${countryCode} profile in the Tax Centre.`,
          dueWhen: ds[0] ? `${ds[0].title} (${ds[0].dueDate})` : 'Check local authority calendar.',
          source: `Noryva ${countryCode} rule schedule · Checked ${LAST_CHECKED_DATE}`,
        },
        {
          id: 'global-indirect',
          name: 'Local VAT / GST, Payroll & Withholding Rules',
          phaseLabel: 'Phase 2 · Coming soon',
          status: 'Coming soon',
          why: 'Country-specific indirect and payroll rules are rolling out progressively.',
          dueWhen: 'Verify statutory filing dates with your local authority.',
          source: 'Pending local pack verification',
        },
      ];
    }

    const cards: ObligationCard[] = [];
    if (mode === 'individual') {
      cards.push({
        id: 'pit',
        name: 'Personal Income Tax (PIT)',
        phaseLabel: 'Phase 1 · Live',
        status: 'Check now',
        why: paysRent
          ? 'Individuals earning above the ₦800,000 zero-rate band owe progressive PIT. Include annual rent for Rent Relief (20%, max ₦500k).'
          : 'Individuals earning above the ₦800,000 zero-rate band owe progressive PIT.',
        dueWhen: 'Annual return due March 31 of the following year (State IRS / FCT-IRS).',
        source: `Nigeria Tax Act 2025 · Checked ${LAST_CHECKED_DATE}`,
      });
    } else {
      cards.push({
        id: 'cit',
        name: 'Companies Income Tax (CIT) & Development Levy',
        phaseLabel: 'Phase 1 · Live',
        status: 'Check now',
        why:
          turnoverBand === 'under_100m'
            ? 'Turnover ≤ ₦100M may qualify for 0% CIT & 0% Development Levy if fixed assets ≤ ₦250M and not excluded.'
            : 'Turnover > ₦100M generally attracts 30% CIT plus the 4% Development Levy on assessable profit.',
        dueWhen: 'Annual return due 6 months after company year-end (June 30 for Dec 31 year-end).',
        source: `Nigeria Tax Act 2025 & NTAA 2025 · Checked ${LAST_CHECKED_DATE}`,
      });
      if (chargesVat) {
        cards.push({
          id: 'vat',
          name: 'Value Added Tax (VAT — 7.5%)',
          phaseLabel: 'Phase 1 · Live',
          status: 'Check now',
          why: 'You indicated VAT-taxable supplies. Net VAT = Output VAT (7.5%) minus claimable Input VAT.',
          dueWhen: 'Monthly filing & remittance by the 21st of the following month.',
          source: `Nigeria Tax Act 2025 · Checked ${LAST_CHECKED_DATE}`,
        });
      }
      if (hasEmployees) {
        cards.push({
          id: 'paye',
          name: 'PAYE Payroll Remittance',
          phaseLabel: 'Phase 2 · Coming soon',
          status: 'Coming soon',
          why: 'Employers deduct and remit PAYE for salaried staff each month.',
          dueWhen: '10th of the following month; annual Form H1 return by January 31.',
          source: `Nigeria Tax Act 2025 & NTAA 2025 · Checked ${LAST_CHECKED_DATE}`,
        });
      }
      if (paysContractors) {
        cards.push({
          id: 'wht',
          name: 'Withholding Tax (WHT)',
          phaseLabel: 'Phase 2 · Coming soon',
          status: 'Coming soon',
          why: 'Payments for rent, consultancy, dividends, interest, or qualifying supplies may require WHT deduction.',
          dueWhen: '21st day of the month following the deduction.',
          source: `Deduction of Tax at Source (Withholding) Regs 2024 · Checked ${LAST_CHECKED_DATE}`,
        });
      }
      if (oilAndGas) {
        cards.push({
          id: 'petroleum',
          name: 'Hydrocarbon Tax / Petroleum Profits Tax',
          phaseLabel: 'Phase 3 · Specialist only',
          status: 'Specialist only',
          why: 'Upstream petroleum operations follow separate Chapter 3 fiscal regimes and require specialist advice.',
          dueWhen: 'Annual return within 5 months after year-end; monthly installments.',
          source: `Nigeria Tax Act 2025, Chapter 3 · Checked ${LAST_CHECKED_DATE}`,
        });
      }
    }

    if (soldAssets) {
      cards.push({
        id: 'cgt',
        name: 'Capital Gains Tax (CGT)',
        phaseLabel: 'Phase 2 · Coming soon',
        status: 'Coming soon',
        why: 'Disposal gains (including qualifying digital/virtual assets) are taxed at progressive PIT bands for individuals or 30% for companies.',
        dueWhen: mode === 'individual' ? 'By March 31 with annual PIT.' : 'With annual CIT return.',
        source: `Nigeria Tax Act 2025 · Checked ${LAST_CHECKED_DATE}`,
      });
    }

    return cards;
  }, [countryCode, mode, paysRent, turnoverBand, chargesVat, hasEmployees, paysContractors, soldAssets, oilAndGas]);

  const handleSeedFromWizard = async () => {
    if (!countryCode) return;
    setAdding(true);
    setAddedNotice(null);
    try {
      const templates = getStatutoryDeadlinesForCountry(countryCode, mode).map((t) => ({
        title: t.title,
        dueDate: t.dueDate,
        countryCode,
        category: t.category,
        completed: false,
        notes: t.notes,
      }));
      await onAddDeadlines(templates);
      setAddedNotice(`Added ${templates.length} statutory reminder${templates.length === 1 ? '' : 's'} to your calendar (skipping duplicates).`);
    } finally {
      setAdding(false);
    }
  };

  if (!countryCode) {
    return (
      <div className="noryva-card p-5 sm:p-6">
        <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
          What do I owe, and when?
        </h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Select your country in setup or Settings first to view matching obligations and filing dates.
        </p>
      </div>
    );
  }

  return (
    <div className="noryva-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-2xl bg-[#CCFF33] text-[#111418] flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              What do I owe, and when?
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Answer a few quick questions to see likely taxes and filing dates for {countryCode}. Does not use free trial points.
            </p>
          </div>
        </div>
        {showResults && (
          <button
            type="button"
            onClick={() => {
              setShowResults(false);
              setAddedNotice(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] text-xs font-semibold rounded-full bg-[var(--bg-panel-subtle)] text-[var(--text-primary)] cursor-pointer shrink-0 w-fit"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Edit answers
          </button>
        )}
      </div>

      {!showResults ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['individual', 'business'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-4 min-h-[42px] rounded-full text-xs font-bold cursor-pointer ${
                  mode === m
                    ? 'bg-[#CCFF33] text-[#111418]'
                    : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                }`}
              >
                {m === 'individual' ? 'Individual / Freelancer' : 'Registered Business'}
              </button>
            ))}
          </div>

          {mode === 'individual' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={paysRent}
                  onChange={(e) => setPaysRent(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111418]"
                />
                <span>
                  <strong className="text-[var(--text-primary)] block">I pay annual residential rent</strong>
                  <span className="text-[var(--text-secondary)]">
                    {countryCode === 'NG'
                      ? 'Checks Rent Relief eligibility.'
                      : 'Checks local rent or housing relief eligibility where applicable.'}
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={soldAssets}
                  onChange={(e) => setSoldAssets(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#111418]"
                />
                <span>
                  <strong className="text-[var(--text-primary)] block">I sold investments, property, or crypto</strong>
                  <span className="text-[var(--text-secondary)]">Flags Capital Gains Tax reference info.</span>
                </span>
              </label>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              {countryCode === 'NG' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--text-secondary)] mr-1">Annual turnover:</span>
                  {[
                    { id: 'under_100m' as const, label: '₦100M or less' },
                    { id: 'over_100m' as const, label: 'Above ₦100M' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTurnoverBand(opt.id)}
                      className={`px-3.5 min-h-[38px] rounded-full font-semibold cursor-pointer ${
                        turnoverBand === opt.id
                          ? 'bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418]'
                          : 'bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {[
                  { checked: chargesVat, set: setChargesVat, title: 'Charges VAT on sales' },
                  { checked: hasEmployees, set: setHasEmployees, title: 'Has salaried employees (PAYE)' },
                  { checked: paysContractors, set: setPaysContractors, title: 'Pays contractors / rent / dividends (WHT)' },
                  { checked: soldAssets, set: setSoldAssets, title: 'Sold chargeable business assets (CGT)' },
                  { checked: oilAndGas, set: setOilAndGas, title: 'Upstream oil & gas operations' },
                ].map((q) => (
                  <label key={q.title} className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={q.checked}
                      onChange={(e) => q.set(e.target.checked)}
                      className="w-4 h-4 accent-[#111418] shrink-0"
                    />
                    <span className="font-semibold text-[var(--text-primary)]">{q.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowResults(true)}
            className="inline-flex items-center gap-2 px-6 min-h-[44px] rounded-full bg-[#CCFF33] text-[#111418] text-xs font-bold hover:brightness-95 cursor-pointer"
          >
            Show my obligations &amp; dates
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {obligations.map((card) => (
              <div
                key={card.id}
                className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/60 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-secondary)]">{card.phaseLabel}</span>
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                    card.status === 'Check now'
                      ? 'bg-[#CCFF33] text-[#111418]'
                      : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                  }`}>
                    {card.status === 'Check now' ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    {card.status}
                  </span>
                </div>
                <p className="font-display text-sm font-extrabold text-[var(--text-primary)]">{card.name}</p>
                <p className="text-[var(--text-secondary)] leading-relaxed">{card.why}</p>
                <p className="text-[var(--text-primary)] font-semibold">When due: {card.dueWhen}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">Source: {card.source}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={adding}
              onClick={handleSeedFromWizard}
              className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full bg-[#111418] text-white dark:bg-[#CCFF33] dark:text-[#111418] text-xs font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              {adding ? 'Adding...' : 'Add due dates to Calendar'}
            </button>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Guidance only — confirm final filing requirements with a qualified tax advisor.
            </span>
          </div>

          {addedNotice && (
            <p className="text-xs font-semibold text-[#059669] dark:text-[#34D399]">{addedNotice}</p>
          )}
        </div>
      )}
    </div>
  );
}
export default WhatDoIOweWizard;
