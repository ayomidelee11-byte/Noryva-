export type CurrencyCode = 'NGN' | 'GHS' | 'GBP' | 'CAD' | 'CNY' | 'USD' | 'EUR' | 'KES' | 'ZAR' | 'AUD';
export type CountryCode = 'NG' | 'GH' | 'US' | 'CA' | 'CN' | 'GB' | 'DE' | 'KE' | 'ZA';
export type UserType = 'individual' | 'freelancer' | 'entrepreneur' | 'msme';
export type FilingStatus = 'single' | 'married_joint' | 'company' | 'sole_proprietor';
export type TransactionStatus = 'verified' | 'needs_review';
export type DeductibilityStatus = 'unreviewed' | 'deductible' | 'non_deductible';
export type PlanCadence = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  countryCode: CountryCode | '';
  defaultCurrency: CurrencyCode | '';
  userType: UserType;
  filingStatus: FilingStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreditWallet {
  userId: string;
  balance: number;
  initialAllocation: number;
  totalSpent: number;
  updatedAt: string;
}

export interface CreditLedgerEntry {
  id: string;
  userId: string;
  delta: number;
  reason: string;
  feature: 'trial_grant' | 'ai_assistant' | 'tax_estimate' | 'export_pdf' | 'export_png' | 'admin_adjustment';
  balanceAfter: number;
  createdAt: string;
}

export interface SubscriptionRecord {
  userId: string;
  planCadence: PlanCadence;
  status: 'active' | 'cancelled' | 'expired';
  amount: number;
  currency: CurrencyCode;
  startedAt: string;
  renewalDate: string;
  updatedAt: string;
}

export interface IncomeTransaction {
  id: string;
  userId: string;
  amount: number;
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  source: string;
  category: string;
  paymentMethod: string;
  status: TransactionStatus;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseTransaction {
  id: string;
  userId: string;
  amount: number;
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  vendor: string;
  category: string;
  paymentMethod: string;
  deductibility: DeductibilityStatus;
  status: TransactionStatus;
  receiptNote?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TaxAssessment {
  id: string;
  userId: string;
  countryCode: CountryCode;
  taxYear: number;
  ruleVersion: string;
  filingStatus: FilingStatus;
  currency: CurrencyCode;
  declaredIncome: number;
  eligibleAdjustments: number;
  taxableBasis: number;
  estimatedTax: number;
  effectiveRate: number;
  completeness: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CalendarItem {
  id: string;
  userId: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  countryCode: CountryCode | '';
  category: string;
  completed: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AiConversationMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  recordsUsedCount?: number;
  ruleVersion?: string;
  creditCharged?: number;
  createdAt: string;
}

export interface ExportEvent {
  id: string;
  userId: string;
  format: 'CSV' | 'PDF' | 'PNG';
  scope: string;
  recordCount: number;
  createdAt: string;
}

export interface TaxRuleMetadata {
  id: string;
  countryCode: string;
  countryName: string;
  taxYear: number;
  ruleVersion: string;
  effectiveDate: string;
  currency: string;
  status: 'active' | 'draft' | 'archived';
  updatedAt: string;
}

export const FIELD_LIMITS = {
  displayName: 120,
  source: 140,
  vendor: 140,
  category: 64,
  paymentMethod: 64,
  notes: 500,
  receiptNote: 200,
  calendarTitle: 160,
  calendarNotes: 300,
  aiMessage: 1200,
} as const;

export const INCOME_CATEGORIES = [
  'Consulting & Advisory',
  'Software & Digital',
  'Retainer Contract',
  'Product Sales',
  'Design & Creative',
  'Salary / Stipend',
  'Dividends & Interest',
  'Other Income',
] as const;

export const EXPENSE_CATEGORIES = [
  'Software & Cloud',
  'Office & Workspace',
  'Equipment & Hardware',
  'Travel & Transit',
  'Marketing & Media',
  'Professional Fees',
  'Contractors',
  'Banking & FX Fees',
  'Meals & Hosting',
  'Training & Books',
] as const;

export const PAYMENT_METHODS = [
  'Bank Transfer',
  'Corporate Card',
  'Wire / SWIFT',
  'Debit Card',
  'Direct Deposit',
  'Mobile Money',
  'Cash',
] as const;

export const PLAN_PRICING: Record<
  PlanCadence,
  { label: string; priceUsd: number; periodLabel: string; savingsTag: string | null; description: string; days: number }
> = {
  weekly: {
    label: 'Weekly',
    priceUsd: 9,
    periodLabel: 'per week',
    savingsTag: null,
    description: 'For a quick tax check or a filing deadline.',
    days: 7,
  },
  monthly: {
    label: 'Monthly',
    priceUsd: 24,
    periodLabel: 'per month',
    savingsTag: null,
    description: 'Stay on top of your money, month after month.',
    days: 30,
  },
  quarterly: {
    label: 'Quarterly',
    priceUsd: 59,
    periodLabel: 'per quarter',
    savingsTag: 'Save 18%',
    description: "Plan ahead and see your tax position before it's due.",
    days: 90,
  },
  yearly: {
    label: 'Yearly',
    priceUsd: 199,
    periodLabel: 'per year',
    savingsTag: 'Save 31%',
    description: 'The complete Noryva experience for the whole year.',
    days: 365,
  },
};

export const DEFAULT_NGN_PLAN_PRICING: Record<PlanCadence, number> = {
  weekly: 12500,
  monthly: 33300,
  quarterly: 82000,
  yearly: 276700,
};

export const TRIAL_TOTAL_POINTS = 60;
export const TRIAL_COST_PER_TRY = 20;
export const TRIAL_TOTAL_TRIES = 3;

export function getTrialTriesLeft(balance: number): number {
  if (!Number.isFinite(balance) || balance <= 0) return 0;
  return Math.max(0, Math.min(TRIAL_TOTAL_TRIES, Math.floor(balance / TRIAL_COST_PER_TRY)));
}

export const CREDIT_COSTS = {
  ai_assistant: 0,
  tax_estimate: 20,
  export_pdf: 0,
  export_png: 0,
} as const;
