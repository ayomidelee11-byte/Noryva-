import type { CountryCode, CurrencyCode, FilingStatus } from '@/src/types';

export interface TaxBand {
  upTo: number | null; // null means infinity
  rate: number; // e.g., 0.10 = 10%
  label: string;
}

export interface JurisdictionRule {
  countryCode: CountryCode;
  countryName: string;
  currency: CurrencyCode;
  taxYear: number;
  ruleVersion: string;
  effectiveDate: string;
  authorityName: string;
  standardAllowance: Record<FilingStatus, number>;
  corporateFlatRate: number;
  bands: TaxBand[];
  notes: string[];
  upcomingDeadlines: Array<{ title: string; dueDate: string; category: string }>;
}

export const TAX_RULES: Record<CountryCode, JurisdictionRule> = {
  US: {
    countryCode: 'US',
    countryName: 'United States',
    currency: 'USD',
    taxYear: 2026,
    ruleVersion: 'US-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'IRS (Illustrative Federal Schedule)',
    standardAllowance: {
      single: 15000,
      married_joint: 30000,
      sole_proprietor: 15000,
      company: 0,
    },
    corporateFlatRate: 0.21,
    bands: [
      { upTo: 11925, rate: 0.1, label: '10% Federal Band' },
      { upTo: 48475, rate: 0.12, label: '12% Federal Band' },
      { upTo: 103350, rate: 0.22, label: '22% Federal Band' },
      { upTo: 197300, rate: 0.24, label: '24% Federal Band' },
      { upTo: 250525, rate: 0.32, label: '32% Federal Band' },
      { upTo: null, rate: 0.35, label: '35%+ Top Band' },
    ],
    notes: [
      'Illustrative federal-only income tax bands; state, local, and self-employment taxes are excluded.',
      'Standard allowance varies by filing status before progressive brackets are applied.',
    ],
    upcomingDeadlines: [
      { title: 'Q1 Estimated Tax Payment (1040-ES)', dueDate: '2026-04-15', category: 'Estimated Tax' },
      { title: 'Q2 Estimated Tax Payment (1040-ES)', dueDate: '2026-06-15', category: 'Estimated Tax' },
      { title: 'Q3 Estimated Tax Payment (1040-ES)', dueDate: '2026-09-15', category: 'Estimated Tax' },
      { title: 'Annual 1040 Filing Deadline', dueDate: '2027-04-15', category: 'Annual Return' },
    ],
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currency: 'GBP',
    taxYear: 2026,
    ruleVersion: 'GB-2026.1',
    effectiveDate: '2026-04-06',
    authorityName: 'HMRC (Illustrative Income Tax Bands)',
    standardAllowance: {
      single: 12570,
      married_joint: 12570,
      sole_proprietor: 12570,
      company: 0,
    },
    corporateFlatRate: 0.25,
    bands: [
      { upTo: 37700, rate: 0.2, label: '20% Basic Rate' },
      { upTo: 112570, rate: 0.4, label: '40% Higher Rate' },
      { upTo: null, rate: 0.45, label: '45% Additional Rate' },
    ],
    notes: [
      'Illustrative rUK Income Tax bands excluding National Insurance Contributions (NICs).',
      'Company status applies an illustrative main Corporation Tax rate.',
    ],
    upcomingDeadlines: [
      { title: 'UK Self Assessment Second Payment on Account', dueDate: '2026-07-31', category: 'Estimated Tax' },
      { title: 'Register for Self Assessment (New Filers)', dueDate: '2026-10-05', category: 'Compliance' },
      { title: 'Online Self Assessment Return & Balancing Payment', dueDate: '2027-01-31', category: 'Annual Return' },
    ],
  },
  NG: {
    countryCode: 'NG',
    countryName: 'Nigeria',
    currency: 'NGN',
    taxYear: 2026,
    ruleVersion: 'NG-NTA2025-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'NRS / State IRS (Nigeria Tax Act 2025, effective Jan 1, 2026)',
    standardAllowance: {
      single: 800000,
      married_joint: 800000,
      sole_proprietor: 800000,
      company: 0,
    },
    corporateFlatRate: 0.3,
    bands: [
      { upTo: 2200000, rate: 0.15, label: '15% Band (₦800k–₦3M)' },
      { upTo: 11200000, rate: 0.18, label: '18% Band (₦3M–₦12M)' },
      { upTo: 24200000, rate: 0.21, label: '21% Band (₦12M–₦25M)' },
      { upTo: 49200000, rate: 0.23, label: '23% Band (₦25M–₦50M)' },
      { upTo: null, rate: 0.25, label: '25% Top Band (> ₦50M)' },
    ],
    notes: [
      'Nigeria Tax Act 2025 (effective Jan 1, 2026): ₦0–₦800,000 zero-rate band, then progressive bands from 15% to 25%.',
      'Includes statutory deductions (pension/NHF/NHIS) and rent relief capped at 20% of annual rent up to ₦500,000.',
      'Small-company CIT exemption check applies at ≤ ₦100M annual turnover and ≤ ₦250M fixed assets. Verify with NRS/State IRS.',
    ],
    upcomingDeadlines: [
      { title: 'Annual Personal Income Tax Return (NRS / State IRS)', dueDate: '2026-03-31', category: 'Annual Return' },
      { title: 'Monthly VAT Filing Reminder', dueDate: '2026-05-21', category: 'VAT / Indirect' },
      { title: 'Companies Income Tax Filing Check', dueDate: '2026-06-30', category: 'Corporate Tax' },
    ],
  },
  GH: {
    countryCode: 'GH',
    countryName: 'Ghana',
    currency: 'GHS',
    taxYear: 2026,
    ruleVersion: 'GH-GRA-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'Ghana Revenue Authority (GRA PAYE Illustrative Schedule)',
    standardAllowance: {
      single: 5880,
      married_joint: 5880,
      sole_proprietor: 5880,
      company: 0,
    },
    corporateFlatRate: 0.25,
    bands: [
      { upTo: 1320, rate: 0.05, label: '5% Band (₵5,880–₵7,200)' },
      { upTo: 2880, rate: 0.1, label: '10% Band (₵7,200–₵8,760)' },
      { upTo: 40880, rate: 0.175, label: '17.5% Band (₵8,760–₵46,760)' },
      { upTo: 232880, rate: 0.25, label: '25% Band (₵46,760–₵238,760)' },
      { upTo: 599120, rate: 0.3, label: '30% Band (₵238,760–₵605,000)' },
      { upTo: null, rate: 0.35, label: '35% Top Band (> ₵605,000)' },
    ],
    notes: [
      'First ₵5,880 of annual chargeable income is taxed at 0% before progressive 5%–35% PAYE bands.',
      'Company status reflects the standard 25% corporate tax benchmark. Verify final obligations with GRA.',
    ],
    upcomingDeadlines: [
      { title: 'Monthly PAYE & SSNIT Remittance', dueDate: '2026-05-15', category: 'Estimated Tax' },
      { title: 'Annual Personal Income Tax Return (GRA)', dueDate: '2026-04-30', category: 'Annual Return' },
      { title: 'Corporate Income Tax Filing Check', dueDate: '2026-04-30', category: 'Corporate Tax' },
    ],
  },
  CN: {
    countryCode: 'CN',
    countryName: 'China',
    currency: 'CNY',
    taxYear: 2026,
    ruleVersion: 'CN-IIT-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'State Taxation Administration (STA — Comprehensive Income)',
    standardAllowance: {
      single: 60000,
      married_joint: 60000,
      sole_proprietor: 60000,
      company: 0,
    },
    corporateFlatRate: 0.25,
    bands: [
      { upTo: 36000, rate: 0.03, label: '3% Band (≤ ¥36k)' },
      { upTo: 144000, rate: 0.1, label: '10% Band (¥36k–¥144k)' },
      { upTo: 300000, rate: 0.2, label: '20% Band (¥144k–¥300k)' },
      { upTo: 420000, rate: 0.25, label: '25% Band (¥300k–¥420k)' },
      { upTo: 660000, rate: 0.3, label: '30% Band (¥420k–¥660k)' },
      { upTo: 960000, rate: 0.35, label: '35% Band (¥660k–¥960k)' },
      { upTo: null, rate: 0.45, label: '45% Top Band (> ¥960k)' },
    ],
    notes: [
      'Annual comprehensive income standard deduction of ¥60,000 applied before 3%–45% brackets.',
      'Social insurance (Shebao/Gongjijin) and special additional deductions should be verified with the local STA bureau.',
    ],
    upcomingDeadlines: [
      { title: 'Annual Comprehensive IIT Reconciliation', dueDate: '2026-06-30', category: 'Annual Return' },
      { title: 'Q2 Corporate Provisional Filing', dueDate: '2026-07-15', category: 'Corporate Tax' },
    ],
  },
  CA: {
    countryCode: 'CA',
    countryName: 'Canada',
    currency: 'CAD',
    taxYear: 2026,
    ruleVersion: 'CA-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'CRA (Illustrative Federal Brackets)',
    standardAllowance: {
      single: 16129,
      married_joint: 16129,
      sole_proprietor: 16129,
      company: 0,
    },
    corporateFlatRate: 0.15,
    bands: [
      { upTo: 57375, rate: 0.15, label: '15% Federal Band' },
      { upTo: 114750, rate: 0.205, label: '20.5% Federal Band' },
      { upTo: 177882, rate: 0.26, label: '26% Federal Band' },
      { upTo: null, rate: 0.29, label: '29%+ Federal Band' },
    ],
    notes: [
      'Illustrative federal-only schedule; provincial income taxes and CPP/EI are excluded.',
      'Company status reflects an illustrative federal small business rate benchmark.',
    ],
    upcomingDeadlines: [
      { title: 'Q2 Federal Tax Instalment', dueDate: '2026-06-15', category: 'Estimated Tax' },
      { title: 'Self-Employed Return Filing', dueDate: '2026-06-15', category: 'Annual Return' },
      { title: 'Q3 Federal Tax Instalment', dueDate: '2026-09-15', category: 'Estimated Tax' },
    ],
  },
  DE: {
    countryCode: 'DE',
    countryName: 'Germany',
    currency: 'EUR',
    taxYear: 2026,
    ruleVersion: 'DE-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'BZSt (Illustrative Einkommensteuer Schedule)',
    standardAllowance: {
      single: 12096,
      married_joint: 24192,
      sole_proprietor: 12096,
      company: 0,
    },
    corporateFlatRate: 0.15,
    bands: [
      { upTo: 17443, rate: 0.14, label: '14% Entry Band' },
      { upTo: 68480, rate: 0.3, label: '30% Progressive Mid' },
      { upTo: 277825, rate: 0.42, label: '42% Top Rate' },
      { upTo: null, rate: 0.45, label: '45% Wealth Band' },
    ],
    notes: [
      'Simplified step-band approximation of German progressive income tax.',
      'Trade tax (Gewerbesteuer), solidarity surcharge, and church tax are excluded.',
    ],
    upcomingDeadlines: [
      { title: 'Q2 Income Tax Prepayment', dueDate: '2026-06-10', category: 'Estimated Tax' },
      { title: 'Standard Annual Tax Return (Unrepresented)', dueDate: '2026-07-31', category: 'Annual Return' },
      { title: 'Q3 Income Tax Prepayment', dueDate: '2026-09-10', category: 'Estimated Tax' },
    ],
  },
  KE: {
    countryCode: 'KE',
    countryName: 'Kenya',
    currency: 'KES',
    taxYear: 2026,
    ruleVersion: 'KE-2026.1',
    effectiveDate: '2026-01-01',
    authorityName: 'KRA (Illustrative Annualized Bands)',
    standardAllowance: {
      single: 288000,
      married_joint: 288000,
      sole_proprietor: 288000,
      company: 0,
    },
    corporateFlatRate: 0.3,
    bands: [
      { upTo: 100000, rate: 0.25, label: '25% Band' },
      { upTo: 5712000, rate: 0.3, label: '30% Band' },
      { upTo: 9312000, rate: 0.325, label: '32.5% Band' },
      { upTo: null, rate: 0.35, label: '35% Top Band' },
    ],
    notes: [
      'Illustrative annualized bands excluding SHIF, housing levy, and NSSF adjustments.',
      'Verify final personal relief figures with KRA iTax or a certified tax agent.',
    ],
    upcomingDeadlines: [
      { title: 'KRA Annual Income Tax Return', dueDate: '2026-06-30', category: 'Annual Return' },
      { title: 'Q2 Instalment Tax Due', dueDate: '2026-06-20', category: 'Estimated Tax' },
      { title: 'Q3 Instalment Tax Due', dueDate: '2026-09-20', category: 'Estimated Tax' },
    ],
  },
  ZA: {
    countryCode: 'ZA',
    countryName: 'South Africa',
    currency: 'ZAR',
    taxYear: 2026,
    ruleVersion: 'ZA-2026.1',
    effectiveDate: '2026-03-01',
    authorityName: 'SARS (Illustrative Individual Brackets)',
    standardAllowance: {
      single: 95750,
      married_joint: 95750,
      sole_proprietor: 95750,
      company: 0,
    },
    corporateFlatRate: 0.27,
    bands: [
      { upTo: 237100, rate: 0.18, label: '18% Band' },
      { upTo: 370500, rate: 0.26, label: '26% Band' },
      { upTo: 512800, rate: 0.31, label: '31% Band' },
      { upTo: 673000, rate: 0.36, label: '36% Band' },
      { upTo: 857900, rate: 0.39, label: '39% Band' },
      { upTo: null, rate: 0.41, label: '41%+ Top Band' },
    ],
    notes: [
      'Illustrative schedule modeling primary rebate threshold before progressive bands.',
      'Medical aid credits and retirement annuity deductions should be confirmed with a practitioner.',
    ],
    upcomingDeadlines: [
      { title: '1st Provisional Tax Return (IRP6)', dueDate: '2026-08-31', category: 'Estimated Tax' },
      { title: 'Non-Provisional Individual Filing', dueDate: '2026-10-20', category: 'Annual Return' },
      { title: '2nd Provisional Tax Return (IRP6)', dueDate: '2027-02-28', category: 'Estimated Tax' },
    ],
  },
};

export const JURISDICTION_LIST = Object.values(TAX_RULES).sort((a, b) =>
  a.countryName.localeCompare(b.countryName)
);

export interface TaxBandBreakdown {
  label: string;
  taxableAmount: number;
  rate: number;
  tax: number;
}

export interface TaxCalculationResult {
  countryCode: CountryCode;
  countryName: string;
  currency: CurrencyCode;
  taxYear: number;
  ruleVersion: string;
  filingStatus: FilingStatus;
  declaredIncome: number;
  eligibleAdjustments: number;
  standardAllowance: number;
  taxableBasis: number;
  estimatedTax: number;
  effectiveRate: number;
  bandBreakdown: TaxBandBreakdown[];
  notes: string[];
  disclaimer: string;
}

export function calculateTaxEstimate(params: {
  countryCode: CountryCode;
  filingStatus: FilingStatus;
  declaredIncome: number;
  eligibleAdjustments: number;
  overrideRuleVersion?: string;
}): TaxCalculationResult {
  const rule = TAX_RULES[params.countryCode];
  if (!rule) {
    throw new Error(`Unsupported or unselected tax jurisdiction: ${String(params.countryCode || 'none')}`);
  }
  const declaredIncome = Math.max(0, Number(params.declaredIncome) || 0);
  const eligibleAdjustments = Math.max(0, Number(params.eligibleAdjustments) || 0);
  const standardAllowance = rule.standardAllowance[params.filingStatus] ?? 0;

  const taxableBasis = Math.max(0, declaredIncome - eligibleAdjustments - standardAllowance);

  let estimatedTax = 0;
  const bandBreakdown: TaxBandBreakdown[] = [];

  if (params.filingStatus === 'company') {
    estimatedTax = taxableBasis * rule.corporateFlatRate;
    bandBreakdown.push({
      label: `Corporate Benchmark (${Math.round(rule.corporateFlatRate * 100)}%)`,
      taxableAmount: taxableBasis,
      rate: rule.corporateFlatRate,
      tax: estimatedTax,
    });
  } else {
    let previousLimit = 0;
    let remaining = taxableBasis;

    for (const band of rule.bands) {
      if (remaining <= 0) break;
      const span = band.upTo === null ? remaining : Math.max(0, band.upTo - previousLimit);
      const amountInBand = Math.min(remaining, span);
      const taxInBand = amountInBand * band.rate;

      bandBreakdown.push({
        label: band.label,
        taxableAmount: amountInBand,
        rate: band.rate,
        tax: taxInBand,
      });

      estimatedTax += taxInBand;
      remaining -= amountInBand;
      previousLimit = band.upTo ?? previousLimit;
    }
  }

  const effectiveRate = declaredIncome > 0 ? (estimatedTax / declaredIncome) * 100 : 0;

  return {
    countryCode: rule.countryCode,
    countryName: rule.countryName,
    currency: rule.currency,
    taxYear: rule.taxYear,
    ruleVersion: params.overrideRuleVersion || rule.ruleVersion,
    filingStatus: params.filingStatus,
    declaredIncome,
    eligibleAdjustments,
    standardAllowance,
    taxableBasis,
    estimatedTax,
    effectiveRate,
    bandBreakdown,
    notes: rule.notes,
    disclaimer:
      'Estimate only — illustrative calculation generated from simplified rule metadata. Not a government portal, tax filing, or legal advice.',
  };
}

export function computeAssessmentCompleteness(params: {
  hasProfile: boolean;
  incomeCount: number;
  expenseCount: number;
  needsReviewCount: number;
  hasReviewedDeductibility: boolean;
}): number {
  let score = 0;
  if (params.hasProfile) score += 25;
  if (params.incomeCount > 0) score += 25;
  if (params.expenseCount > 0) score += 15;
  if (params.needsReviewCount === 0 && (params.incomeCount > 0 || params.expenseCount > 0)) score += 20;
  else if (params.needsReviewCount <= 2) score += 10;
  if (params.hasReviewedDeductibility) score += 15;
  return Math.min(100, score);
}
