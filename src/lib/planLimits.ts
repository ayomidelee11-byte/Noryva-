import type { PlanCadence } from '@/src/types';

export type PlanTier = 'trial' | PlanCadence;

export type FeatureKey =
  | 'calculator_ng'
  | 'tracking'
  | 'basic_graphs'
  | 'export_pdf'
  | 'spreadsheet'
  | 'export_csv'
  | 'advanced_graphs'
  | 'quarterly_report'
  | 'export_png'
  | 'country_gh'
  | 'country_global'
  | 'annual_report'
  | 'priority_support'
  | 'ai_assistant';

export interface PlanEntitlement {
  tier: PlanTier;
  label: string;
  aiLimit: number;
  aiPeriodLabel: string;
  spreadsheet: boolean;
  advancedGraphs: boolean;
  quarterlyReport: boolean;
  annualReport: boolean;
  prioritySupport: boolean;
  exportPdf: boolean;
  exportCsv: boolean;
  exportPng: boolean;
  allowedCountries: string[];
}

export const ALL_LIVE_COUNTRIES = ['NG', 'GH', 'US', 'GB', 'CA', 'CN', 'DE', 'KE', 'ZA'];

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlement> = {
  trial: {
    tier: 'trial',
    label: 'Free Trial',
    aiLimit: 30,
    aiPeriodLabel: '60 trial points',
    spreadsheet: false,
    advancedGraphs: false,
    quarterlyReport: false,
    annualReport: false,
    prioritySupport: false,
    exportPdf: true,
    exportCsv: false,
    exportPng: false,
    allowedCountries: ['NG'],
  },
  weekly: {
    tier: 'weekly',
    label: 'Weekly',
    aiLimit: 20,
    aiPeriodLabel: 'per week',
    spreadsheet: false,
    advancedGraphs: false,
    quarterlyReport: false,
    annualReport: false,
    prioritySupport: false,
    exportPdf: true,
    exportCsv: false,
    exportPng: false,
    allowedCountries: ['NG'],
  },
  monthly: {
    tier: 'monthly',
    label: 'Monthly',
    aiLimit: 150,
    aiPeriodLabel: 'per month',
    spreadsheet: true,
    advancedGraphs: false,
    quarterlyReport: false,
    annualReport: false,
    prioritySupport: false,
    exportPdf: true,
    exportCsv: true,
    exportPng: false,
    allowedCountries: ['NG'],
  },
  quarterly: {
    tier: 'quarterly',
    label: 'Quarterly',
    aiLimit: 600,
    aiPeriodLabel: 'per quarter',
    spreadsheet: true,
    advancedGraphs: true,
    quarterlyReport: true,
    annualReport: false,
    prioritySupport: false,
    exportPdf: true,
    exportCsv: true,
    exportPng: true,
    allowedCountries: ['NG', 'GH'],
  },
  yearly: {
    tier: 'yearly',
    label: 'Yearly',
    aiLimit: 3000,
    aiPeriodLabel: 'per year',
    spreadsheet: true,
    advancedGraphs: true,
    quarterlyReport: true,
    annualReport: true,
    prioritySupport: true,
    exportPdf: true,
    exportCsv: true,
    exportPng: true,
    allowedCountries: ALL_LIVE_COUNTRIES,
  },
};

export const PLAN_ORDER: PlanCadence[] = ['weekly', 'monthly', 'quarterly', 'yearly'];

export interface PlanChecklistItem {
  text: string;
  comingSoon?: boolean;
  note?: string;
}

export const PLAN_CARD_META: Record<
  PlanCadence,
  {
    badge?: string;
    ctaLabel: string;
    features: PlanChecklistItem[];
  }
> = {
  weekly: {
    ctaLabel: 'Choose Weekly',
    features: [
      { text: 'Tax calculator (Nigeria)' },
      { text: 'Income and expense tracking' },
      { text: 'Basic activity graphs' },
      { text: '20 AI assistant questions per week' },
      { text: 'PDF export' },
    ],
  },
  monthly: {
    ctaLabel: 'Choose Monthly',
    features: [
      { text: 'Everything in Weekly' },
      { text: 'Spreadsheet workspace' },
      { text: 'CSV export' },
      { text: '150 AI questions per month' },
    ],
  },
  quarterly: {
    ctaLabel: 'Choose Quarterly',
    features: [
      { text: 'Everything in Monthly' },
      { text: 'Advanced graphs and trend analysis' },
      { text: 'Quarterly tax summary report' },
      { text: 'PNG export' },
      { text: 'Tax calculations for Nigeria and Ghana' },
      { text: '600 AI questions per quarter' },
    ],
  },
  yearly: {
    badge: 'Best value',
    ctaLabel: 'Choose Yearly',
    features: [
      { text: 'Everything in Quarterly' },
      { text: 'All countries (Nigeria, USA, UK, Canada, Ghana and more)' },
      { text: 'Annual tax report' },
      { text: '3,000 AI questions per year' },
      { text: 'Priority support' },
    ],
  },
};

export interface ComparisonRow {
  feature: string;
  comingSoon?: boolean;
  weekly: string | boolean;
  monthly: string | boolean;
  quarterly: string | boolean;
  yearly: string | boolean;
}

export const COMPARISON_ROWS: ComparisonRow[] = [
  { feature: 'Tax calculator (Nigeria)', weekly: true, monthly: true, quarterly: true, yearly: true },
  { feature: 'Income and expense tracking', weekly: true, monthly: true, quarterly: true, yearly: true },
  { feature: 'Basic activity graphs', weekly: true, monthly: true, quarterly: true, yearly: true },
  { feature: 'PDF export', weekly: true, monthly: true, quarterly: true, yearly: true },
  { feature: 'AI assistant questions', weekly: '20 per week', monthly: '150 per month', quarterly: '600 per quarter', yearly: '3,000 per year' },
  { feature: 'Spreadsheet workspace', weekly: false, monthly: true, quarterly: true, yearly: true },
  { feature: 'CSV export', weekly: false, monthly: true, quarterly: true, yearly: true },
  { feature: 'Advanced graphs and trend analysis', weekly: false, monthly: false, quarterly: true, yearly: true },
  { feature: 'PNG export', weekly: false, monthly: false, quarterly: true, yearly: true },
  { feature: 'Quarterly tax summary report', weekly: false, monthly: false, quarterly: true, yearly: true },
  { feature: 'Ghana tax calculator', weekly: false, monthly: false, quarterly: true, yearly: true },
  { feature: 'All countries (USA, UK, Canada, China, Germany, Kenya, South Africa)', weekly: false, monthly: false, quarterly: false, yearly: true },
  { feature: 'Annual tax report', weekly: false, monthly: false, quarterly: false, yearly: true },
  { feature: 'Priority support', weekly: false, monthly: false, quarterly: false, yearly: true },
];

export const FEATURE_LABELS: Record<string, { label: string; requiredPlan: PlanCadence }> = {
  spreadsheet: { label: 'Spreadsheet workspace', requiredPlan: 'monthly' },
  export_csv: { label: 'CSV export', requiredPlan: 'monthly' },
  advanced_graphs: { label: 'Advanced graphs and trend analysis', requiredPlan: 'quarterly' },
  quarterly_report: { label: 'Quarterly tax summary report', requiredPlan: 'quarterly' },
  export_png: { label: 'PNG export', requiredPlan: 'quarterly' },
  country_gh: { label: 'Ghana tax calculator', requiredPlan: 'quarterly' },
  country_global: { label: 'Global multi-country tax calculations', requiredPlan: 'yearly' },
  annual_report: { label: 'Annual tax report', requiredPlan: 'yearly' },
  priority_support: { label: 'Priority support', requiredPlan: 'yearly' },
  ai_assistant: { label: 'AI assistant questions', requiredPlan: 'monthly' },
};

export function isSubscriptionActive(
  sub: { status?: string; renewalDate?: string | null } | null | undefined
): boolean {
  if (!sub || sub.status !== 'active') return false;
  if (!sub.renewalDate) return false;
  const expiryMs = Date.parse(sub.renewalDate);
  return Number.isFinite(expiryMs) && expiryMs > Date.now();
}

export function isSubscriptionExpired(
  sub: { status?: string; renewalDate?: string | null } | null | undefined
): boolean {
  if (!sub) return false;
  if (sub.status === 'expired') return true;
  if (sub.status === 'active' && sub.renewalDate) {
    const expiryMs = Date.parse(sub.renewalDate);
    return Number.isFinite(expiryMs) && expiryMs <= Date.now();
  }
  return false;
}

