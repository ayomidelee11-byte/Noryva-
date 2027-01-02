import rawProfiles from '@/src/data/taxProfiles.json';
import type { CountryCode, CurrencyCode } from '@/src/types';

export type CalculatorCountryCode = 'NG' | 'GH' | 'UK' | 'CA' | 'CN' | 'US';

export const SUPPORTED_COUNTRY_ORDER: readonly CalculatorCountryCode[] = ['CA', 'CN', 'GH', 'NG', 'UK', 'US'] as const;

export interface ProfileBracket {
  min: number;
  max: number | null;
  rate: number;
  label: string;
}

export interface TaxProfileSampleRow {
  id: string;
  label: string;
  income: number;
  deduction: number;
  taxRate: number;
}

export interface TaxProfile {
  code: CalculatorCountryCode;
  isoCode: CountryCode;
  isPrimary: boolean;
  countryName: string;
  currency: CurrencyCode;
  symbol: string;
  locale: string;
  decimals: number;
  roundingMode: 'nearest_unit' | 'two_decimals';
  taxYear: number;
  ruleVersion: string;
  effectiveDate: string;
  actTitle: string;
  authorityName: string;
  authorityDisclaimer: string;
  excelHeaders: {
    stream: string;
    income: string;
    deduction: string;
    taxable: string;
    rate: string;
    tax: string;
    net: string;
  };
  brackets: ProfileBracket[];
  sampleRows: TaxProfileSampleRow[];
  // Nigeria-specific
  zeroRateThreshold?: number;
  rentReliefRate?: number;
  rentReliefCap?: number;
  pensionDefaultRate?: number;
  nhfDefaultRate?: number;
  citCheck?: {
    turnoverThreshold: number;
    fixedAssetThreshold: number;
    smallCompanyRate: number;
    standardRate: number;
    label: string;
  };
  // US-specific
  filingStatuses?: Array<{
    id: 'single' | 'married_joint' | 'head_household';
    label: string;
    standardDeduction: number;
    brackets: ProfileBracket[];
  }>;
  // CA-specific
  basicPersonalAmount?: number;
  provinces?: Array<{
    code: string;
    name: string;
    estEffectiveRate: number;
    note: string;
  }>;
  // CN-specific
  standardDeduction?: number;
  // UK-specific
  personalAllowance?: number;
  personalAllowanceTaperStart?: number;
  nationalInsurance?: {
    primaryThreshold: number;
    upperEarningsLimit: number;
    mainRate: number;
    upperRate: number;
  };
  regions?: Array<{
    id: 'ruk' | 'scotland';
    label: string;
    brackets: ProfileBracket[];
  }>;
}

export interface CalculatorAdjustments {
  // NG
  ngPensionEnabled: boolean;
  ngPensionAmount: number;
  ngNhfEnabled: boolean;
  ngNhfAmount: number;
  ngNhisAmount: number;
  ngAnnualRent: number;
  ngCitEnabled: boolean;
  ngCitTurnover: number;
  ngCitFixedAssets: number;
  // US
  usFilingStatus: 'single' | 'married_joint' | 'head_household';
  usStateRatePct: number;
  // CA
  caProvinceCode: string;
  // CN
  cnSocialInsurance: number;
  cnSpecialDeductions: number;
  // UK
  ukRegion: 'ruk' | 'scotland';
  ukIncludeNi: boolean;
  ukPensionAmount: number;
}

export const DEFAULT_CALCULATOR_COUNTRY: CalculatorCountryCode | null = null;

const RAW_PROFILES = rawProfiles.profiles as TaxProfile[];

export const TAX_PROFILES: TaxProfile[] = [...RAW_PROFILES].sort((a, b) =>
  a.countryName.localeCompare(b.countryName)
);

export const TAX_PROFILES_BY_CODE: Record<CalculatorCountryCode, TaxProfile> = TAX_PROFILES.reduce(
  (acc, profile) => {
    acc[profile.code] = profile;
    return acc;
  },
  {} as Record<CalculatorCountryCode, TaxProfile>
);

export const INDICATIVE_NGN_RATES: Record<string, number> = rawProfiles.indicativeNgnRates;

export function mapCountryToProfileCode(code?: CountryCode | string | null): CalculatorCountryCode | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  if (upper === 'CA' || upper === 'CANADA') return 'CA';
  if (upper === 'CN' || upper === 'CHINA') return 'CN';
  if (upper === 'GH' || upper === 'GHANA') return 'GH';
  if (upper === 'NG' || upper === 'NIGERIA') return 'NG';
  if (upper === 'GB' || upper === 'UK' || upper === 'UNITED KINGDOM') return 'UK';
  if (upper === 'US' || upper === 'USA' || upper === 'UNITED STATES') return 'US';
  return null;
}

export function resolveJurisdictionFromQuery(search?: string): CalculatorCountryCode | null {
  const query = typeof search === 'string'
    ? search
    : typeof window !== 'undefined'
      ? window.location.search
      : '';
  const params = new URLSearchParams(query);
  const raw = params.get('country');
  if (!raw) return DEFAULT_CALCULATOR_COUNTRY;
  return mapCountryToProfileCode(raw);
}

export function getDefaultAdjustments(grossIncome: number): CalculatorAdjustments {
  return {
    ngPensionEnabled: true,
    ngPensionAmount: Math.round(grossIncome * 0.08),
    ngNhfEnabled: false,
    ngNhfAmount: Math.round(grossIncome * 0.025),
    ngNhisAmount: 0,
    ngAnnualRent: 0,
    ngCitEnabled: false,
    ngCitTurnover: 65000000,
    ngCitFixedAssets: 80000000,
    usFilingStatus: 'single',
    usStateRatePct: 0,
    caProvinceCode: 'ON',
    cnSocialInsurance: 48000,
    cnSpecialDeductions: 24000,
    ukRegion: 'ruk',
    ukIncludeNi: true,
    ukPensionAmount: 0,
  };
}

export function convertAmountToNgn(amount: number, currency: CurrencyCode): number {
  const rate = INDICATIVE_NGN_RATES[currency] ?? 1;
  return amount * rate;
}

export interface ProfileBandResult {
  label: string;
  amountInBand: number;
  rate: number;
  tax: number;
}

export interface StatutoryCalcResult {
  grossIncome: number;
  standardAllowance: number;
  statutoryReliefs: number;
  rentReliefApplied: number;
  taxableIncome: number;
  primaryTax: number;
  secondaryTax: number; // State tax (US), Provincial est. (CA), NI (UK)
  secondaryTaxLabel: string | null;
  totalTax: number;
  netIncome: number;
  effectiveRate: number;
  bandBreakdown: ProfileBandResult[];
  citEligibility?: {
    isSmallCompanyExempt: boolean;
    turnover: number;
    fixedAssets: number;
    estimatedCit: number;
    summary: string;
  };
  notes: string[];
}

function runProgressiveBrackets(taxable: number, brackets: ProfileBracket[]): { total: number; breakdown: ProfileBandResult[] } {
  let total = 0;
  const breakdown: ProfileBandResult[] = [];
  for (const b of brackets) {
    if (taxable <= b.min) break;
    const upper = b.max === null ? taxable : Math.min(taxable, b.max);
    const amountInBand = Math.max(0, upper - b.min);
    const tax = amountInBand * b.rate;
    breakdown.push({ label: b.label, amountInBand, rate: b.rate, tax });
    total += tax;
  }
  return { total, breakdown };
}

function applyRounding(val: number, mode: 'nearest_unit' | 'two_decimals'): number {
  return mode === 'nearest_unit' ? Math.round(val) : Math.round(val * 100) / 100;
}

export function computeStatutoryTax(
  profile: TaxProfile,
  grossIncomeInput: number,
  sheetDeductions: number,
  adj: CalculatorAdjustments
): StatutoryCalcResult {
  const grossIncome = Math.max(0, Number(grossIncomeInput) || 0);
  const extraSheetDeductions = Math.max(0, Number(sheetDeductions) || 0);

  if (profile.code === 'NG') {
    const pension = adj.ngPensionEnabled ? Math.max(0, adj.ngPensionAmount) : 0;
    const nhf = adj.ngNhfEnabled ? Math.max(0, adj.ngNhfAmount) : 0;
    const nhis = Math.max(0, adj.ngNhisAmount);
    const rentRate = profile.rentReliefRate ?? 0.2;
    const rentCap = profile.rentReliefCap ?? 500000;
    const rentReliefApplied = Math.min(Math.max(0, adj.ngAnnualRent) * rentRate, rentCap);
    const statutoryReliefs = pension + nhf + nhis + rentReliefApplied;
    const taxableIncome = Math.max(0, grossIncome - statutoryReliefs);

    const { total: primaryTaxRaw, breakdown } = runProgressiveBrackets(taxableIncome, profile.brackets);
    const primaryTax = applyRounding(primaryTaxRaw, profile.roundingMode);
    const netIncome = applyRounding(grossIncome - statutoryReliefs - primaryTax, profile.roundingMode);
    const effectiveRate = grossIncome > 0 ? (primaryTax / grossIncome) * 100 : 0;

    let citEligibility: StatutoryCalcResult['citEligibility'];
    if (adj.ngCitEnabled && profile.citCheck) {
      const turnover = Math.max(0, adj.ngCitTurnover);
      const fixedAssets = Math.max(0, adj.ngCitFixedAssets);
      const isSmall =
        turnover <= profile.citCheck.turnoverThreshold &&
        fixedAssets <= profile.citCheck.fixedAssetThreshold;
      const estimatedCit = isSmall ? 0 : Math.round(Math.max(0, turnover * 0.25) * profile.citCheck.standardRate);
      citEligibility = {
        isSmallCompanyExempt: isSmall,
        turnover,
        fixedAssets,
        estimatedCit,
        summary: isSmall
          ? 'Eligible for 0% Small-Company CIT exemption (turnover ≤ ₦100M & fixed assets ≤ ₦250M).'
          : 'Exceeds Small-Company threshold; standard CIT assessment applies (verify profit basis with NRS).',
      };
    }

    return {
      grossIncome,
      standardAllowance: profile.zeroRateThreshold ?? 800000,
      statutoryReliefs,
      rentReliefApplied,
      taxableIncome,
      primaryTax,
      secondaryTax: 0,
      secondaryTaxLabel: null,
      totalTax: primaryTax,
      netIncome,
      effectiveRate,
      bandBreakdown: breakdown,
      citEligibility,
      notes: [
        'First ₦800,000 of chargeable income is taxed at 0% under the Nigeria Tax Act 2025 (effective Jan 1, 2026).',
        `Rent relief is capped at 20% of annual rent paid up to ₦${rentCap.toLocaleString('en-US')}.`,
      ],
    };
  }

  if (profile.code === 'GH') {
    const ssnitDefault = Math.round(grossIncome * (profile.pensionDefaultRate ?? 0.055) * 100) / 100;
    const statutoryReliefs = extraSheetDeductions > 0 ? extraSheetDeductions : ssnitDefault;
    const taxableIncome = Math.max(0, grossIncome - statutoryReliefs);
    const { total: primaryTaxRaw, breakdown } = runProgressiveBrackets(taxableIncome, profile.brackets);
    const primaryTax = applyRounding(primaryTaxRaw, profile.roundingMode);
    const netIncome = applyRounding(grossIncome - statutoryReliefs - primaryTax, profile.roundingMode);
    const effectiveRate = grossIncome > 0 ? (primaryTax / grossIncome) * 100 : 0;

    return {
      grossIncome,
      standardAllowance: profile.zeroRateThreshold ?? 5880,
      statutoryReliefs,
      rentReliefApplied: 0,
      taxableIncome,
      primaryTax,
      secondaryTax: 0,
      secondaryTaxLabel: null,
      totalTax: primaryTax,
      netIncome,
      effectiveRate,
      bandBreakdown: breakdown,
      notes: [
        'First ₵5,880 of annual chargeable income is taxed at 0% under the GRA PAYE schedule.',
        extraSheetDeductions > 0
          ? 'Using your entered deductions/SSNIT reliefs from the sheet.'
          : 'Default 5.5% SSNIT Tier 1 employee contribution applied; override via deduction cells anytime.',
      ],
    };
  }

  if (profile.code === 'US') {
    const statusObj =
      profile.filingStatuses?.find((s) => s.id === adj.usFilingStatus) || profile.filingStatuses![0];
    const standardAllowance = statusObj.standardDeduction;
    const statutoryReliefs = extraSheetDeductions;
    const taxableIncome = Math.max(0, grossIncome - standardAllowance - statutoryReliefs);
    const { total: fedRaw, breakdown } = runProgressiveBrackets(taxableIncome, statusObj.brackets);
    const primaryTax = applyRounding(fedRaw, profile.roundingMode);
    const stateRate = Math.max(0, Math.min(20, adj.usStateRatePct)) / 100;
    const secondaryTax = applyRounding(taxableIncome * stateRate, profile.roundingMode);
    const totalTax = applyRounding(primaryTax + secondaryTax, profile.roundingMode);
    const effectiveRate = grossIncome > 0 ? (totalTax / grossIncome) * 100 : 0;

    return {
      grossIncome,
      standardAllowance,
      statutoryReliefs,
      rentReliefApplied: 0,
      taxableIncome,
      primaryTax,
      secondaryTax,
      secondaryTaxLabel: stateRate > 0 ? `Est. State Tax (${adj.usStateRatePct.toFixed(1)}%)` : null,
      totalTax,
      netIncome: applyRounding(grossIncome - totalTax, profile.roundingMode),
      effectiveRate,
      bandBreakdown: breakdown,
      notes: [
        `Filing Status: ${statusObj.label} (Standard Deduction: $${standardAllowance.toLocaleString('en-US')}).`,
        'Optional state tax input uses a flat percentage since state rules vary across all 50 states.',
      ],
    };
  }

  if (profile.code === 'CA') {
    const standardAllowance = profile.basicPersonalAmount ?? 16129;
    const statutoryReliefs = extraSheetDeductions;
    const taxableIncome = Math.max(0, grossIncome - standardAllowance - statutoryReliefs);
    const { total: fedRaw, breakdown } = runProgressiveBrackets(taxableIncome, profile.brackets);
    const primaryTax = applyRounding(fedRaw, profile.roundingMode);
    const prov = profile.provinces?.find((p) => p.code === adj.caProvinceCode) || profile.provinces![0];
    const secondaryTax = applyRounding(taxableIncome * prov.estEffectiveRate, profile.roundingMode);
    const totalTax = applyRounding(primaryTax + secondaryTax, profile.roundingMode);
    const effectiveRate = grossIncome > 0 ? (totalTax / grossIncome) * 100 : 0;

    return {
      grossIncome,
      standardAllowance,
      statutoryReliefs,
      rentReliefApplied: 0,
      taxableIncome,
      primaryTax,
      secondaryTax,
      secondaryTaxLabel: `${prov.name} Est. Provincial (${(prov.estEffectiveRate * 100).toFixed(1)}%)`,
      totalTax,
      netIncome: applyRounding(grossIncome - totalTax, profile.roundingMode),
      effectiveRate,
      bandBreakdown: breakdown,
      notes: [
        `Basic Personal Amount applied: CA$${standardAllowance.toLocaleString('en-US')}.`,
        prov.note,
      ],
    };
  }

  if (profile.code === 'CN') {
    const standardAllowance = profile.standardDeduction ?? 60000;
    const statutoryReliefs = Math.max(0, adj.cnSocialInsurance) + Math.max(0, adj.cnSpecialDeductions);
    const taxableIncome = Math.max(0, grossIncome - standardAllowance - statutoryReliefs);
    const { total: iitRaw, breakdown } = runProgressiveBrackets(taxableIncome, profile.brackets);
    const primaryTax = applyRounding(iitRaw, profile.roundingMode);
    const effectiveRate = grossIncome > 0 ? (primaryTax / grossIncome) * 100 : 0;

    return {
      grossIncome,
      standardAllowance,
      statutoryReliefs,
      rentReliefApplied: 0,
      taxableIncome,
      primaryTax,
      secondaryTax: 0,
      secondaryTaxLabel: null,
      totalTax: primaryTax,
      netIncome: applyRounding(grossIncome - statutoryReliefs - primaryTax, profile.roundingMode),
      effectiveRate,
      bandBreakdown: breakdown,
      notes: [
        'Comprehensive annual standard deduction of ¥60,000 applied before 3%–45% brackets.',
        'Include mandatory Shebao/Gongjijin social insurance and special additional deductions above.',
      ],
    };
  }

  // UK
  const baseAllowance = profile.personalAllowance ?? 12570;
  const taperStart = profile.personalAllowanceTaperStart ?? 100000;
  const netAdjusted = Math.max(0, grossIncome - Math.max(0, adj.ukPensionAmount));
  const allowanceReduction = netAdjusted > taperStart ? Math.min(baseAllowance, (netAdjusted - taperStart) / 2) : 0;
  const standardAllowance = Math.max(0, Math.round(baseAllowance - allowanceReduction));
  const regionObj = profile.regions?.find((r) => r.id === adj.ukRegion) || profile.regions![0];
  const taxableIncome = Math.max(0, netAdjusted - standardAllowance);
  const { total: incomeTaxRaw, breakdown } = runProgressiveBrackets(taxableIncome, regionObj.brackets);
  const primaryTax = applyRounding(incomeTaxRaw, profile.roundingMode);

  let niTax = 0;
  if (adj.ukIncludeNi && profile.nationalInsurance) {
    const { primaryThreshold, upperEarningsLimit, mainRate, upperRate } = profile.nationalInsurance;
    if (grossIncome > primaryThreshold) {
      const mainSlice = Math.min(grossIncome, upperEarningsLimit) - primaryThreshold;
      const upperSlice = Math.max(0, grossIncome - upperEarningsLimit);
      niTax = applyRounding(mainSlice * mainRate + upperSlice * upperRate, profile.roundingMode);
    }
  }

  const totalTax = applyRounding(primaryTax + niTax, profile.roundingMode);
  const effectiveRate = grossIncome > 0 ? (totalTax / grossIncome) * 100 : 0;

  return {
    grossIncome,
    standardAllowance,
    statutoryReliefs: Math.max(0, adj.ukPensionAmount),
    rentReliefApplied: 0,
    taxableIncome,
    primaryTax,
    secondaryTax: niTax,
    secondaryTaxLabel: adj.ukIncludeNi ? 'Est. Class 1 National Insurance' : null,
    totalTax,
    netIncome: applyRounding(grossIncome - Math.max(0, adj.ukPensionAmount) - totalTax, profile.roundingMode),
    effectiveRate,
    bandBreakdown: breakdown,
    notes: [
      `Region: ${regionObj.label}. Personal Allowance: £${standardAllowance.toLocaleString('en-US')}${allowanceReduction > 0 ? ' (tapered above £100k)' : ''}.`,
      adj.ukIncludeNi ? 'Includes illustrative Class 1 employee NI (8% main / 2% upper).' : 'National Insurance toggled off.',
    ],
  };
}
