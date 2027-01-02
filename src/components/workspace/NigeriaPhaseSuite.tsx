import { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Calculator,
  CheckCircle2,
  Info,
  Lock,
  Receipt,
  RotateCcw,
  ShieldAlert,
  User,
} from 'lucide-react';
import {
  calculateNigeriaCit,
  calculateNigeriaPit,
  calculateNigeriaVat,
  getModulesForCountry,
  LAST_CHECKED_DATE,
  NIGERIA_WORKED_EXAMPLES,
  type AccountMode,
  type CountryTaxModule,
  type NigeriaCitInput,
  type NigeriaPitInput,
  type NigeriaVatInput,
  type WorkedExample,
} from '@/src/lib/countryTaxModules';
import type { WorkspaceTaxPreferences } from '@/src/lib/workspacePrefs';
import type { CountryCode } from '@/src/types';

interface NigeriaPhaseSuiteProps {
  countryCode: CountryCode | '';
  accountMode: AccountMode;
  taxPrefs: WorkspaceTaxPreferences;
  onChangeAccountMode: (mode: AccountMode) => void;
  onOpenTaxExpert: () => void;
}

type Phase1Tab = 'pit' | 'cit' | 'vat';

function formatNgn(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-US')}`;
}

export function NigeriaPhaseSuite({
  countryCode,
  accountMode,
  taxPrefs,
  onChangeAccountMode,
  onOpenTaxExpert,
}: NigeriaPhaseSuiteProps) {
  const [activeTab, setActiveTab] = useState<Phase1Tab>(
    accountMode === 'business' ? 'cit' : 'pit'
  );

  // Phase 1 PIT state
  const [pitInput, setPitInput] = useState<NigeriaPitInput>({
    grossAnnualIncome: 6_000_000,
    pensionContribution: taxPrefs.pensionAnnual || 480_000,
    nhfContribution: 0,
    nhisContribution: 0,
    annualRentPaid: taxPrefs.annualRentPaid || 1_800_000,
  });

  // Phase 1 CIT + Development Levy state
  const [citInput, setCitInput] = useState<NigeriaCitInput>({
    annualTurnover: taxPrefs.companyTurnover || 65_000_000,
    totalFixedAssets: taxPrefs.companyFixedAssets || 80_000_000,
    assessableProfit: 14_000_000,
    isExcludedProfessionalService: taxPrefs.isProfessionalService || false,
  });

  // Phase 1 VAT state
  const [vatInput, setVatInput] = useState<NigeriaVatInput>({
    taxableSupplies: 12_000_000,
    exemptOrZeroRatedSupplies: 2_000_000,
    claimableInputVat: 250_000,
  });

  const pitResult = useMemo(() => calculateNigeriaPit(pitInput), [pitInput]);
  const citResult = useMemo(() => calculateNigeriaCit(citInput), [citInput]);
  const vatResult = useMemo(() => calculateNigeriaVat(vatInput), [vatInput]);

  const modules = useMemo(() => getModulesForCountry(countryCode), [countryCode]);
  const phase2Modules = modules.filter((m) => m.phase === 2);
  const phase3Modules = modules.filter((m) => m.phase === 3);

  const loadWorkedExample = (ex: WorkedExample) => {
    setActiveTab(ex.kind);
    if (ex.kind === 'pit' && ex.pitInput) setPitInput(ex.pitInput);
    if (ex.kind === 'cit' && ex.citInput) setCitInput(ex.citInput);
    if (ex.kind === 'vat' && ex.vatInput) setVatInput(ex.vatInput);
  };

  const renderPhaseCard = (mod: CountryTaxModule) => (
    <div
      key={mod.id}
      className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/70 p-5 flex flex-col justify-between gap-3"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[var(--text-secondary)]">
          <span>Phase {mod.phase} · {mod.appliesTo.map((a) => (a === 'business' ? 'Business' : 'Individual')).join(' / ')}</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-panel)] text-[var(--text-primary)] border border-[var(--border-hairline)]">
            <Lock className="w-3 h-3" />
            {mod.status === 'specialist_only' ? 'Coming soon · Specialist' : 'Coming soon'}
          </span>
        </div>
        <h4 className="font-display text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
          {mod.name}
        </h4>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{mod.summary}</p>
        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
          <strong className="text-[var(--text-primary)]">Due rule:</strong> {mod.dueRule}
        </p>
      </div>
      <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
        <span className="min-w-0 truncate">Source: {mod.legalSource} · Checked {mod.lastChecked}</span>
        {mod.status === 'specialist_only' && (
          <button
            type="button"
            onClick={onOpenTaxExpert}
            className="font-bold text-[var(--text-primary)] underline underline-offset-4 cursor-pointer shrink-0"
          >
            Expert waitlist
          </button>
        )}
      </div>
    </div>
  );

  if (!countryCode) {
    return (
      <div className="noryva-card p-5 sm:p-6 space-y-2">
        <p className="text-xs font-semibold text-[var(--text-secondary)]">Account mode &amp; modular country rules</p>
        <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)]">
          Select your country
        </h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Choose your country in Guided setup or Settings to load only its supported tax modules. Modules not yet available show &ldquo;Coming soon&rdquo;.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Individual / Business Switch Header */}
      <div className="noryva-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Account mode &amp; modular country rules
          </p>
          <h2 className="font-display text-lg font-extrabold text-[var(--text-primary)] mt-0.5">
            {countryCode === 'NG'
              ? 'Nigeria Tax Act 2025 — Phase 1 Live Suite'
              : `Global rule modules (${countryCode})`}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Estimates only · Last checked {LAST_CHECKED_DATE} · Viewing worked examples never uses free trial points.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] self-start sm:self-auto shrink-0"
          role="group"
          aria-label="Account mode"
        >
          <button
            type="button"
            onClick={() => {
              onChangeAccountMode('individual');
              setActiveTab('pit');
            }}
            className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
            onClick={() => {
              onChangeAccountMode('business');
              setActiveTab('cit');
            }}
            className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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

      {/* Nigeria Phase 1 Interactive Calculators */}
      {countryCode === 'NG' ? (
        <div className="noryva-card p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-full bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
              {[
                { id: 'pit' as const, label: 'PIT + Rent Relief', icon: User },
                { id: 'cit' as const, label: 'CIT + Dev Levy', icon: Building2 },
                { id: 'vat' as const, label: 'VAT (7.5%)', icon: Receipt },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#CCFF33] text-[#111418]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Phase 1 · Live · Estimates only
            </span>
          </div>

          {activeTab === 'pit' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                    Personal Income Tax inputs
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setPitInput({
                        grossAnnualIncome: 0,
                        pensionContribution: 0,
                        nhfContribution: 0,
                        nhisContribution: 0,
                        annualRentPaid: 0,
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                </div>

                {[
                  { key: 'grossAnnualIncome', label: 'Gross annual income (₦)', hint: 'Salary, freelance, or total yearly earnings' },
                  { key: 'annualRentPaid', label: 'Annual rent paid (₦)', hint: '20% eligible as Rent Relief, capped at ₦500,000' },
                  { key: 'pensionContribution', label: 'Pension contribution (₦)', hint: 'Statutory employee pension (commonly 8%)' },
                  { key: 'nhfContribution', label: 'NHF contribution (₦)', hint: 'Optional National Housing Fund (2.5%)' },
                  { key: 'nhisContribution', label: 'NHIS contribution (₦)', hint: 'Optional health insurance contribution' },
                ].map((f) => (
                  <label key={f.key} className="block">
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">{f.label}</span>
                    <input
                      type="number"
                      min={0}
                      value={pitInput[f.key as keyof NigeriaPitInput] || ''}
                      onChange={(e) =>
                        setPitInput((prev) => ({
                          ...prev,
                          [f.key]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-11 px-3.5 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
                    />
                    <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5">{f.hint}</span>
                  </label>
                ))}
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Rent Relief applied</p>
                    <p className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {formatNgn(pitResult.rentReliefApplied)}
                    </p>
                    {pitResult.rentReliefWasCapped && (
                      <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">Capped at ₦500,000 max</p>
                    )}
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Taxable income</p>
                    <p className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {formatNgn(pitResult.taxableIncome)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#CCFF33] text-[#111418]">
                    <p className="text-[11px] font-semibold text-[#111418]/75">
                      Est. annual PIT ({pitResult.effectiveRate.toFixed(1)}%)
                    </p>
                    <p className="font-display text-lg font-extrabold tabular-nums mt-0.5">
                      {formatNgn(pitResult.totalTax)}
                    </p>
                  </div>
                </div>

                <div className="border border-[var(--border-hairline)] rounded-2xl overflow-x-auto">
                  <table className="w-full min-w-[420px] text-xs">
                    <thead className="bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                      <tr>
                        <th className="py-2.5 px-3.5 text-left font-semibold">Tax band</th>
                        <th className="py-2.5 px-3.5 text-right font-semibold">Amount</th>
                        <th className="py-2.5 px-3.5 text-right font-semibold">Rate</th>
                        <th className="py-2.5 px-3.5 text-right font-semibold">Tax</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {pitResult.bands.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-5 text-center text-[var(--text-secondary)]">
                            Enter gross annual income to view progressive band math.
                          </td>
                        </tr>
                      ) : (
                        pitResult.bands.map((b) => (
                          <tr key={b.label}>
                            <td className="py-2.5 px-3.5 text-[var(--text-primary)]">{b.label}</td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums text-[var(--text-primary)]">{formatNgn(b.amountInBand)}</td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums text-[var(--text-secondary)]">{Math.round(b.rate * 100)}%</td>
                            <td className="py-2.5 px-3.5 text-right tabular-nums font-bold text-[var(--accent-danger)]">{formatNgn(b.tax)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-2xl bg-[var(--bg-panel-subtle)] p-4 text-xs text-[var(--text-secondary)] space-y-1">
                  <p className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" />
                    Formula, source &amp; verification
                  </p>
                  <p><strong className="text-[var(--text-primary)]">Formula:</strong> {pitResult.formulaText}</p>
                  <p><strong className="text-[var(--text-primary)]">Legal source:</strong> {pitResult.legalSource}</p>
                  <p><strong className="text-[var(--text-primary)]">Last checked:</strong> {pitResult.lastChecked} · Estimate only, not official filing advice.</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'cit' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3.5">
                <h3 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                  CIT &amp; Development Levy inputs
                </h3>
                {[
                  { key: 'annualTurnover', label: 'Annual gross turnover (₦)', hint: 'Small-company cap: ≤ ₦100,000,000' },
                  { key: 'totalFixedAssets', label: 'Total fixed assets (₦)', hint: 'Small-company cap: ≤ ₦250,000,000' },
                  { key: 'assessableProfit', label: 'Assessable profit (₦)', hint: 'Taxable profit before CIT & Development Levy' },
                ].map((f) => (
                  <label key={f.key} className="block">
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">{f.label}</span>
                    <input
                      type="number"
                      min={0}
                      value={(citInput[f.key as 'annualTurnover' | 'totalFixedAssets' | 'assessableProfit']) || ''}
                      onChange={(e) =>
                        setCitInput((prev) => ({
                          ...prev,
                          [f.key]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-11 px-3.5 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
                    />
                    <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5">{f.hint}</span>
                  </label>
                ))}
                <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[var(--bg-panel-subtle)] text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={citInput.isExcludedProfessionalService}
                    onChange={(e) =>
                      setCitInput((prev) => ({ ...prev, isExcludedProfessionalService: e.target.checked }))
                    }
                    className="mt-0.5 w-4 h-4 accent-[#111418]"
                  />
                  <span className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)] block">Professional services company</strong>
                    Check if your company provides professional services that may not qualify for small-company exemption.
                  </span>
                </label>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] flex items-start gap-3 text-xs">
                  {citResult.isSmallCompanyExempt ? (
                    <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-[#34D399] shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
                  )}
                  <p className="text-[var(--text-primary)] leading-relaxed">{citResult.reason}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">CIT ({Math.round(citResult.citRate * 100)}%)</p>
                    <p className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {formatNgn(citResult.citTax)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Dev Levy ({Math.round(citResult.developmentLevyRate * 100)}%)</p>
                    <p className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {formatNgn(citResult.developmentLevy)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#CCFF33] text-[#111418]">
                    <p className="text-[11px] font-semibold text-[#111418]/75">Total est. tax</p>
                    <p className="font-display text-lg font-extrabold tabular-nums mt-0.5">
                      {formatNgn(citResult.totalTax)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[var(--bg-panel-subtle)] p-4 text-xs text-[var(--text-secondary)] space-y-1">
                  <p><strong className="text-[var(--text-primary)]">Formula:</strong> {citResult.formulaText}</p>
                  <p><strong className="text-[var(--text-primary)]">Legal source:</strong> {citResult.legalSource}</p>
                  <p><strong className="text-[var(--text-primary)]">Last checked:</strong> {citResult.lastChecked} · Estimate only, verify final returns with a tax professional.</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vat' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3.5">
                <h3 className="font-display text-base font-extrabold text-[var(--text-primary)]">
                  VAT inputs (7.5% standard rate)
                </h3>
                {[
                  { key: 'taxableSupplies', label: 'VAT-taxable sales / supplies (₦)', hint: 'Charged at standard 7.5% output VAT' },
                  { key: 'exemptOrZeroRatedSupplies', label: 'Exempt / zero-rated supplies (₦)', hint: 'e.g., basic food, healthcare, education, rent, public transport' },
                  { key: 'claimableInputVat', label: 'Claimable input VAT paid (₦)', hint: 'VAT paid on qualifying business purchases & assets' },
                ].map((f) => (
                  <label key={f.key} className="block">
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">{f.label}</span>
                    <input
                      type="number"
                      min={0}
                      value={vatInput[f.key as keyof NigeriaVatInput] || ''}
                      onChange={(e) =>
                        setVatInput((prev) => ({
                          ...prev,
                          [f.key]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full h-11 px-3.5 text-sm tabular-nums bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] rounded-2xl text-[var(--text-primary)]"
                    />
                    <span className="block text-[11px] text-[var(--text-secondary)] mt-0.5">{f.hint}</span>
                  </label>
                ))}
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Output VAT (7.5%)</p>
                    <p className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      {formatNgn(vatResult.outputVat)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)]">
                    <p className="text-[11px] text-[var(--text-secondary)]">Input VAT credit</p>
                    <p className="font-display text-lg font-extrabold text-[var(--text-primary)] tabular-nums mt-0.5">
                      −{formatNgn(vatResult.claimableInputVat)}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#CCFF33] text-[#111418]">
                    <p className="text-[11px] font-semibold text-[#111418]/75">
                      {vatResult.netVatPayable >= 0 ? 'Net VAT payable' : 'VAT credit carry-forward'}
                    </p>
                    <p className="font-display text-lg font-extrabold tabular-nums mt-0.5">
                      {formatNgn(Math.abs(vatResult.netVatPayable))}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[var(--bg-panel-subtle)] p-4 text-xs text-[var(--text-secondary)] space-y-1">
                  <p><strong className="text-[var(--text-primary)]">Formula:</strong> {vatResult.formulaText}</p>
                  <p><strong className="text-[var(--text-primary)]">Legal source:</strong> {vatResult.legalSource}</p>
                  <p><strong className="text-[var(--text-primary)]">Last checked:</strong> {vatResult.lastChecked} · Monthly return due by the 21st of the following month.</p>
                </div>
              </div>
            </div>
          )}

          {/* Worked Examples */}
          <div className="pt-5 border-t border-[var(--border-hairline)] space-y-3.5">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[var(--text-primary)]" />
              <h3 className="font-display text-sm font-extrabold text-[var(--text-primary)]">
                Worked examples (click to load into calculator)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {NIGERIA_WORKED_EXAMPLES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => loadWorkedExample(ex)}
                  className="text-left p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)]/50 hover:bg-[var(--bg-panel-subtle)] transition-colors cursor-pointer space-y-1.5"
                >
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Example · {ex.kind.toUpperCase()} · {ex.accountMode === 'business' ? 'Business' : 'Individual'}
                  </p>
                  <p className="font-display text-sm font-bold text-[var(--text-primary)] leading-snug">
                    {ex.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{ex.scenario}</p>
                  <p className="text-xs font-bold text-[var(--text-primary)] tabular-nums pt-1">
                    {ex.summaryResult}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="noryva-card p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <Calculator className="w-4 h-4 text-[var(--text-primary)]" />
            <span>Active modules for {countryCode}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {modules.filter((m) => m.phase === 1).map((mod) => (
              <div key={mod.id} className="p-4 rounded-2xl bg-[var(--bg-panel-subtle)] space-y-1.5 text-xs">
                <p className="font-bold text-[var(--text-primary)]">{mod.name}</p>
                <p className="text-[var(--text-secondary)]">{mod.summary}</p>
                <p><strong className="text-[var(--text-primary)]">Formula:</strong> {mod.formulaText}</p>
                <p><strong className="text-[var(--text-primary)]">Source:</strong> {mod.legalSource} · Checked {mod.lastChecked}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Phase 2 & Phase 3 Roadmap Cards */}
      {(phase2Modules.length > 0 || phase3Modules.length > 0) && (
        <div className="noryva-card p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-extrabold text-[var(--text-primary)]">
              Phase 2 &amp; Phase 3 taxes (Coming soon)
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              We do not publish unverified calculators. Verified statutory notes are shown below until practitioner review is complete.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...phase2Modules, ...phase3Modules].map(renderPhaseCard)}
          </div>
        </div>
      )}
    </div>
  );
}
export default NigeriaPhaseSuite;
