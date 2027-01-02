import type { CalendarItem, CountryCode, CurrencyCode } from '@/src/types';
import { TAX_RULES } from '@/src/lib/taxEngine';

export type AccountMode = 'individual' | 'business';
export type TaxPhase = 1 | 2 | 3;
export type ModuleStatus = 'live' | 'coming_soon' | 'specialist_only';

export const LAST_CHECKED_DATE = '2026-12-30';

export interface CountryTaxModule {
  id: string;
  countryCode: CountryCode;
  phase: TaxPhase;
  status: ModuleStatus;
  name: string;
  shortLabel: string;
  appliesTo: AccountMode[];
  summary: string;
  formulaText: string;
  legalSource: string;
  lastChecked: string;
  effectiveDate: string;
  dueRule: string;
  notes: string[];
}

export interface NigeriaPitInput {
  grossAnnualIncome: number;
  pensionContribution: number;
  nhfContribution: number;
  nhisContribution: number;
  annualRentPaid: number;
}

export interface NigeriaPitBandLine {
  label: string;
  rate: number;
  amountInBand: number;
  tax: number;
}

export interface NigeriaPitResult {
  grossAnnualIncome: number;
  pensionContribution: number;
  nhfContribution: number;
  nhisContribution: number;
  annualRentPaid: number;
  rentReliefApplied: number;
  rentReliefWasCapped: boolean;
  totalReliefs: number;
  taxableIncome: number;
  bands: NigeriaPitBandLine[];
  totalTax: number;
  netAnnualIncome: number;
  effectiveRate: number;
  marginalRate: number;
  formulaText: string;
  legalSource: string;
  lastChecked: string;
}

export interface NigeriaCitInput {
  annualTurnover: number;
  totalFixedAssets: number;
  assessableProfit: number;
  isExcludedProfessionalService: boolean;
}

export interface NigeriaCitResult {
  annualTurnover: number;
  totalFixedAssets: number;
  assessableProfit: number;
  isExcludedProfessionalService: boolean;
  isSmallCompanyExempt: boolean;
  citRate: number;
  citTax: number;
  developmentLevyRate: number;
  developmentLevy: number;
  totalTax: number;
  profitAfterTax: number;
  reason: string;
  formulaText: string;
  legalSource: string;
  lastChecked: string;
}

export interface NigeriaVatInput {
  taxableSupplies: number;
  exemptOrZeroRatedSupplies: number;
  claimableInputVat: number;
}

export interface NigeriaVatResult {
  taxableSupplies: number;
  exemptOrZeroRatedSupplies: number;
  vatRate: number;
  outputVat: number;
  claimableInputVat: number;
  netVatPayable: number; // positive = payable, negative = credit carry-forward
  formulaText: string;
  legalSource: string;
  lastChecked: string;
}

export interface WorkedExample {
  id: string;
  countryCode: CountryCode;
  kind: 'pit' | 'cit' | 'vat';
  accountMode: AccountMode;
  title: string;
  scenario: string;
  summaryResult: string;
  legalSource: string;
  lastChecked: string;
  pitInput?: NigeriaPitInput;
  citInput?: NigeriaCitInput;
  vatInput?: NigeriaVatInput;
}

export const NIGERIA_PIT_BANDS = [
  { min: 0, max: 800_000, rate: 0, label: 'First ₦800,000 (tax-free)' },
  { min: 800_000, max: 3_000_000, rate: 0.15, label: 'Next ₦2,200,000 (₦800,001 – ₦3M)' },
  { min: 3_000_000, max: 12_000_000, rate: 0.18, label: 'Next ₦9,000,000 (₦3,000,001 – ₦12M)' },
  { min: 12_000_000, max: 25_000_000, rate: 0.21, label: 'Next ₦13,000,000 (₦12,000,001 – ₦25M)' },
  { min: 25_000_000, max: 50_000_000, rate: 0.23, label: 'Next ₦25,000,000 (₦25,000,001 – ₦50M)' },
  { min: 50_000_000, max: null, rate: 0.25, label: 'Income above ₦50,000,000' },
] as const;

export const NIGERIA_RENT_RELIEF_RATE = 0.2;
export const NIGERIA_RENT_RELIEF_CAP = 500_000;
export const NIGERIA_SMALL_CO_TURNOVER_LIMIT = 100_000_000;
export const NIGERIA_SMALL_CO_ASSETS_LIMIT = 250_000_000;
export const NIGERIA_CIT_STANDARD_RATE = 0.3;
export const NIGERIA_DEV_LEVY_RATE = 0.04;
export const NIGERIA_VAT_RATE = 0.075;

export function calculateNigeriaPit(input: NigeriaPitInput): NigeriaPitResult {
  const grossAnnualIncome = Math.max(0, Number(input.grossAnnualIncome) || 0);
  const pensionContribution = Math.max(0, Number(input.pensionContribution) || 0);
  const nhfContribution = Math.max(0, Number(input.nhfContribution) || 0);
  const nhisContribution = Math.max(0, Number(input.nhisContribution) || 0);
  const annualRentPaid = Math.max(0, Number(input.annualRentPaid) || 0);

  const uncappedRentRelief = annualRentPaid * NIGERIA_RENT_RELIEF_RATE;
  const rentReliefApplied = Math.round(Math.min(uncappedRentRelief, NIGERIA_RENT_RELIEF_CAP));
  const rentReliefWasCapped = uncappedRentRelief > NIGERIA_RENT_RELIEF_CAP;

  const totalReliefs = pensionContribution + nhfContribution + nhisContribution + rentReliefApplied;
  const taxableIncome = Math.max(0, grossAnnualIncome - totalReliefs);

  let totalTaxRaw = 0;
  let marginalRate = 0;
  const bands: NigeriaPitBandLine[] = [];

  for (const band of NIGERIA_PIT_BANDS) {
    if (taxableIncome <= band.min) break;
    const upper = band.max === null ? taxableIncome : Math.min(taxableIncome, band.max);
    const amountInBand = Math.max(0, upper - band.min);
    const tax = Math.round(amountInBand * band.rate);
    bands.push({ label: band.label, rate: band.rate, amountInBand, tax });
    totalTaxRaw += tax;
    marginalRate = band.rate;
  }

  const totalTax = Math.round(totalTaxRaw);
  const netAnnualIncome = Math.max(0, grossAnnualIncome - totalTax);
  const effectiveRate = grossAnnualIncome > 0 ? (totalTax / grossAnnualIncome) * 100 : 0;

  return {
    grossAnnualIncome,
    pensionContribution,
    nhfContribution,
    nhisContribution,
    annualRentPaid,
    rentReliefApplied,
    rentReliefWasCapped,
    totalReliefs,
    taxableIncome,
    bands,
    totalTax,
    netAnnualIncome,
    effectiveRate,
    marginalRate,
    formulaText:
      'Taxable Income = Gross Income − (Pension + NHF + NHIS + min(20% × Annual Rent, ₦500,000)), then progressive bands (0% to 25%).',
    legalSource: 'Nigeria Tax Act 2025 (effective January 1, 2026)',
    lastChecked: LAST_CHECKED_DATE,
  };
}

export function calculateNigeriaCit(input: NigeriaCitInput): NigeriaCitResult {
  const annualTurnover = Math.max(0, Number(input.annualTurnover) || 0);
  const totalFixedAssets = Math.max(0, Number(input.totalFixedAssets) || 0);
  const assessableProfit = Math.max(0, Number(input.assessableProfit) || 0);
  const isExcludedProfessionalService = Boolean(input.isExcludedProfessionalService);

  const meetsSizeLimit =
    annualTurnover <= NIGERIA_SMALL_CO_TURNOVER_LIMIT &&
    totalFixedAssets <= NIGERIA_SMALL_CO_ASSETS_LIMIT;
  const isSmallCompanyExempt = meetsSizeLimit && !isExcludedProfessionalService;

  const citRate = isSmallCompanyExempt ? 0 : NIGERIA_CIT_STANDARD_RATE;
  const developmentLevyRate = isSmallCompanyExempt ? 0 : NIGERIA_DEV_LEVY_RATE;
  const citTax = Math.round(assessableProfit * citRate);
  const developmentLevy = Math.round(assessableProfit * developmentLevyRate);
  const totalTax = citTax + developmentLevy;
  const profitAfterTax = Math.max(0, assessableProfit - totalTax);

  let reason: string;
  if (isSmallCompanyExempt) {
    reason =
      'Meets the small-company test (turnover ≤ ₦100M and fixed assets ≤ ₦250M, not marked as an excluded professional service): 0% CIT and 0% Development Levy.';
  } else if (isExcludedProfessionalService && meetsSizeLimit) {
    reason =
      'Turnover and fixed assets are within the limit, but professional service entities may be excluded from small-company exemptions. Standard 30% CIT + 4% Development Levy estimate applied — confirm status with a tax advisor.';
  } else {
    reason =
      'Exceeds small-company thresholds (turnover > ₦100M or fixed assets > ₦250M). Standard 30% CIT and unified 4% Development Levy apply on assessable profit.';
  }

  return {
    annualTurnover,
    totalFixedAssets,
    assessableProfit,
    isExcludedProfessionalService,
    isSmallCompanyExempt,
    citRate,
    citTax,
    developmentLevyRate,
    developmentLevy,
    totalTax,
    profitAfterTax,
    reason,
    formulaText:
      'Small company (turnover ≤ ₦100M & fixed assets ≤ ₦250M, non-excluded): ₦0. Otherwise: (Assessable Profit × 30% CIT) + (Assessable Profit × 4% Development Levy).',
    legalSource: 'Nigeria Tax Act 2025 & Nigeria Tax Administration Act 2025 (effective January 1, 2026)',
    lastChecked: LAST_CHECKED_DATE,
  };
}

export function calculateNigeriaVat(input: NigeriaVatInput): NigeriaVatResult {
  const taxableSupplies = Math.max(0, Number(input.taxableSupplies) || 0);
  const exemptOrZeroRatedSupplies = Math.max(0, Number(input.exemptOrZeroRatedSupplies) || 0);
  const claimableInputVat = Math.max(0, Number(input.claimableInputVat) || 0);

  const outputVat = Math.round(taxableSupplies * NIGERIA_VAT_RATE);
  const netVatPayable = Math.round(outputVat - claimableInputVat);

  return {
    taxableSupplies,
    exemptOrZeroRatedSupplies,
    vatRate: NIGERIA_VAT_RATE,
    outputVat,
    claimableInputVat,
    netVatPayable,
    formulaText: 'Net VAT = (Taxable Supplies × 7.5%) − Claimable Input VAT. Negative result = input VAT credit.',
    legalSource: 'Nigeria Tax Act 2025 (effective January 1, 2026)',
    lastChecked: LAST_CHECKED_DATE,
  };
}

export const NIGERIA_WORKED_EXAMPLES: WorkedExample[] = [
  {
    id: 'ng-pit-designer',
    countryCode: 'NG',
    kind: 'pit',
    accountMode: 'individual',
    title: 'Lagos salaried designer (with rent relief)',
    scenario: 'Earns ₦6,000,000/yr, contributes 8% pension (₦480,000), and pays ₦1,800,000 annual rent.',
    summaryResult: 'Taxable ₦5,160,000 → Est. PIT ₦718,800 (12.0% effective)',
    legalSource: 'Nigeria Tax Act 2025 (effective Jan 1, 2026)',
    lastChecked: LAST_CHECKED_DATE,
    pitInput: {
      grossAnnualIncome: 6_000_000,
      pensionContribution: 480_000,
      nhfContribution: 0,
      nhisContribution: 0,
      annualRentPaid: 1_800_000,
    },
  },
  {
    id: 'ng-pit-rent-cap',
    countryCode: 'NG',
    kind: 'pit',
    accountMode: 'individual',
    title: 'Rent relief cap check (high earner)',
    scenario: 'Earns ₦18,000,000/yr, contributes ₦1,440,000 pension, pays ₦4,000,000 annual rent (capped at ₦500k relief).',
    summaryResult: 'Taxable ₦16,060,000 → Est. PIT ₦2,802,600 (15.6% effective)',
    legalSource: 'Nigeria Tax Act 2025 (effective Jan 1, 2026)',
    lastChecked: LAST_CHECKED_DATE,
    pitInput: {
      grossAnnualIncome: 18_000_000,
      pensionContribution: 1_440_000,
      nhfContribution: 0,
      nhisContribution: 0,
      annualRentPaid: 4_000_000,
    },
  },
  {
    id: 'ng-cit-small',
    countryCode: 'NG',
    kind: 'cit',
    accountMode: 'business',
    title: 'Small trading business (0% CIT & Levy)',
    scenario: '₦65,000,000 turnover, ₦80,000,000 fixed assets, ₦14,000,000 profit (non-professional service).',
    summaryResult: 'Exempt small company → ₦0 CIT + ₦0 Development Levy',
    legalSource: 'Nigeria Tax Act 2025 & NTAA 2025',
    lastChecked: LAST_CHECKED_DATE,
    citInput: {
      annualTurnover: 65_000_000,
      totalFixedAssets: 80_000_000,
      assessableProfit: 14_000_000,
      isExcludedProfessionalService: false,
    },
  },
  {
    id: 'ng-cit-medium',
    countryCode: 'NG',
    kind: 'cit',
    accountMode: 'business',
    title: 'Medium company (30% CIT + 4% Dev Levy)',
    scenario: '₦180,000,000 turnover, ₦300,000,000 fixed assets, ₦40,000,000 assessable profit.',
    summaryResult: 'Est. ₦12,000,000 CIT + ₦1,600,000 Dev Levy = ₦13,600,000',
    legalSource: 'Nigeria Tax Act 2025 & NTAA 2025',
    lastChecked: LAST_CHECKED_DATE,
    citInput: {
      annualTurnover: 180_000_000,
      totalFixedAssets: 300_000_000,
      assessableProfit: 40_000_000,
      isExcludedProfessionalService: false,
    },
  },
  {
    id: 'ng-vat-monthly',
    countryCode: 'NG',
    kind: 'vat',
    accountMode: 'business',
    title: 'Monthly VAT with input tax credit',
    scenario: '₦12,000,000 taxable sales, ₦2,000,000 exempt essentials, and ₦250,000 claimable input VAT.',
    summaryResult: 'Output ₦900,000 − Input ₦250,000 = ₦650,000 net VAT',
    legalSource: 'Nigeria Tax Act 2025 (effective Jan 1, 2026)',
    lastChecked: LAST_CHECKED_DATE,
    vatInput: {
      taxableSupplies: 12_000_000,
      exemptOrZeroRatedSupplies: 2_000_000,
      claimableInputVat: 250_000,
    },
  },
];

export const NIGERIA_TAX_MODULES: CountryTaxModule[] = [
  {
    id: 'ng_pit',
    countryCode: 'NG',
    phase: 1,
    status: 'live',
    name: 'Personal Income Tax (PIT) with Rent Relief',
    shortLabel: 'PIT + Rent Relief',
    appliesTo: ['individual'],
    summary:
      'Progressive annual income tax bands from 0% (first ₦800,000) up to 25% above ₦50M, with the new Rent Relief replacing CRA.',
    formulaText: 'Taxable = Gross − (Pension + NHF + NHIS + min(20% × Annual Rent, ₦500,000)), then progressive bands.',
    legalSource: 'Nigeria Tax Act 2025',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2026-01-01',
    dueRule: 'Annual return due March 31 of the following year (State IRS / FCT-IRS).',
    notes: [
      'The old Consolidated Relief Allowance (CRA) is removed under the Nigeria Tax Act 2025.',
      'Rent relief is capped at 20% of annual rent paid up to ₦500,000.',
      'Low-income earners at or below the national minimum wage fall inside the 0% band.',
    ],
  },
  {
    id: 'ng_cit',
    countryCode: 'NG',
    phase: 1,
    status: 'live',
    name: 'Companies Income Tax (CIT) & Development Levy',
    shortLabel: 'CIT + Dev Levy',
    appliesTo: ['business'],
    summary:
      'Checks small-company eligibility (0% CIT & 0% Levy) and estimates 30% CIT plus the unified 4% Development Levy for larger companies.',
    formulaText: 'Small company (≤ ₦100M turnover & ≤ ₦250M fixed assets, non-excluded): ₦0. Else: Profit × (30% + 4%).',
    legalSource: 'Nigeria Tax Act 2025 & Nigeria Tax Administration Act 2025',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2026-01-01',
    dueRule: 'Due within 6 months after the company’s accounting year-end (June 30 for Dec 31 year-end).',
    notes: [
      'Unified 4% Development Levy replaces multiple fragmented historical levies.',
      'Professional services may not qualify for small-company exemptions; verify with a tax advisor.',
    ],
  },
  {
    id: 'ng_vat',
    countryCode: 'NG',
    phase: 1,
    status: 'live',
    name: 'Value Added Tax (VAT)',
    shortLabel: 'VAT (7.5%)',
    appliesTo: ['business'],
    summary:
      'Standard 7.5% VAT estimate comparing output VAT on taxable supplies against claimable input VAT paid on business costs.',
    formulaText: 'Net VAT Payable = (Taxable Supplies × 7.5%) − Claimable Input VAT.',
    legalSource: 'Nigeria Tax Act 2025',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2026-01-01',
    dueRule: 'Monthly filing & remittance due on or before the 21st of the following month.',
    notes: [
      'Essential goods such as basic food, healthcare, education, rent, public transport, and renewable energy receive exemption or zero-rating.',
      'Confirm VAT registration thresholds and invoice formatting with NRS.',
    ],
  },
  {
    id: 'ng_wht',
    countryCode: 'NG',
    phase: 2,
    status: 'coming_soon',
    name: 'Withholding Tax (WHT)',
    shortLabel: 'WHT',
    appliesTo: ['individual', 'business'],
    summary:
      'Advance tax deducted at source on payments like dividends/interest/rent (10%), resident consultancy (5%), non-resident consultancy (10%), and non-manufacturer supply of goods (2%).',
    formulaText: 'Interactive calculator held as Coming soon until transaction-level exceptions are verified by a practitioner.',
    legalSource: 'Deduction of Tax at Source (Withholding) Regulations 2024',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2024-07-01',
    dueRule: 'Due not later than the 21st day of the month following the deduction.',
    notes: [
      'Small companies (≤ ₦25M turnover under the 2024 WHT Regulations) can qualify for exemption from deducting WHT on transactions ≤ ₦2M/month with a valid TIN.',
      'Missing vendor TIN triggers higher penalty withholding rates.',
    ],
  },
  {
    id: 'ng_paye',
    countryCode: 'NG',
    phase: 2,
    status: 'coming_soon',
    name: 'Pay-As-You-Earn (PAYE) Payroll',
    shortLabel: 'PAYE',
    appliesTo: ['business'],
    summary:
      'Monthly employer deductions from employee salaries mapped to Nigeria Tax Act 2025 progressive bands.',
    formulaText: 'Multi-employee payroll calculator is Coming soon. Use the live PIT calculator for a single-employee annual estimate.',
    legalSource: 'Nigeria Tax Act 2025 & Nigeria Tax Administration Act 2025',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2026-01-01',
    dueRule: 'Monthly remittance by the 10th of the next month; annual employer return by January 31.',
    notes: ['Filed with the relevant State Internal Revenue Service or FCT-IRS where employees reside.'],
  },
  {
    id: 'ng_cgt',
    countryCode: 'NG',
    phase: 2,
    status: 'coming_soon',
    name: 'Capital Gains Tax (CGT)',
    shortLabel: 'CGT',
    appliesTo: ['individual', 'business'],
    summary:
      'Gains from disposing chargeable assets, including digital/virtual assets and indirect transfers: 30% for companies, progressive PIT bands for individuals.',
    formulaText: 'Asset-by-asset CGT calculator is Coming soon while cost-basis, rollover, and digital asset rules undergo specialist review.',
    legalSource: 'Nigeria Tax Act 2025',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2026-01-01',
    dueRule: 'Individuals: alongside annual PIT by March 31. Companies: alongside CIT return.',
    notes: ['Replaces the legacy flat 10% CGT regime under the repealed Capital Gains Tax Act.'],
  },
  {
    id: 'ng_petroleum',
    countryCode: 'NG',
    phase: 3,
    status: 'specialist_only',
    name: 'Petroleum Profits & Hydrocarbon Tax',
    shortLabel: 'Petroleum Taxes',
    appliesTo: ['business'],
    summary:
      'Upstream oil & gas fiscal rules: 15% PPL / 30% PML Hydrocarbon Tax, 50% deep offshore PSC, and legacy 85% / 65.75% PPT provisions.',
    formulaText: 'No self-serve calculator — requires licensed upstream petroleum tax specialist review.',
    legalSource: 'Nigeria Tax Act 2025, Chapter 3',
    lastChecked: LAST_CHECKED_DATE,
    effectiveDate: '2026-01-01',
    dueRule: 'Annual return within 5 months after accounting year-end; monthly estimated installments.',
    notes: ['Because of ring-fencing, PSC cost-oil caps, and transitional OML/PML licences, always engage an upstream tax specialist.'],
  },
];

export function getModulesForCountry(countryCode?: CountryCode | '' | null): CountryTaxModule[] {
  if (!countryCode) return [];
  if (countryCode === 'NG') return NIGERIA_TAX_MODULES;
  const rule = TAX_RULES[countryCode];
  if (!rule) return [];
  return [
    {
      id: `${countryCode.toLowerCase()}_income`,
      countryCode,
      phase: 1,
      status: 'live',
      name: `${rule.countryName} Income Tax Estimate`,
      shortLabel: 'Income Tax',
      appliesTo: ['individual'],
      summary: `Illustrative progressive income tax schedule in ${rule.currency} (${rule.authorityName}).`,
      formulaText: 'Taxable Basis = Declared Income − Eligible Adjustments − Standard Allowance, then progressive schedule bands.',
      legalSource: `${rule.authorityName} · Rule ${rule.ruleVersion}`,
      lastChecked: LAST_CHECKED_DATE,
      effectiveDate: rule.effectiveDate,
      dueRule: rule.upcomingDeadlines[0]
        ? `Next statutory milestone: ${rule.upcomingDeadlines[0].title} (${rule.upcomingDeadlines[0].dueDate}).`
        : 'Confirm filing schedule with your local tax authority.',
      notes: rule.notes,
    },
    {
      id: `${countryCode.toLowerCase()}_corp`,
      countryCode,
      phase: 1,
      status: 'live',
      name: `${rule.countryName} Corporate Benchmark`,
      shortLabel: 'Corporate Tax',
      appliesTo: ['business'],
      summary: `Illustrative corporate benchmark rate (${Math.round(rule.corporateFlatRate * 100)}%) applied in the Tax Centre for Registered Company status.`,
      formulaText: `Estimated Corporate Tax = Taxable Profit × ${Math.round(rule.corporateFlatRate * 100)}%.`,
      legalSource: `${rule.authorityName} · Rule ${rule.ruleVersion}`,
      lastChecked: LAST_CHECKED_DATE,
      effectiveDate: rule.effectiveDate,
      dueRule: 'Confirm company year-end filing deadlines with a licensed advisor.',
      notes: ['Local surcharges, credits, or small-business rebates may apply.'],
    },
    {
      id: `${countryCode.toLowerCase()}_indirect`,
      countryCode,
      phase: 2,
      status: 'coming_soon',
      name: `${rule.countryName} VAT / GST / Indirect & Payroll`,
      shortLabel: 'Indirect & Payroll',
      appliesTo: ['business'],
      summary: 'Country-specific indirect tax, withholding, and payroll calculators will roll out using this same modular rule pack structure.',
      formulaText: 'Not yet published for this jurisdiction — marked Coming soon until locally verified.',
      legalSource: 'Pending jurisdiction verification',
      lastChecked: LAST_CHECKED_DATE,
      effectiveDate: rule.effectiveDate,
      dueRule: 'Check local tax authority schedule.',
      notes: ['Local indirect, withholding, and payroll rule packs are published once locally verified.'],
    },
  ];
}

export interface StatutoryDeadlineTemplate {
  title: string;
  dueDate: string; // YYYY-MM-DD
  category: string;
  appliesTo: AccountMode[];
  notes: string;
}

function nextMonthDay(day: number): string {
  const now = new Date();
  const candidate = new Date(now.getFullYear(), now.getMonth(), day);
  if (candidate <= now) {
    candidate.setMonth(candidate.getMonth() + 1);
  }
  return candidate.toISOString().slice(0, 10);
}

export function getStatutoryDeadlinesForCountry(
  countryCode: CountryCode | '' | null | undefined,
  accountMode: AccountMode,
  year = new Date().getFullYear()
): StatutoryDeadlineTemplate[] {
  if (!countryCode) return [];
  const nextYear = year + 1;
  if (countryCode === 'NG') {
    const list: StatutoryDeadlineTemplate[] = [
      {
        title: 'Annual Personal Income Tax Return (State IRS / FCT-IRS)',
        dueDate: `${nextYear}-03-31`,
        category: 'Annual Return',
        appliesTo: ['individual'],
        notes: 'Source: Nigeria Tax Act 2025 & NTAA 2025. Verify exact state filing portal dates.',
      },
      {
        title: 'Monthly VAT Filing & Remittance (NRS)',
        dueDate: nextMonthDay(21),
        category: 'VAT / Indirect',
        appliesTo: ['business'],
        notes: 'Due on or before the 21st of the month following the supply.',
      },
      {
        title: 'Monthly Withholding Tax (WHT) Return',
        dueDate: nextMonthDay(21),
        category: 'Withholding Tax',
        appliesTo: ['business'],
        notes: 'Due by the 21st of the following month (Deduction of Tax at Source Regs 2024).',
      },
      {
        title: 'Monthly PAYE Employee Tax Remittance',
        dueDate: nextMonthDay(10),
        category: 'PAYE / Payroll',
        appliesTo: ['business'],
        notes: 'Due by the 10th of the month following payroll deduction.',
      },
      {
        title: 'Annual Employer PAYE Return (Form H1)',
        dueDate: `${nextYear}-01-31`,
        category: 'PAYE / Payroll',
        appliesTo: ['business'],
        notes: 'Annual schedule of employee emoluments and PAYE deductions.',
      },
      {
        title: 'Companies Income Tax Return (Dec 31 year-end)',
        dueDate: `${nextYear}-06-30`,
        category: 'Corporate Tax',
        appliesTo: ['business'],
        notes: 'Within 6 months after accounting year-end under NTAA 2025.',
      },
    ];
    return list.filter((d) => d.appliesTo.includes(accountMode));
  }

  const rule = TAX_RULES[countryCode];
  if (!rule) return [];
  return rule.upcomingDeadlines.map((d) => ({
    title: d.title,
    dueDate: d.dueDate,
    category: d.category,
    appliesTo: ['individual', 'business'],
    notes: `Source: ${rule.authorityName} (${rule.ruleVersion}). Verify locally.`,
  }));
}

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsDate(dateStr: string): string {
  const clean = dateStr.replace(/-/g, '').slice(0, 8);
  return clean;
}

function addOneDayIcs(dateStr: string): string {
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

export function buildIcsCalendar(items: Array<Pick<CalendarItem, 'id' | 'title' | 'dueDate' | 'category' | 'countryCode' | 'notes'>>): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Noryva//Tax Compliance Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const item of items) {
    if (!item.dueDate || !/^\d{4}-\d{2}-\d{2}/.test(item.dueDate)) continue;
    const dtStart = toIcsDate(item.dueDate);
    const dtEnd = addOneDayIcs(item.dueDate);
    const desc = [
      `Category: ${item.category}`,
      `Jurisdiction: ${item.countryCode}`,
      item.notes || '',
      'Illustrative reminder from Noryva — verify official deadlines with your tax authority.',
    ]
      .filter(Boolean)
      .join('\n');

    lines.push(
      'BEGIN:VEVENT',
      `UID:noryva-${escapeIcsText(item.id)}@noryva.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeIcsText(item.title)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Reminder: ${item.title} due in 7 days`)}`,
      'TRIGGER:-P7D',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Reminder: ${item.title} due tomorrow`)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(
  items: Array<Pick<CalendarItem, 'id' | 'title' | 'dueDate' | 'category' | 'countryCode' | 'notes'>>,
  filename = 'noryva-tax-deadlines.ics'
): void {
  const ics = buildIcsCalendar(items);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatCurrencyAmountSimple(amount: number, currency?: CurrencyCode | '' | null): string {
  const sym =
    currency === 'NGN'
      ? '₦'
      : currency === 'GHS'
        ? '₵'
        : currency === 'GBP'
          ? '£'
          : currency === 'EUR'
            ? '€'
            : currency === 'USD' || currency === 'CAD' || currency === 'AUD'
              ? '$'
              : currency
                ? `${currency} `
                : '';
  return `${sym}${Math.round(amount).toLocaleString('en-US')}`;
}
