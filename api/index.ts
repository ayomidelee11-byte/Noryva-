import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface TaxRuleRecord {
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

interface AuditUserRecord {
  userId: string;
  email: string;
  displayName: string;
  countryCode: string;
  defaultCurrency: string;
  planStatus: 'trial' | 'active';
  planCadence: 'weekly' | 'monthly' | 'quarterly' | 'yearly' | null;
  creditsRemaining: number;
  pointsConsumed: number;
  pendingCreditGrant: number;
  lastActiveAt: string;
}

interface AuditLogEntry {
  id: string;
  type: 'ai_query' | 'export' | 'credit_grant' | 'subscription' | 'rule_update' | 'feedback';
  userId: string;
  detail: string;
  meta: string;
  createdAt: string;
}

type FeedbackType = 'Suggestion' | 'Problem' | 'Praise';
type FeedbackStatus = 'open' | 'resolved';

interface FeedbackRecord {
  id: string;
  userId: string | null;
  type: FeedbackType;
  rating: number;
  message: string;
  email: string | null;
  status: FeedbackStatus;
  source: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    // Derive a stable signing key from ADMIN_PASSCODE so admin tokens stay valid
    // across Vercel serverless cold starts even when SESSION_SECRET is unset.
    return crypto.createHmac('sha256', 'noryva-admin-session-v1').update(envPasscode).digest('hex');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function normalizeSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

let cachedSupabaseAdmin: SupabaseClient | null | undefined;
function getSupabaseAdmin(): SupabaseClient | null {
  if (cachedSupabaseAdmin !== undefined) return cachedSupabaseAdmin;
  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const url = normalizeSupabaseUrl(rawUrl);
  if (!url || !serviceKey) {
    cachedSupabaseAdmin = null;
    return null;
  }
  cachedSupabaseAdmin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedSupabaseAdmin;
}

function getGenAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Dedicated v1beta audio client for Gemini 3.8 TTS (SDK 3.0+ defaults to v1).
const audioAi = process.env.GEMINI_API_KEY?.trim()
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const DEMO_VOICEOVER_SCRIPTS: Record<string, string> = {
  overview:
    'Welcome to Noryva. From your command center, you can track revenue, operating expenses, and net cash flow in one clean view. Choose your home country and currency during setup, with instant switching to dollars, euros, pounds, naira, and more.',
  tax:
    'Next, open the Tax Analysis grid. Select your country and tax year first to load only that jurisdiction’s local rules, allowances, and progressive bands—across Canada, China, Ghana, Nigeria, the United Kingdom, and the United States.',
  exports:
    'When your numbers are ready, export them in the format your accountant or client prefers. Download Excel workbooks, CSV ledgers, clean PDF summaries, or shareable PNG snapshots—each tagged with your jurisdiction, currency, tax year, and estimate notice.',
  subscription:
    'Every new account begins with three free tries—sixty points total, twenty points per completed tax calculation. Whenever you are ready for ongoing access, open your balance badge to choose Weekly, Monthly, Quarterly, or Yearly billing—saving up to thirty-one percent on annual plans.',
  assistant:
    'Finally, tap the floating assistant icon from anywhere in Noryva. Ask plain-language questions about your cash flow, deductions, or tax estimate. Every response stays strictly grounded in your workspace records and active rule version—never inventing tax rates.',
  recap:
    'You are all set to take control of your finances with Noryva. Start your three free tries today, and replay this walkthrough anytime using the video icon in your navigation bar.',
};

const demoVoiceoverCache = new Map<string, Buffer>();

// In-memory store (used directly in single-instance preview and as fallback when SUPABASE_SERVICE_ROLE_KEY is unset)
let claimedAdminHash: { salt: string; hash: string } | null = null;

const taxRules: TaxRuleRecord[] = [
  {
    id: 'ng-2026',
    countryCode: 'NG',
    countryName: 'Nigeria',
    taxYear: 2026,
    ruleVersion: 'NG-NTA2025-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'NGN',
    status: 'active',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'gh-2026',
    countryCode: 'GH',
    countryName: 'Ghana',
    taxYear: 2026,
    ruleVersion: 'GH-GRA-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'GHS',
    status: 'active',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'us-2026',
    countryCode: 'US',
    countryName: 'United States',
    taxYear: 2026,
    ruleVersion: 'US-FED-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'USD',
    status: 'active',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'ca-2026',
    countryCode: 'CA',
    countryName: 'Canada',
    taxYear: 2026,
    ruleVersion: 'CA-FEDPROV-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'CAD',
    status: 'active',
    updatedAt: '2026-01-12T12:00:00.000Z',
  },
  {
    id: 'cn-2026',
    countryCode: 'CN',
    countryName: 'China',
    taxYear: 2026,
    ruleVersion: 'CN-IIT-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'CNY',
    status: 'active',
    updatedAt: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 'gb-2026',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    taxYear: 2026,
    ruleVersion: 'UK-HMRC-2026.1',
    effectiveDate: '2026-04-06',
    currency: 'GBP',
    status: 'active',
    updatedAt: '2026-04-06T08:00:00.000Z',
  },
  {
    id: 'de-2026',
    countryCode: 'DE',
    countryName: 'Germany',
    taxYear: 2026,
    ruleVersion: 'DE-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'EUR',
    status: 'active',
    updatedAt: '2026-01-15T11:15:00.000Z',
  },
  {
    id: 'ke-2026',
    countryCode: 'KE',
    countryName: 'Kenya',
    taxYear: 2026,
    ruleVersion: 'KE-2026.1',
    effectiveDate: '2026-01-01',
    currency: 'KES',
    status: 'active',
    updatedAt: '2026-01-08T14:20:00.000Z',
  },
  {
    id: 'za-2026',
    countryCode: 'ZA',
    countryName: 'South Africa',
    taxYear: 2026,
    ruleVersion: 'ZA-2026.1',
    effectiveDate: '2026-03-01',
    currency: 'ZAR',
    status: 'active',
    updatedAt: '2026-03-01T07:45:00.000Z',
  },
];

const directoryUsers = new Map<string, AuditUserRecord>();
const auditLogs: AuditLogEntry[] = [];
const feedbackStore: FeedbackRecord[] = [];
const feedbackRateLimits = new Map<string, { count: number; resetAt: number }>();
const exportCounts = { CSV: 0, PDF: 0, PNG: 0 };
let totalAiQueries = 0;

// Server-side plan entitlements (kept in sync with src/lib/planLimits.ts; zero relative imports for Vercel bundling)
type ServerPlanTier = 'trial' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
type PaidPlanCadence = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

interface ServerPlanEntitlement {
  tier: ServerPlanTier;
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

const SERVER_ALL_LIVE_COUNTRIES = ['CA', 'CN', 'DE', 'GB', 'GH', 'KE', 'NG', 'US', 'ZA'];

const SERVER_PLAN_ENTITLEMENTS: Record<ServerPlanTier, ServerPlanEntitlement> = {
  trial: {
    tier: 'trial',
    label: 'Free Trial',
    aiLimit: 30,
    aiPeriodLabel: '3 free tries',
    spreadsheet: false,
    advancedGraphs: false,
    quarterlyReport: false,
    annualReport: false,
    prioritySupport: false,
    exportPdf: true,
    exportCsv: false,
    exportPng: false,
    allowedCountries: SERVER_ALL_LIVE_COUNTRIES,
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
    allowedCountries: SERVER_ALL_LIVE_COUNTRIES,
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
    allowedCountries: SERVER_ALL_LIVE_COUNTRIES,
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
    allowedCountries: SERVER_ALL_LIVE_COUNTRIES,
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
    allowedCountries: SERVER_ALL_LIVE_COUNTRIES,
  },
};

interface SupportTicketRecord {
  id: string;
  userId: string;
  email: string;
  subject: string;
  category: 'Tax Calculation' | 'Reports & Exports' | 'Billing & Plan' | 'Account & Security' | 'General';
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  slaLabel: string;
  createdAt: string;
}

const supportTickets: SupportTicketRecord[] = [];

const VALID_PAID_PLANS = new Set<PaidPlanCadence>(['weekly', 'monthly', 'quarterly', 'yearly']);
const aiUsageCounters = new Map<string, number>();

const SERVER_TRIAL_TOTAL_POINTS = 60;
const SERVER_TRIAL_COST_PER_TRY = 20;
const SERVER_TRIAL_TOTAL_TRIES = 3;
const TRIAL_EXHAUSTED_MESSAGE = "You've used your 3 free tries. Choose a plan to continue.";

interface ServerTrialWallet {
  balance: number;
  initialAllocation: number;
  totalSpent: number;
  updatedAt: string;
}

const serverTrialWallets = new Map<string, ServerTrialWallet>();

function computeTriesLeft(balance: number): number {
  if (!Number.isFinite(balance) || balance <= 0) return 0;
  return Math.max(0, Math.min(SERVER_TRIAL_TOTAL_TRIES, Math.floor(balance / SERVER_TRIAL_COST_PER_TRY)));
}

async function getServerTrialWallet(userId: string): Promise<ServerTrialWallet> {
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      const { data: row, error } = await sb
        .from('credit_wallets')
        .select('balance,initial_allocation,total_spent,updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (!error && row) {
        return {
          balance: Math.max(0, Number(row.balance) || 0),
          initialAllocation: Number(row.initial_allocation) || SERVER_TRIAL_TOTAL_POINTS,
          totalSpent: Math.max(0, Number(row.total_spent) || 0),
          updatedAt: String(row.updated_at || new Date().toISOString()),
        };
      }
      if (!error && !row) {
        const nowIso = new Date().toISOString();
        const { data: created } = await sb
          .from('credit_wallets')
          .upsert(
            {
              user_id: userId,
              balance: SERVER_TRIAL_TOTAL_POINTS,
              initial_allocation: SERVER_TRIAL_TOTAL_POINTS,
              total_spent: 0,
            },
            { onConflict: 'user_id' }
          )
          .select('balance,initial_allocation,total_spent,updated_at')
          .single();
        if (created) {
          try {
            await sb.from('credit_ledger').insert({
              user_id: userId,
              delta: SERVER_TRIAL_TOTAL_POINTS,
              reason: 'Welcome 3 free tries (60 points)',
              feature: 'trial_grant',
              balance_after: SERVER_TRIAL_TOTAL_POINTS,
            });
          } catch {
            // Ignore duplicate ledger insert
          }
          return {
            balance: Number(created.balance),
            initialAllocation: Number(created.initial_allocation) || SERVER_TRIAL_TOTAL_POINTS,
            totalSpent: Number(created.total_spent) || 0,
            updatedAt: String(created.updated_at || nowIso),
          };
        }
      }
    } catch {
      // Fallback to in-memory per-account store
    }
  }
  const existing = serverTrialWallets.get(userId);
  if (existing) return existing;
  const fresh: ServerTrialWallet = {
    balance: SERVER_TRIAL_TOTAL_POINTS,
    initialAllocation: SERVER_TRIAL_TOTAL_POINTS,
    totalSpent: 0,
    updatedAt: new Date().toISOString(),
  };
  serverTrialWallets.set(userId, fresh);
  return fresh;
}

async function consumeOneServerTrialTry(
  userId: string,
  reason: string
): Promise<
  | {
      ok: true;
      wallet: ServerTrialWallet;
      entry: {
        id: string;
        userId: string;
        delta: number;
        reason: string;
        feature: 'tax_estimate';
        balanceAfter: number;
        createdAt: string;
      };
    }
  | { ok: false; code: 'TRIAL_EXHAUSTED' | 'CONFLICT'; wallet: ServerTrialWallet }
> {
  const nowIso = new Date().toISOString();
  const sb = getSupabaseAdmin();

  if (sb) {
    try {
      const current = await getServerTrialWallet(userId);
      if (current.balance < SERVER_TRIAL_COST_PER_TRY) {
        return { ok: false, code: 'TRIAL_EXHAUSTED', wallet: current };
      }
      const nextBalance = current.balance - SERVER_TRIAL_COST_PER_TRY;
      const nextSpent = current.totalSpent + SERVER_TRIAL_COST_PER_TRY;

      // Conditional optimistic update prevents double-deduction under concurrent requests
      const { data: updated, error: upErr } = await sb
        .from('credit_wallets')
        .update({
          balance: nextBalance,
          total_spent: nextSpent,
          updated_at: nowIso,
        })
        .eq('user_id', userId)
        .eq('balance', current.balance)
        .gte('balance', SERVER_TRIAL_COST_PER_TRY)
        .select('balance,initial_allocation,total_spent,updated_at')
        .maybeSingle();

      if (upErr) {
        throw upErr;
      }
      if (!updated) {
        const latest = await getServerTrialWallet(userId);
        return {
          ok: false,
          code: latest.balance < SERVER_TRIAL_COST_PER_TRY ? 'TRIAL_EXHAUSTED' : 'CONFLICT',
          wallet: latest,
        };
      }

      const nextWallet: ServerTrialWallet = {
        balance: Number(updated.balance),
        initialAllocation: Number(updated.initial_allocation) || SERVER_TRIAL_TOTAL_POINTS,
        totalSpent: Number(updated.total_spent),
        updatedAt: String(updated.updated_at || nowIso),
      };

      const { data: ledgerRow } = await sb
        .from('credit_ledger')
        .insert({
          user_id: userId,
          delta: -SERVER_TRIAL_COST_PER_TRY,
          reason,
          feature: 'tax_estimate',
          balance_after: nextWallet.balance,
        })
        .select('id,created_at')
        .maybeSingle();

      return {
        ok: true,
        wallet: nextWallet,
        entry: {
          id: ledgerRow?.id ? String(ledgerRow.id) : `led_${crypto.randomBytes(6).toString('hex')}`,
          userId,
          delta: -SERVER_TRIAL_COST_PER_TRY,
          reason,
          feature: 'tax_estimate',
          balanceAfter: nextWallet.balance,
          createdAt: ledgerRow?.created_at ? String(ledgerRow.created_at) : nowIso,
        },
      };
    } catch {
      // Fall through to in-memory per-account store if Supabase admin update fails
    }
  }

  const current = await getServerTrialWallet(userId);
  if (current.balance < SERVER_TRIAL_COST_PER_TRY) {
    return { ok: false, code: 'TRIAL_EXHAUSTED', wallet: current };
  }
  const nextWallet: ServerTrialWallet = {
    balance: current.balance - SERVER_TRIAL_COST_PER_TRY,
    initialAllocation: current.initialAllocation,
    totalSpent: current.totalSpent + SERVER_TRIAL_COST_PER_TRY,
    updatedAt: nowIso,
  };
  serverTrialWallets.set(userId, nextWallet);
  return {
    ok: true,
    wallet: nextWallet,
    entry: {
      id: `led_${crypto.randomBytes(6).toString('hex')}`,
      userId,
      delta: -SERVER_TRIAL_COST_PER_TRY,
      reason,
      feature: 'tax_estimate',
      balanceAfter: nextWallet.balance,
      createdAt: nowIso,
    },
  };
}

// Canonical server-side pricing for Paystack checkout (never trusts client values)
const SERVER_PLAN_PRICING: Record<
  PaidPlanCadence,
  { label: string; priceUsd: number; amountSubunit: number; currency: 'USD'; days: number }
> = {
  weekly: { label: 'Weekly', priceUsd: 9, amountSubunit: 900, currency: 'USD', days: 7 },
  monthly: { label: 'Monthly', priceUsd: 24, amountSubunit: 2400, currency: 'USD', days: 30 },
  quarterly: { label: 'Quarterly', priceUsd: 59, amountSubunit: 5900, currency: 'USD', days: 90 },
  yearly: { label: 'Yearly', priceUsd: 199, amountSubunit: 19900, currency: 'USD', days: 365 },
};

const DEFAULT_NGN_PRICES: Record<PaidPlanCadence, number> = {
  weekly: 12500,
  monthly: 33300,
  quarterly: 82000,
  yearly: 276700,
};

const NGN_SETTINGS_KEY = 'paystack_ngn_prices';
let cachedNgnPrices: Record<PaidPlanCadence, number> = { ...DEFAULT_NGN_PRICES };

function isValidNgnPrice(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 100 &&
    value <= 100_000_000
  );
}

function normalizeNgnPrices(input: unknown): Record<PaidPlanCadence, number> {
  const rec = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    weekly: isValidNgnPrice(Number(rec.weekly)) ? Number(rec.weekly) : DEFAULT_NGN_PRICES.weekly,
    monthly: isValidNgnPrice(Number(rec.monthly)) ? Number(rec.monthly) : DEFAULT_NGN_PRICES.monthly,
    quarterly: isValidNgnPrice(Number(rec.quarterly)) ? Number(rec.quarterly) : DEFAULT_NGN_PRICES.quarterly,
    yearly: isValidNgnPrice(Number(rec.yearly)) ? Number(rec.yearly) : DEFAULT_NGN_PRICES.yearly,
  };
}

async function loadServerNgnPrices(): Promise<{ prices: Record<PaidPlanCadence, number>; persistedToDb: boolean }> {
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      const { data, error } = await sb
        .from('app_settings')
        .select('value')
        .eq('key', NGN_SETTINGS_KEY)
        .maybeSingle();
      if (!error && data && data.value) {
        const normalized = normalizeNgnPrices(data.value);
        cachedNgnPrices = normalized;
        return { prices: { ...normalized }, persistedToDb: true };
      }
      if (!error) {
        return { prices: { ...cachedNgnPrices }, persistedToDb: true };
      }
    } catch {
      // app_settings table may not be created yet; fall back to in-memory/default prices
    }
  }
  return { prices: { ...cachedNgnPrices }, persistedToDb: false };
}

async function saveServerNgnPrices(
  prices: Record<PaidPlanCadence, number>
): Promise<{ ok: boolean; persistedToDb: boolean; error?: string }> {
  cachedNgnPrices = { ...prices };
  const sb = getSupabaseAdmin();
  if (!sb) {
    return { ok: true, persistedToDb: false };
  }
  try {
    const { error } = await sb.from('app_settings').upsert(
      {
        key: NGN_SETTINGS_KEY,
        value: prices,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) {
      return { ok: true, persistedToDb: false, error: error.message };
    }
    return { ok: true, persistedToDb: true };
  } catch (err) {
    return {
      ok: true,
      persistedToDb: false,
      error: err instanceof Error ? err.message : 'Unable to save to app_settings',
    };
  }
}

function resolveExpectedCharge(
  countryCode: string,
  cadence: PaidPlanCadence,
  ngnPrices: Record<PaidPlanCadence, number>
): { currency: 'USD' | 'NGN'; amountSubunit: number; displayAmount: number } {
  if (countryCode.trim().toUpperCase() === 'NG') {
    const ngn = ngnPrices[cadence];
    return { currency: 'NGN', amountSubunit: ngn * 100, displayAmount: ngn };
  }
  const usdPlan = SERVER_PLAN_PRICING[cadence];
  return { currency: 'USD', amountSubunit: usdPlan.amountSubunit, displayAmount: usdPlan.priceUsd };
}

interface PendingPaystackTx {
  reference: string;
  userId: string;
  email: string;
  planCadence: PaidPlanCadence;
  expectedAmount: number;
  expectedCurrency: 'USD' | 'NGN';
  countryCode?: string;
  status: 'pending' | 'verified' | 'failed';
  createdAt: string;
  verifiedAt?: string;
}

const paystackTxStore = new Map<string, PendingPaystackTx>();
const processedPaystackRefs = new Set<string>();

function getPaystackSecretKey(): string {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || '';
}

function getPaystackWebhookSecret(): string {
  return process.env.PAYSTACK_WEBHOOK_SECRET?.trim() || getPaystackSecretKey();
}

function getPaystackMode(): 'test' | 'live' | 'unconfigured' {
  const key = getPaystackSecretKey();
  if (!key) return 'unconfigured';
  return key.startsWith('sk_live_') ? 'live' : 'test';
}

function isSubscriptionRowActive(subRow: { status?: unknown; renewal_date?: unknown } | null): boolean {
  if (!subRow || subRow.status !== 'active') return false;
  if (!subRow.renewal_date) return false;
  const renewalMs = Date.parse(String(subRow.renewal_date));
  return Number.isFinite(renewalMs) && renewalMs > Date.now();
}

function resolveSafeCallbackOrigin(req: Request): string {
  const candidates = [
    typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '',
    process.env.APP_URL?.trim() || '',
    'https://noryvawebsite.vercel.app',
  ];
  for (const raw of candidates) {
    if (!raw || raw === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const host = parsed.hostname.toLowerCase();
      const isAllowed =
        host === 'noryvawebsite.vercel.app' ||
        host.endsWith('.vercel.app') ||
        host.endsWith('.run.app') ||
        host === 'localhost' ||
        host === '127.0.0.1';
      if (isAllowed) {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }
  return 'https://noryvawebsite.vercel.app';
}

async function fetchAuthenticatedSupabaseUser(
  req: Request
): Promise<{ userId: string; email: string } | null> {
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) return null;

  const sbAdmin = getSupabaseAdmin();
  if (sbAdmin) {
    try {
      const { data, error } = await sbAdmin.auth.getUser(bearer);
      if (!error && data?.user?.id && data.user.email) {
        return { userId: data.user.id, email: data.user.email };
      }
    } catch {
      return null;
    }
  }

  // Fallback token verification via Supabase public URL + anon key if service role isn't configured locally
  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  const url = normalizeSupabaseUrl(rawUrl);
  if (url && anonKey) {
    try {
      const userClient = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await userClient.auth.getUser(bearer);
      if (!error && data?.user?.id && data.user.email) {
        return { userId: data.user.id, email: data.user.email };
      }
    } catch {
      return null;
    }
  }
  return null;
}

function getNextPlanTier(plan: ServerPlanTier): PaidPlanCadence {
  if (plan === 'trial' || plan === 'weekly') return 'monthly';
  if (plan === 'monthly') return 'quarterly';
  return 'yearly';
}

function getPeriodWindow(plan: ServerPlanTier): { key: string; startIso: string } {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  if (plan === 'weekly') {
    const tmp = new Date(Date.UTC(y, m, now.getUTCDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() - dayNum + 1);
    const weekStartIso = tmp.toISOString();
    const jan4 = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 4));
    const weekNo = Math.ceil((((tmp.getTime() - jan4.getTime()) / 86400000) + jan4.getUTCDay() + 1) / 7);
    return {
      key: `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`,
      startIso: weekStartIso,
    };
  }
  if (plan === 'monthly') {
    return {
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      startIso: new Date(Date.UTC(y, m, 1)).toISOString(),
    };
  }
  if (plan === 'quarterly') {
    const q = Math.floor(m / 3) + 1;
    return {
      key: `${y}-Q${q}`,
      startIso: new Date(Date.UTC(y, (q - 1) * 3, 1)).toISOString(),
    };
  }
  if (plan === 'yearly') {
    return {
      key: `${y}`,
      startIso: new Date(Date.UTC(y, 0, 1)).toISOString(),
    };
  }
  return { key: 'trial', startIso: '1970-01-01T00:00:00.000Z' };
}

async function resolveCallerPlan(req: Request): Promise<{
  subjectKey: string;
  verifiedUserId: string | null;
  plan: ServerPlanTier;
}> {
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const sb = getSupabaseAdmin();

  if (sb && bearer) {
    try {
      const { data: userData, error: userErr } = await sb.auth.getUser(bearer);
      if (!userErr && userData?.user?.id) {
        const uid = userData.user.id;
        const { data: subRow, error: subErr } = await sb
          .from('subscriptions')
          .select('plan_cadence,status,renewal_date')
          .eq('user_id', uid)
          .maybeSingle();
        if (
          !subErr &&
          subRow &&
          isSubscriptionRowActive(subRow) &&
          typeof subRow.plan_cadence === 'string' &&
          VALID_PAID_PLANS.has(subRow.plan_cadence as PaidPlanCadence)
        ) {
          return {
            subjectKey: uid,
            verifiedUserId: uid,
            plan: subRow.plan_cadence as PaidPlanCadence,
          };
        }
        return { subjectKey: uid, verifiedUserId: uid, plan: 'trial' };
      }
    } catch {
      // Fail closed to trial
    }
  }

  // Without a verified Supabase service-role lookup, always fail closed to 'trial'
  // (never trust client-supplied plan tiers).
  const bodyUid = cleanText(req.body?.userId, 128);
  const safeBodyUid = bodyUid && /^[a-zA-Z0-9_-]+$/.test(bodyUid) ? bodyUid : '';
  const fallbackKey = safeBodyUid || `ip_${req.ip || req.socket.remoteAddress || 'anon'}`;
  return { subjectKey: fallbackKey, verifiedUserId: null, plan: 'trial' };
}

async function getServerAiUsageCount(
  subjectKey: string,
  verifiedUserId: string | null,
  plan: ServerPlanTier
): Promise<{ used: number; periodKey: string }> {
  const { key: periodKey, startIso } = getPeriodWindow(plan);
  const counterKey = `${subjectKey}:${periodKey}`;
  const memCount = aiUsageCounters.get(counterKey) || 0;
  const sb = getSupabaseAdmin();
  if (sb && verifiedUserId) {
    try {
      const { count, error } = await sb
        .from('ai_conversations')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', verifiedUserId)
        .eq('role', 'user')
        .gte('created_at', startIso);
      if (!error && typeof count === 'number') {
        return { used: Math.max(count, memCount), periodKey };
      }
    } catch {
      // Fallback to in-memory counter
    }
  }
  return { used: memCount, periodKey };
}

function incrementServerAiUsage(subjectKey: string, periodKey: string): number {
  const counterKey = `${subjectKey}:${periodKey}`;
  const next = (aiUsageCounters.get(counterKey) || 0) + 1;
  aiUsageCounters.set(counterKey, next);
  return next;
}

function evaluateFeatureAccess(
  plan: ServerPlanTier,
  feature: string,
  countryCode?: string
): { allowed: boolean; requiredPlan?: PaidPlanCadence; featureLabel?: string; error?: string } {
  const ent = SERVER_PLAN_ENTITLEMENTS[plan];
  const f = feature.trim().toLowerCase();

  if (f === 'calculator_ng' || f === 'tracking' || f === 'basic_graphs' || f === 'export_pdf') {
    return { allowed: true };
  }
  if (f === 'spreadsheet') {
    if (ent.spreadsheet) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'monthly',
      featureLabel: 'Spreadsheet workspace',
      error: 'The Spreadsheet workspace is included on Monthly, Quarterly, and Yearly plans.',
    };
  }
  if (f === 'export_csv') {
    if (ent.exportCsv) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'monthly',
      featureLabel: 'CSV export',
      error: 'CSV export is included on Monthly, Quarterly, and Yearly plans.',
    };
  }
  if (f === 'advanced_graphs') {
    if (ent.advancedGraphs) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'quarterly',
      featureLabel: 'Advanced graphs and trend analysis',
      error: 'Advanced graphs and trend analysis are included on Quarterly and Yearly plans.',
    };
  }
  if (f === 'export_png') {
    if (ent.exportPng) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'quarterly',
      featureLabel: 'PNG export',
      error: 'PNG export is included on Quarterly and Yearly plans.',
    };
  }
  if (f === 'quarterly_report') {
    if (ent.quarterlyReport) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'quarterly',
      featureLabel: 'Quarterly tax summary report',
      error: 'Quarterly tax summary reports are included on Quarterly and Yearly plans.',
    };
  }
  if (f === 'annual_report') {
    if (ent.annualReport) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'yearly',
      featureLabel: 'Annual tax report',
      error: 'Annual tax reports are included on the Yearly plan.',
    };
  }
  if (f === 'priority_support') {
    if (ent.prioritySupport) return { allowed: true };
    return {
      allowed: false,
      requiredPlan: 'yearly',
      featureLabel: 'Priority support',
      error: 'Priority support (under 4 business hours SLA) is included on the Yearly plan.',
    };
  }
  if (f === 'country_global' || f.startsWith('country:')) {
    const requested = (countryCode || (f.startsWith('country:') ? f.slice(8) : '')).trim().toUpperCase();
    if (!requested || ent.allowedCountries.includes(requested)) {
      if (f === 'country_global' && plan !== 'yearly') {
        return {
          allowed: false,
          requiredPlan: 'yearly',
          featureLabel: 'All countries tax calculator',
          error: 'Multi-country tax calculations (USA, UK, Canada, and more) require the Yearly plan.',
        };
      }
      return { allowed: true };
    }
    if (requested === 'GH') {
      return {
        allowed: false,
        requiredPlan: 'quarterly',
        featureLabel: 'Ghana tax calculator',
        error: 'Ghana tax calculations are included on Quarterly and Yearly plans.',
      };
    }
    return {
      allowed: false,
      requiredPlan: 'yearly',
      featureLabel: `${requested} tax calculator`,
      error: `Tax calculations for ${requested} require the Yearly plan.`,
    };
  }

  return {
    allowed: false,
    requiredPlan: 'yearly',
    featureLabel: 'this feature',
    error: 'This feature is not available on your current plan.',
  };
}

// Rate limiting for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 8;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

const FEEDBACK_RATE_LIMIT_MAX = 5;
const FEEDBACK_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function checkFeedbackRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = feedbackRateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    feedbackRateLimits.set(key, { count: 1, resetAt: now + FEEDBACK_RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= FEEDBACK_RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

function mapSupabaseFeedbackRow(r: Record<string, unknown>): FeedbackRecord {
  const rawType = String(r.type || 'Suggestion');
  const type: FeedbackType =
    rawType === 'Problem' || rawType === 'Praise' ? rawType : 'Suggestion';
  const status: FeedbackStatus = r.status === 'resolved' ? 'resolved' : 'open';
  return {
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : null,
    type,
    rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
    message: String(r.message || ''),
    email: r.email ? String(r.email) : null,
    status,
    source: String(r.source || 'web'),
    createdAt: String(r.created_at || new Date().toISOString()),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    resolvedBy: r.resolved_by ? String(r.resolved_by) : null,
  };
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function safeEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 8 * 60 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (parsed.role !== 'admin' || typeof parsed.exp !== 'number') return false;
    return Date.now() < parsed.exp;
  } catch {
    return false;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Unauthorized admin session.' });
    return;
  }
  next();
}

function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>) {
  auditLogs.unshift({
    ...entry,
    id: `log_${crypto.randomBytes(6).toString('hex')}`,
    createdAt: new Date().toISOString(),
  });
  if (auditLogs.length > 200) {
    auditLogs.length = 200;
  }
}

function cleanText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

function mapSupabaseRuleRow(r: Record<string, unknown>): TaxRuleRecord {
  const statusVal = r.status === 'draft' || r.status === 'archived' ? r.status : 'active';
  return {
    id: String(r.id),
    countryCode: String(r.country_code || ''),
    countryName: String(r.country_name || r.country_code || 'Unassigned'),
    taxYear: Number(r.tax_year) || 2026,
    ruleVersion: String(r.rule_version || ''),
    effectiveDate: String(r.effective_date || '2026-01-01'),
    currency: String(r.currency || ''),
    status: statusVal,
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

async function fetchTaxRules(): Promise<TaxRuleRecord[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('tax_rules')
      .select('*')
      .order('effective_date', { ascending: true });
    if (!error && data) {
      return data.map((row) => mapSupabaseRuleRow(row as Record<string, unknown>));
    }
  }
  return taxRules;
}

async function fetchAdminUsers(): Promise<AuditUserRecord[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const [profRes, walletRes, subRes] = await Promise.all([
      sb.from('profiles').select('id,email,display_name,country_code,default_currency,updated_at').order('updated_at', { ascending: false }).limit(200),
      sb.from('credit_wallets').select('user_id,balance,total_spent'),
      sb.from('subscriptions').select('user_id,status,plan_cadence,renewal_date'),
    ]);
    if (!profRes.error && profRes.data) {
      const wallets = new Map<string, { balance: number; total_spent: number }>();
      for (const w of walletRes.data || []) {
        wallets.set(String(w.user_id), {
          balance: Number(w.balance) || 0,
          total_spent: Number(w.total_spent) || 0,
        });
      }
      const subs = new Map<string, { status: string; plan_cadence: string | null; renewal_date: string | null }>();
      for (const s of subRes.data || []) {
        subs.set(String(s.user_id), {
          status: String(s.status || 'trial'),
          plan_cadence: s.plan_cadence ? String(s.plan_cadence) : null,
          renewal_date: s.renewal_date ? String(s.renewal_date) : null,
        });
      }
      const validCadences = new Set(['weekly', 'monthly', 'quarterly', 'yearly']);
      return profRes.data.map((p) => {
        const uid = String(p.id);
        const w = wallets.get(uid);
        const s = subs.get(uid);
        const isActive =
          Boolean(s && isSubscriptionRowActive(s)) &&
          Boolean(s?.plan_cadence && validCadences.has(s.plan_cadence));
        return {
          userId: uid,
          email: String(p.email || ''),
          displayName: String(p.display_name || 'Workspace User'),
          countryCode: String(p.country_code || ''),
          defaultCurrency: String(p.default_currency || ''),
          planStatus: isActive ? 'active' : 'trial',
          planCadence: isActive ? (s!.plan_cadence as AuditUserRecord['planCadence']) : null,
          creditsRemaining: w ? w.balance : 0,
          pointsConsumed: w ? w.total_spent : 0,
          pendingCreditGrant: directoryUsers.get(uid)?.pendingCreditGrant || 0,
          lastActiveAt: String(p.updated_at || new Date().toISOString()),
        };
      });
    }
  }
  return Array.from(directoryUsers.values());
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  const standardJsonParser = express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      const url = req.url || '';
      if (url.startsWith('/api/paystack/webhook')) {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  });
  app.use((req, res, next) => {
    if (req.path === '/api/statements/extract-pdf') {
      next();
      return;
    }
    standardJsonParser(req, res, next);
  });

  // Noindex header for admin routes
  app.use((req, res, next) => {
    if (req.path === '/admin' || req.path.startsWith('/admin/') || req.path.startsWith('/api/admin')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    next();
  });

  // Public tax rule catalog
  app.get('/api/tax-rules', async (_req, res) => {
    const rules = await fetchTaxRules();
    res.json({ rules });
  });

  // Server-authoritative plan entitlements & AI quota summary
  app.get('/api/entitlements', async (req, res) => {
    const { subjectKey, verifiedUserId, plan } = await resolveCallerPlan(req);
    const ent = SERVER_PLAN_ENTITLEMENTS[plan];
    const { used, periodKey } = await getServerAiUsageCount(subjectKey, verifiedUserId, plan);
    const wallet = verifiedUserId ? await getServerTrialWallet(verifiedUserId) : null;
    const triesLeft = wallet ? computeTriesLeft(wallet.balance) : SERVER_TRIAL_TOTAL_TRIES;
    res.json({
      plan,
      planLabel: ent.label,
      aiLimit: ent.aiLimit,
      aiUsed: used,
      aiRemaining: Math.max(0, ent.aiLimit - used),
      aiPeriodLabel: ent.aiPeriodLabel,
      periodKey,
      trialBalance: wallet?.balance ?? SERVER_TRIAL_TOTAL_POINTS,
      triesLeft,
      triesTotal: SERVER_TRIAL_TOTAL_TRIES,
      costPerTry: SERVER_TRIAL_COST_PER_TRY,
      trialExhausted: plan === 'trial' && triesLeft === 0,
      entitlements: ent,
    });
  });

  // Server-authoritative feature gate check (never trusts client-supplied plan)
  app.post('/api/entitlements/check', async (req, res) => {
    const feature = cleanText(req.body?.feature, 48);
    if (!feature) {
      res.status(400).json({ error: 'Feature key is required.' });
      return;
    }
    const countryCode = cleanText(req.body?.countryCode, 4).toUpperCase();
    const { verifiedUserId, plan } = await resolveCallerPlan(req);

    // Block trial bypass across ALL features (including exports and calculations) once 3 tries are used
    if (plan === 'trial' && verifiedUserId) {
      const wallet = await getServerTrialWallet(verifiedUserId);
      if (wallet.balance < SERVER_TRIAL_COST_PER_TRY) {
        res.status(403).json({
          allowed: false,
          code: 'TRIAL_EXHAUSTED',
          plan,
          requiredPlan: 'weekly',
          featureLabel: feature,
          triesLeft: 0,
          triesTotal: SERVER_TRIAL_TOTAL_TRIES,
          balance: wallet.balance,
          error: TRIAL_EXHAUSTED_MESSAGE,
        });
        return;
      }
    }

    const result = evaluateFeatureAccess(plan, feature, countryCode);
    if (!result.allowed) {
      res.status(403).json({
        allowed: false,
        code: 'UPGRADE_REQUIRED',
        plan,
        requiredPlan: result.requiredPlan,
        featureLabel: result.featureLabel,
        error: result.error,
      });
      return;
    }
    res.json({ allowed: true, plan });
  });

  // Server-authoritative free trial status (per account; survives refreshes & device changes)
  app.get('/api/trial/status', async (req, res) => {
    const caller = await fetchAuthenticatedSupabaseUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in to view your free trial balance.' });
      return;
    }
    const { plan } = await resolveCallerPlan(req);
    const isSubscribed = plan !== 'trial';
    const wallet = await getServerTrialWallet(caller.userId);
    const triesLeft = computeTriesLeft(wallet.balance);
    res.json({
      balance: wallet.balance,
      initialAllocation: wallet.initialAllocation,
      costPerTry: SERVER_TRIAL_COST_PER_TRY,
      triesLeft,
      triesTotal: SERVER_TRIAL_TOTAL_TRIES,
      totalSpent: wallet.totalSpent,
      isSubscribed,
      trialExhausted: !isSubscribed && triesLeft === 0,
      updatedAt: wallet.updatedAt,
    });
  });

  // Deducts 1 free try (20 points) ONLY for a completed tax calculation
  app.post('/api/trial/consume', async (req, res) => {
    const caller = await fetchAuthenticatedSupabaseUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in to use your 3 free tries.' });
      return;
    }

    // Viewing pages, saving records, and failed calculations never consume points
    const calculationStatus = cleanText(req.body?.calculationStatus, 24).toLowerCase();
    if (calculationStatus !== 'completed') {
      res.status(400).json({ error: 'Only a completed tax calculation uses a free try.' });
      return;
    }

    const { plan } = await resolveCallerPlan(req);
    if (plan !== 'trial') {
      const wallet = await getServerTrialWallet(caller.userId);
      res.json({
        charged: false,
        skippedReason: 'subscribed',
        balance: wallet.balance,
        initialAllocation: wallet.initialAllocation,
        costPerTry: SERVER_TRIAL_COST_PER_TRY,
        triesLeft: computeTriesLeft(wallet.balance),
        triesTotal: SERVER_TRIAL_TOTAL_TRIES,
        totalSpent: wallet.totalSpent,
        isSubscribed: true,
        trialExhausted: false,
      });
      return;
    }

    const label = cleanText(req.body?.label, 120) || 'Tax calculation';
    const result = await consumeOneServerTrialTry(
      caller.userId,
      `Completed tax calculation (${label})`
    );

    if (result.ok === false) {
      const triesLeft = computeTriesLeft(result.wallet.balance);
      res.status(result.code === 'TRIAL_EXHAUSTED' ? 403 : 409).json({
        code: result.code,
        error:
          result.code === 'TRIAL_EXHAUSTED'
            ? TRIAL_EXHAUSTED_MESSAGE
            : 'Please wait a moment and try again.',
        charged: false,
        balance: result.wallet.balance,
        initialAllocation: result.wallet.initialAllocation,
        costPerTry: SERVER_TRIAL_COST_PER_TRY,
        triesLeft,
        triesTotal: SERVER_TRIAL_TOTAL_TRIES,
        totalSpent: result.wallet.totalSpent,
        isSubscribed: false,
        trialExhausted: triesLeft === 0,
      });
      return;
    }

    const triesLeft = computeTriesLeft(result.wallet.balance);
    res.json({
      charged: true,
      pointsUsed: SERVER_TRIAL_COST_PER_TRY,
      balance: result.wallet.balance,
      initialAllocation: result.wallet.initialAllocation,
      costPerTry: SERVER_TRIAL_COST_PER_TRY,
      triesLeft,
      triesTotal: SERVER_TRIAL_TOTAL_TRIES,
      totalSpent: result.wallet.totalSpent,
      isSubscribed: false,
      trialExhausted: triesLeft === 0,
      updatedAt: result.wallet.updatedAt,
      entry: result.entry,
    });
  });

  // Public Paystack mode/configuration status (never exposes keys)
  app.get('/api/paystack/config', async (_req, res) => {
    const mode = getPaystackMode();
    const { prices: ngnPrices } = await loadServerNgnPrices();
    res.json({
      configured: mode !== 'unconfigured',
      mode,
      currency: 'USD',
      autoRenew: false,
      ngnPrices,
    });
  });

  // Server-authoritative Paystack checkout initialization (requires authenticated Supabase user)
  app.post('/api/paystack/initialize', async (req, res) => {
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({
        error: 'Paystack checkout is not configured yet. Please set PAYSTACK_SECRET_KEY in your server environment variables.',
        code: 'PAYSTACK_NOT_CONFIGURED',
      });
      return;
    }

    const caller = await fetchAuthenticatedSupabaseUser(req);
    if (!caller) {
      res.status(401).json({
        error: 'Please log in before continuing to checkout.',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const rawCadence = cleanText(req.body?.planCadence, 24).toLowerCase() as PaidPlanCadence;
    if (!VALID_PAID_PLANS.has(rawCadence)) {
      res.status(400).json({ error: 'Please select a valid plan: weekly, monthly, quarterly, or yearly.' });
      return;
    }

    // Determine checkout amount and currency strictly from the user's saved profile country
    const sb = getSupabaseAdmin();
    if (!sb) {
      res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to verify your saved country for billing.',
        code: 'SERVER_CONFIG_REQUIRED',
      });
      return;
    }

    const { data: profileRow, error: profileErr } = await sb
      .from('profiles')
      .select('country_code')
      .eq('id', caller.userId)
      .maybeSingle();

    if (profileErr) {
      res.status(500).json({ error: 'Unable to verify your saved country right now.' });
      return;
    }

    const savedCountry = cleanText(profileRow?.country_code, 8).toUpperCase();
    if (!savedCountry) {
      res.status(400).json({
        error: 'Please select your country in your account settings before subscribing.',
        code: 'COUNTRY_REQUIRED',
      });
      return;
    }

    const plan = SERVER_PLAN_PRICING[rawCadence];
    const { prices: ngnPrices } = await loadServerNgnPrices();
    const charge = resolveExpectedCharge(savedCountry, rawCadence, ngnPrices);
    const reference = `nry_${rawCadence}_${crypto.randomBytes(10).toString('hex')}`;
    const callbackOrigin = resolveSafeCallbackOrigin(req);
    const callbackUrl = `${callbackOrigin}/workspace?payment=verify&reference=${encodeURIComponent(reference)}`;

    try {
      const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: caller.email,
          amount: charge.amountSubunit,
          currency: charge.currency,
          reference,
          callback_url: callbackUrl,
          metadata: {
            user_id: caller.userId,
            plan_cadence: rawCadence,
            country_code: savedCountry,
            expected_amount: charge.amountSubunit,
            expected_currency: charge.currency,
            auto_renew: false,
            app: 'noryva',
          },
        }),
      });

      const psJson = (await psRes.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; access_code?: string; reference?: string };
      };

      if (!psRes.ok || !psJson.status || !psJson.data?.authorization_url) {
        const msg = cleanText(psJson.message, 200) || 'Unable to start Paystack checkout.';
        res.status(502).json({ error: msg });
        return;
      }

      const txRecord: PendingPaystackTx = {
        reference,
        userId: caller.userId,
        email: caller.email,
        planCadence: rawCadence,
        expectedAmount: charge.amountSubunit,
        expectedCurrency: charge.currency,
        countryCode: savedCountry,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      paystackTxStore.set(reference, txRecord);

      // Persist pending attempt in Supabase when paystack_transactions table exists
      sb.from('paystack_transactions')
        .insert({
          reference,
          user_id: caller.userId,
          email: caller.email,
          plan_cadence: rawCadence,
          expected_amount: charge.amountSubunit,
          currency: charge.currency,
          status: 'pending',
        })
        .then(
          () => undefined,
          () => undefined
        );

      res.json({
        authorizationUrl: psJson.data.authorization_url,
        reference,
        planCadence: rawCadence,
        amountUsd: plan.priceUsd,
        chargeAmount: charge.displayAmount,
        currency: charge.currency,
        mode: getPaystackMode(),
        autoRenew: false,
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach Paystack right now. Please try again shortly.' });
    }
  });

  // Read-only Paystack payment status check (NEVER activates a plan; only webhooks activate plans)
  app.get('/api/paystack/status', async (req, res) => {
    const caller = await fetchAuthenticatedSupabaseUser(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const reference = cleanText(req.query.reference, 120);
    const sb = getSupabaseAdmin();
    let subscription: {
      userId: string;
      planCadence: PaidPlanCadence;
      status: 'active' | 'cancelled' | 'expired';
      amount: number;
      currency: string;
      startedAt: string;
      renewalDate: string;
      updatedAt: string;
    } | null = null;

    if (sb) {
      const { data: subRow } = await sb
        .from('subscriptions')
        .select('*')
        .eq('user_id', caller.userId)
        .maybeSingle();
      if (subRow && VALID_PAID_PLANS.has(subRow.plan_cadence as PaidPlanCadence)) {
        const active = isSubscriptionRowActive(subRow);
        subscription = {
          userId: String(subRow.user_id),
          planCadence: subRow.plan_cadence as PaidPlanCadence,
          status: subRow.status === 'active' ? (active ? 'active' : 'expired') : 'cancelled',
          amount: Number(subRow.amount) || 0,
          currency: String(subRow.currency || 'USD'),
          startedAt: String(subRow.started_at || ''),
          renewalDate: String(subRow.renewal_date || ''),
          updatedAt: String(subRow.updated_at || ''),
        };
      }
    }

    let refStatus: 'pending' | 'verified' | 'failed' | 'unknown' = 'unknown';
    if (reference) {
      const memTx = paystackTxStore.get(reference);
      if (memTx && memTx.userId === caller.userId) {
        refStatus = memTx.status;
      }
      if (sb) {
        try {
          const { data: txRow } = await sb
            .from('paystack_transactions')
            .select('status,user_id')
            .eq('reference', reference)
            .maybeSingle();
          if (txRow && txRow.user_id === caller.userId) {
            const st = String(txRow.status);
            if (st === 'verified' || st === 'failed' || st === 'pending') {
              refStatus = st;
            }
          }
        } catch {
          // Table may not exist yet; rely on subscription/in-memory state
        }
      }
      if (refStatus === 'unknown' && processedPaystackRefs.has(reference)) {
        refStatus = 'verified';
      }
    }

    res.json({
      paymentStatus: refStatus,
      activated: refStatus === 'verified' || subscription?.status === 'active',
      subscription,
    });
  });

  // Paystack webhook — ONLY endpoint allowed to activate paid plans.
  // Verifies x-paystack-signature (HMAC-SHA512 over raw bytes) AND double-verifies
  // transaction status, exact amount, and currency with Paystack's verify API.
  app.post('/api/paystack/webhook', async (req, res) => {
    const secretKey = getPaystackSecretKey();
    const webhookSecret = getPaystackWebhookSecret();
    if (!secretKey || !webhookSecret) {
      res.status(503).json({ error: 'Paystack webhook secret is not configured.' });
      return;
    }

    const signatureHeader = req.headers['x-paystack-signature'];
    const signature = typeof signatureHeader === 'string' ? signatureHeader.trim() : '';
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

    if (!signature || !rawBody || rawBody.length === 0) {
      res.status(401).json({ error: 'Missing webhook signature or raw payload.' });
      return;
    }

    const computed = crypto.createHmac('sha512', webhookSecret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const compBuf = Buffer.from(computed, 'utf8');
    if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    let payload: {
      event?: string;
      data?: {
        reference?: string;
        amount?: number;
        currency?: string;
        status?: string;
        metadata?: {
          user_id?: string;
          plan_cadence?: string;
        };
      };
    };

    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Invalid JSON webhook body.' });
      return;
    }

    if (payload.event !== 'charge.success') {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const reference = cleanText(payload.data?.reference, 120);
    if (!reference || !/^[a-zA-Z0-9._-]+$/.test(reference)) {
      res.status(400).json({ error: 'Invalid payment reference.' });
      return;
    }

    // Idempotency guard (in-memory)
    if (processedPaystackRefs.has(reference)) {
      res.status(200).json({ received: true, duplicate: true });
      return;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to activate verified subscriptions.',
      });
      return;
    }

    // Idempotency guard (persistent Supabase table, when present)
    try {
      const { data: existingTx } = await sb
        .from('paystack_transactions')
        .select('status')
        .eq('reference', reference)
        .maybeSingle();
      if (existingTx && existingTx.status === 'verified') {
        processedPaystackRefs.add(reference);
        res.status(200).json({ received: true, duplicate: true });
        return;
      }
    } catch {
      // Optional table not yet created; continue with Paystack API verification
    }

    // Double-verify directly with Paystack API (never trust webhook payload fields alone)
    interface PaystackVerifyData {
      status?: string;
      reference?: string;
      amount?: number;
      currency?: string;
      customer?: { email?: string };
      metadata?: { user_id?: string; plan_cadence?: string };
    }

    let verifyData: PaystackVerifyData | undefined;
    try {
      const vRes = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${secretKey}` },
        }
      );
      const vJson = (await vRes.json().catch(() => ({}))) as {
        status?: boolean;
        data?: PaystackVerifyData;
      };
      if (!vRes.ok || !vJson.status || !vJson.data) {
        res.status(502).json({ error: 'Unable to verify transaction with Paystack.' });
        return;
      }
      verifyData = vJson.data;
    } catch {
      res.status(502).json({ error: 'Paystack verification request failed.' });
      return;
    }
    if (!verifyData) {
      res.status(502).json({ error: 'Unable to verify transaction with Paystack.' });
      return;
    }

    const verifiedUserId = cleanText(verifyData.metadata?.user_id, 128);
    const verifiedCadence = cleanText(verifyData.metadata?.plan_cadence, 24).toLowerCase() as PaidPlanCadence;

    if (!verifiedUserId || !VALID_PAID_PLANS.has(verifiedCadence)) {
      res.status(400).json({ error: 'Missing valid user or plan metadata on transaction.' });
      return;
    }

    const expectedPlan = SERVER_PLAN_PRICING[verifiedCadence];
    const verifiedAmount = Number(verifyData.amount);
    const verifiedCurrency = cleanText(verifyData.currency, 8).toUpperCase();
    const verifiedStatus = cleanText(verifyData.status, 24).toLowerCase();

    // Resolve authoritative expected amount & currency from initialized order (memory or DB)
    // or fall back to user's saved profile country + current server pricing (never client/webhook metadata).
    const pendingTx = paystackTxStore.get(reference);
    let expectedAmount: number | null = pendingTx ? pendingTx.expectedAmount : null;
    let expectedCurrency: 'USD' | 'NGN' | null = pendingTx ? pendingTx.expectedCurrency : null;

    if (
      pendingTx &&
      (pendingTx.userId !== verifiedUserId ||
        pendingTx.planCadence !== verifiedCadence ||
        pendingTx.expectedAmount !== verifiedAmount ||
        pendingTx.expectedCurrency !== verifiedCurrency)
    ) {
      pendingTx.status = 'failed';
      res.status(400).json({ error: 'Payment details do not match initialized order.' });
      return;
    }

    if (expectedAmount === null || expectedCurrency === null) {
      try {
        const { data: txRow } = await sb
          .from('paystack_transactions')
          .select('user_id,plan_cadence,expected_amount,currency')
          .eq('reference', reference)
          .maybeSingle();
        if (txRow) {
          const rowCurrency = cleanText(txRow.currency, 8).toUpperCase();
          if (
            String(txRow.user_id) !== verifiedUserId ||
            String(txRow.plan_cadence) !== verifiedCadence
          ) {
            res.status(400).json({ error: 'Payment details do not match initialized order.' });
            return;
          }
          if (
            (rowCurrency === 'USD' || rowCurrency === 'NGN') &&
            Number.isInteger(Number(txRow.expected_amount))
          ) {
            expectedAmount = Number(txRow.expected_amount);
            expectedCurrency = rowCurrency;
          }
        }
      } catch {
        // Table may not exist yet; derive from saved profile country below
      }
    }

    if (expectedAmount === null || expectedCurrency === null) {
      const { data: profRow } = await sb
        .from('profiles')
        .select('country_code')
        .eq('id', verifiedUserId)
        .maybeSingle();
      const savedCountry = cleanText(profRow?.country_code, 8).toUpperCase();
      if (!savedCountry) {
        res.status(400).json({ error: 'Cannot verify payment currency without a saved account country.' });
        return;
      }
      const { prices: ngnPrices } = await loadServerNgnPrices();
      const resolved = resolveExpectedCharge(savedCountry, verifiedCadence, ngnPrices);
      expectedAmount = resolved.amountSubunit;
      expectedCurrency = resolved.currency;
    }

    if (
      verifiedStatus !== 'success' ||
      !Number.isInteger(verifiedAmount) ||
      verifiedAmount !== expectedAmount ||
      verifiedCurrency !== expectedCurrency
    ) {
      if (pendingTx) pendingTx.status = 'failed';
      try {
        await sb
          .from('paystack_transactions')
          .update({
            status: 'failed',
            paid_amount: Number.isFinite(verifiedAmount) ? verifiedAmount : null,
            verified_at: new Date().toISOString(),
          })
          .eq('reference', reference);
      } catch {
        // Ignore if table not present
      }
      res.status(400).json({ error: 'Payment verification failed: status, amount, or currency mismatch.' });
      return;
    }

    // Activate subscription in Supabase (one-time fixed term, NO auto-renewal)
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const { data: currentSub } = await sb
      .from('subscriptions')
      .select('started_at,renewal_date,status')
      .eq('user_id', verifiedUserId)
      .maybeSingle();

    const currentExpiryMs =
      currentSub && isSubscriptionRowActive(currentSub)
        ? Date.parse(String(currentSub.renewal_date))
        : 0;
    const baseMs = currentExpiryMs > nowMs ? currentExpiryMs : nowMs;
    const expiresIso = new Date(baseMs + expectedPlan.days * 24 * 60 * 60 * 1000).toISOString();
    const startedIso = currentExpiryMs > nowMs && currentSub?.started_at ? String(currentSub.started_at) : nowIso;
    const recordedAmount = expectedCurrency === 'NGN' ? verifiedAmount / 100 : expectedPlan.priceUsd;

    const { error: upErr } = await sb.from('subscriptions').upsert(
      {
        user_id: verifiedUserId,
        plan_cadence: verifiedCadence,
        status: 'active',
        amount: recordedAmount,
        currency: expectedCurrency,
        started_at: startedIso,
        renewal_date: expiresIso,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );

    if (upErr) {
      res.status(500).json({ error: 'Failed to persist verified subscription.' });
      return;
    }

    processedPaystackRefs.add(reference);
    if (pendingTx) {
      pendingTx.status = 'verified';
      pendingTx.verifiedAt = nowIso;
    } else {
      paystackTxStore.set(reference, {
        reference,
        userId: verifiedUserId,
        email: cleanText(verifyData.customer?.email, 254),
        planCadence: verifiedCadence,
        expectedAmount,
        expectedCurrency,
        status: 'verified',
        createdAt: nowIso,
        verifiedAt: nowIso,
      });
    }

    try {
      await sb.from('paystack_transactions').upsert(
        {
          reference,
          user_id: verifiedUserId,
          email: cleanText(verifyData.customer?.email, 254),
          plan_cadence: verifiedCadence,
          expected_amount: expectedAmount,
          paid_amount: verifiedAmount,
          currency: expectedCurrency,
          status: 'verified',
          verified_at: nowIso,
        },
        { onConflict: 'reference' }
      );
    } catch {
      // Optional audit table may not exist yet
    }

    appendAuditLog({
      type: 'subscription',
      userId: verifiedUserId,
      detail: `Verified Paystack ${verifiedCadence} payment (${recordedAmount} ${expectedCurrency}, ref ${reference})`,
      meta: verifiedCadence,
    });

    res.status(200).json({ received: true, activated: true });
  });

  // Priority Support ticket endpoints (server-gated to Yearly plan)
  app.get('/api/support/tickets', async (req, res) => {
    const { subjectKey, verifiedUserId, plan } = await resolveCallerPlan(req);
    const uid = verifiedUserId || subjectKey;
    const access = evaluateFeatureAccess(plan, 'priority_support');
    if (!access.allowed) {
      res.status(403).json({
        allowed: false,
        code: 'UPGRADE_REQUIRED',
        plan,
        requiredPlan: access.requiredPlan,
        featureLabel: access.featureLabel,
        error: access.error,
        tickets: [],
      });
      return;
    }
    const mine = supportTickets.filter((t) => t.userId === uid);
    res.json({ tickets: mine });
  });

  app.post('/api/support/tickets', async (req, res) => {
    const { subjectKey, verifiedUserId, plan } = await resolveCallerPlan(req);
    const access = evaluateFeatureAccess(plan, 'priority_support');
    if (!access.allowed) {
      res.status(403).json({
        allowed: false,
        code: 'UPGRADE_REQUIRED',
        plan,
        requiredPlan: access.requiredPlan,
        featureLabel: access.featureLabel,
        error: access.error,
      });
      return;
    }

    const subject = cleanText(req.body?.subject, 120);
    const message = cleanText(req.body?.message, 1500);
    const email = cleanText(req.body?.email, 254);
    const allowedCategories = new Set<SupportTicketRecord['category']>([
      'Tax Calculation',
      'Reports & Exports',
      'Billing & Plan',
      'Account & Security',
      'General',
    ]);
    const rawCat = cleanText(req.body?.category, 40) as SupportTicketRecord['category'];
    const category = allowedCategories.has(rawCat) ? rawCat : 'General';

    if (subject.length < 3) {
      res.status(400).json({ error: 'Please enter a short subject (at least 3 characters).' });
      return;
    }
    if (message.length < 10) {
      res.status(400).json({ error: 'Please describe your request (at least 10 characters).' });
      return;
    }

    const uid = verifiedUserId || subjectKey;
    const ticket: SupportTicketRecord = {
      id: `NRY-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      userId: uid,
      email,
      subject,
      category,
      message,
      status: 'open',
      slaLabel: 'Priority SLA · Under 4 business hours',
      createdAt: new Date().toISOString(),
    };
    supportTickets.unshift(ticket);
    if (supportTickets.length > 500) supportTickets.length = 500;

    appendAuditLog({
      type: 'export',
      userId: uid,
      detail: `Priority support ticket ${ticket.id}: ${ticket.subject}`,
      meta: ticket.category,
    });

    res.status(201).json({ ticket });
  });

  // Sync workspace user & audit event (strictly sanitized)
  app.post('/api/audit/sync-user', (req, res) => {
    const userId = cleanText(req.body?.userId, 128);
    if (!userId || !/^[a-zA-Z0-9_-]+$/.test(userId)) {
      res.status(400).json({ error: 'Invalid userId.' });
      return;
    }
    const existing = directoryUsers.get(userId);
    const email = cleanText(req.body?.email, 254);
    const displayName = cleanText(req.body?.displayName, 120) || 'Workspace User';
    const countryCode = cleanText(req.body?.countryCode, 2).toUpperCase();
    const defaultCurrency = cleanText(req.body?.defaultCurrency, 3).toUpperCase();
    const planStatus = req.body?.planStatus === 'active' ? 'active' : 'trial';
    const validCadences = new Set(['weekly', 'monthly', 'quarterly', 'yearly']);
    const planCadence =
      planStatus === 'active' && validCadences.has(req.body?.planCadence)
        ? req.body.planCadence
        : null;
    const creditsRemaining = Math.max(0, Math.min(100000, Number(req.body?.creditsRemaining) || 0));
    const pointsConsumed = Math.max(0, Math.min(100000, Number(req.body?.pointsConsumed) || 0));

    const updated: AuditUserRecord = {
      userId,
      email: email || existing?.email || '',
      displayName,
      countryCode,
      defaultCurrency,
      planStatus,
      planCadence,
      creditsRemaining,
      pointsConsumed,
      pendingCreditGrant: existing?.pendingCreditGrant || 0,
      lastActiveAt: new Date().toISOString(),
    };
    directoryUsers.set(userId, updated);

    res.json({
      ok: true,
      pendingCreditGrant: updated.pendingCreditGrant,
    });
  });

  app.post('/api/credits/claim-grant', (req, res) => {
    const userId = cleanText(req.body?.userId, 128);
    const user = directoryUsers.get(userId);
    if (!user || user.pendingCreditGrant <= 0) {
      res.json({ granted: 0 });
      return;
    }
    const granted = user.pendingCreditGrant;
    user.pendingCreditGrant = 0;
    user.creditsRemaining += granted;
    res.json({ granted });
  });

  app.post('/api/audit/event', (req, res) => {
    const type = cleanText(req.body?.type, 32);
    const userId = cleanText(req.body?.userId, 128) || 'anonymous';
    const detail = cleanText(req.body?.detail, 180);
    const meta = cleanText(req.body?.meta, 120);

    if (type === 'export') {
      const fmt = meta.toUpperCase();
      if (fmt === 'CSV' || fmt === 'PDF' || fmt === 'PNG') {
        exportCounts[fmt] += 1;
      }
      appendAuditLog({ type: 'export', userId, detail: detail || `Exported ${meta}`, meta });
    } else if (type === 'subscription') {
      appendAuditLog({ type: 'subscription', userId, detail: detail || 'Updated subscription', meta });
    } else {
      res.status(400).json({ error: 'Unsupported event type.' });
      return;
    }
    res.json({ ok: true });
  });

  // Server-side warm mature male voiceover track for the interactive demo walkthrough
  app.post('/api/demo/voiceover', async (req, res) => {
    const chapterId = cleanText(req.body?.chapterId, 32);
    const scriptText = DEMO_VOICEOVER_SCRIPTS[chapterId];
    if (!scriptText) {
      res.status(400).json({ error: 'Unknown demo chapter.' });
      return;
    }

    const cached = demoVoiceoverCache.get(chapterId);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached);
      return;
    }

    if (!audioAi) {
      res.status(503).json({ error: 'Voiceover service unavailable (GEMINI_API_KEY not configured).' });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: scriptText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, calm, mature male narrator guiding a modern financial software walkthrough with reassuring, clear, steady pacing',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: 'Charon',
            },
          ],
        },
        store: false,
      });

      const audioData = interaction.output_audio?.data;
      if (!audioData) {
        res.status(502).json({ error: 'Empty audio output returned.' });
        return;
      }

      const wavBuffer = Buffer.from(audioData, 'base64');
      demoVoiceoverCache.set(chapterId, wavBuffer);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'TTS request failed.';
      console.error('Demo voiceover error:', msg);
      res.status(502).json({ error: 'Unable to synthesize voiceover audio right now.' });
    }
  });

  // Server-side Gemini AI Assistant endpoint (strictly grounded)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const ai = getGenAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'The AI assistant service is not configured yet. Please ensure GEMINI_API_KEY is set in your environment secrets.',
        });
        return;
      }

      const question = cleanText(req.body?.question, 1200);
      const userId = cleanText(req.body?.userId, 128) || 'workspace';
      if (!question) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }

      // Enforce free-trial exhaustion & per-plan AI quota server-side BEFORE calling Gemini
      const { subjectKey, verifiedUserId, plan } = await resolveCallerPlan(req);
      if (plan === 'trial' && verifiedUserId) {
        const trialWallet = await getServerTrialWallet(verifiedUserId);
        if (trialWallet.balance < SERVER_TRIAL_COST_PER_TRY) {
          res.status(403).json({
            error: TRIAL_EXHAUSTED_MESSAGE,
            code: 'TRIAL_EXHAUSTED',
            plan,
            requiredPlan: 'weekly',
            featureLabel: 'AI assistant questions',
            triesLeft: 0,
            triesTotal: SERVER_TRIAL_TOTAL_TRIES,
            balance: trialWallet.balance,
          });
          return;
        }
      }
      const ent = SERVER_PLAN_ENTITLEMENTS[plan];
      const { used: currentAiUsed, periodKey } = await getServerAiUsageCount(
        subjectKey,
        verifiedUserId,
        plan
      );
      if (currentAiUsed >= ent.aiLimit) {
        const nextPlan = getNextPlanTier(plan);
        res.status(429).json({
          error: `You have reached your limit of ${ent.aiLimit} AI questions (${ent.aiPeriodLabel}). Upgrade to ${SERVER_PLAN_ENTITLEMENTS[nextPlan].label} to continue.`,
          code: 'QUOTA_EXCEEDED',
          plan,
          requiredPlan: nextPlan,
          featureLabel: 'AI assistant questions',
          aiUsed: currentAiUsed,
          aiLimit: ent.aiLimit,
          aiPeriodLabel: ent.aiPeriodLabel,
        });
        return;
      }

      const context = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
      const countryCode = cleanText(context.countryCode, 2).toUpperCase();
      const countryName = cleanText(context.countryName, 60) || countryCode || 'Global';
      const taxYear = Number(context.taxYear) || 2026;
      const ruleVersion = cleanText(context.ruleVersion, 40) || (countryCode ? `${countryCode}-${taxYear}.1` : `GLOBAL-${taxYear}`);
      const currency = cleanText(context.currency, 3).toUpperCase();
      const summary = context.summary && typeof context.summary === 'object' ? context.summary : {};
      const recordsUsedCount = Math.max(0, Math.min(10000, Number(context.recordsUsedCount) || 0));
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

      const safeHistory = history
        .map((m: { role?: string; content?: string }) => ({
          role: m?.role === 'assistant' ? 'assistant' : 'user',
          content: cleanText(m?.content, 1000),
        }))
        .filter((m: { content: string }) => m.content.length > 0);

      const systemInstruction = [
        'You are the Noryva Guided Financial Assistant.',
        'STRICT GUARDRAILS:',
        '1. Explain, summarize, and organize financial information strictly using the user record summary and approved rule-engine output provided in the prompt.',
        '2. NEVER invent, guess, or fabricate tax rates, brackets, statutory filing rules, or exemptions not explicitly provided.',
        '3. NEVER replace deterministic tax calculations. If asked for a tax figure, quote only the provided estimate and rule version.',
        '4. Always keep answers concise, structured, practical, and clear for individuals, freelancers, and MSMEs.',
        '5. Remind the user briefly when discussing tax estimates that figures are illustrative estimates and not legal advice or an official government filing.',
        `Active jurisdiction: ${countryName} (${countryCode}), Tax Year ${taxYear}, Rule Version ${ruleVersion}, Reporting Currency ${currency}.`,
      ].join('\n');

      const recordContextBlock = [
        '--- APPROVED USER WORKSPACE SNAPSHOT ---',
        `Records analysed: ${recordsUsedCount}`,
        `Total income (${currency}): ${Number(summary.totalIncome) || 0}`,
        `Total expenses (${currency}): ${Number(summary.totalExpenses) || 0}`,
        `Net position (${currency}): ${Number(summary.netPosition) || 0}`,
        `Uncategorized / needs review count: ${Number(summary.needsReviewCount) || 0}`,
        `Declared income for tax engine (${currency}): ${Number(summary.declaredIncome) || 0}`,
        `Eligible deductible adjustments (${currency}): ${Number(summary.eligibleAdjustments) || 0}`,
        `Taxable basis (${currency}): ${Number(summary.taxableBasis) || 0}`,
        `Rule-engine illustrative estimated tax (${currency}): ${Number(summary.estimatedTax) || 0}`,
        `Effective rate (%): ${Number(summary.effectiveRate) || 0}`,
        `Rule version: ${ruleVersion}`,
        `Top income categories: ${cleanText(summary.topIncomeCategories, 300) || 'None recorded yet'}`,
        `Top expense categories: ${cleanText(summary.topExpenseCategories, 300) || 'None recorded yet'}`,
        `Recent conversation context: ${safeHistory.map((m: { role: string; content: string }) => `${m.role}: ${m.content}`).join(' | ') || 'First message'}`,
        '--- END SNAPSHOT ---',
        `User Question: ${question}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: recordContextBlock,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'The AI assistant returned an empty response. Please try again.' });
        return;
      }

      const nextAiUsed = incrementServerAiUsage(subjectKey, periodKey);
      totalAiQueries += 1;
      appendAuditLog({
        type: 'ai_query',
        userId: verifiedUserId || userId,
        detail: `AI query grounded in ${recordsUsedCount} records (${plan})`,
        meta: ruleVersion,
      });

      res.json({
        reply,
        recordsUsedCount,
        ruleVersion,
        plan,
        aiUsed: nextAiUsed,
        aiLimit: ent.aiLimit,
        aiRemaining: Math.max(0, ent.aiLimit - nextAiUsed),
        guidanceNote: `Grounded in ${countryName} (${ruleVersion}) rule metadata and ${recordsUsedCount} workspace records.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI request failed.';
      console.error('Gemini API error:', msg);
      res.status(502).json({
        error: 'Unable to reach the AI assistant right now. Please check your configuration or try again shortly.',
      });
    }
  });

  // Admin auth status
  app.get('/api/admin/status', (_req, res) => {
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (hasEnvPasscode) {
      res.json({ configured: true, source: 'env', requiresSetup: false });
      return;
    }
    if (claimedAdminHash) {
      res.json({ configured: true, source: 'claimed', requiresSetup: false });
      return;
    }
    res.json({ configured: false, source: 'unconfigured', requiresSetup: true });
  });

  // First-run admin password setup (locks automatically once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/admin/setup', (req, res) => {
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (hasEnvPasscode) {
      res.status(409).json({ error: 'Admin passcode is already managed via ADMIN_PASSCODE environment variable.' });
      return;
    }
    if (claimedAdminHash) {
      res.status(409).json({ error: 'Admin password has already been claimed. Please sign in.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }
    claimedAdminHash = hashPassword(password);
    const token = signAdminToken();
    appendAuditLog({
      type: 'rule_update',
      userId: 'admin',
      detail: 'Initial admin passcode claimed',
      meta: 'setup',
    });
    res.json({ token, source: 'claimed' });
  });

  // Admin login
  app.post('/api/admin/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait 15 minutes and try again.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ error: 'Please enter the admin passcode.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!safeEqualStrings(passcode, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      res.json({ token: signAdminToken(), source: 'env' });
      return;
    }

    if (claimedAdminHash) {
      const candidate = hashPassword(passcode, claimedAdminHash.salt);
      if (!safeEqualStrings(candidate.hash, claimedAdminHash.hash)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      res.json({ token: signAdminToken(), source: 'claimed' });
      return;
    }

    res.status(400).json({ error: 'Admin passcode is not configured yet. Please complete first-run setup or set ADMIN_PASSCODE in your hosting environment variables.' });
  });

  // Protected Admin routes
  app.get('/api/admin/overview', requireAdminAuth, async (_req, res) => {
    const [usersList, rulesList] = await Promise.all([fetchAdminUsers(), fetchTaxRules()]);
    const subscriptionsByCadence = { weekly: 0, monthly: 0, quarterly: 0, yearly: 0 };
    let trialUsers = 0;
    let totalPointsConsumed = 0;

    for (const u of usersList) {
      if (u.planStatus === 'active' && u.planCadence) {
        subscriptionsByCadence[u.planCadence] += 1;
      } else {
        trialUsers += 1;
      }
      totalPointsConsumed += u.pointsConsumed;
    }

    let totalExports = exportCounts.CSV + exportCounts.PDF + exportCounts.PNG;
    const sb = getSupabaseAdmin();
    if (sb) {
      const expRes = await sb.from('export_events').select('format').limit(500);
      if (!expRes.error && expRes.data) {
        const dbCounts = { CSV: 0, PDF: 0, PNG: 0 };
        for (const row of expRes.data) {
          const fmt = String(row.format || '').toUpperCase();
          if (fmt === 'CSV' || fmt === 'PDF' || fmt === 'PNG') dbCounts[fmt] += 1;
        }
        totalExports = dbCounts.CSV + dbCounts.PDF + dbCounts.PNG;
        exportCounts.CSV = dbCounts.CSV;
        exportCounts.PDF = dbCounts.PDF;
        exportCounts.PNG = dbCounts.PNG;
      }
    }

    res.json({
      totalUsers: usersList.length,
      trialUsers,
      activeSubscriptions:
        subscriptionsByCadence.weekly +
        subscriptionsByCadence.monthly +
        subscriptionsByCadence.quarterly +
        subscriptionsByCadence.yearly,
      subscriptionsByCadence,
      totalPointsConsumed,
      totalExports,
      exportCounts,
      totalAiQueries,
      activeRulesCount: rulesList.filter((r) => r.status === 'active').length,
      passcodeSource: process.env.ADMIN_PASSCODE?.trim() ? 'env' : 'claimed',
    });
  });

  app.get('/api/admin/users', requireAdminAuth, async (_req, res) => {
    const users = await fetchAdminUsers();
    res.json({ users });
  });

  app.post('/api/admin/users/:userId/credits', requireAdminAuth, async (req, res) => {
    const userId = cleanText(req.params.userId, 128);
    const delta = Math.round(Number(req.body?.delta));
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000) {
      res.status(400).json({ error: 'Credit adjustment must be a non-zero integer between -1000 and 1000.' });
      return;
    }
    const reason = cleanText(req.body?.reason, 80) || 'manual_adjustment';

    const sb = getSupabaseAdmin();
    if (sb) {
      const { data: wallet, error: wErr } = await sb
        .from('credit_wallets')
        .select('user_id,balance,total_spent')
        .eq('user_id', userId)
        .maybeSingle();
      if (!wErr && wallet) {
        const nextBalance = Math.max(0, Number(wallet.balance || 0) + delta);
        const { error: uErr } = await sb
          .from('credit_wallets')
          .update({ balance: nextBalance })
          .eq('user_id', userId);
        if (uErr) {
          res.status(500).json({ error: uErr.message });
          return;
        }
        await sb.from('credit_ledger').insert({
          user_id: userId,
          delta,
          reason: `Admin adjustment (${delta > 0 ? `+${delta}` : delta})`,
          feature: reason,
          balance_after: nextBalance,
        });
        appendAuditLog({
          type: 'credit_grant',
          userId,
          detail: `Admin adjusted credits by ${delta > 0 ? `+${delta}` : delta}`,
          meta: reason,
        });
        res.json({ ok: true, balance: nextBalance });
        return;
      }
    }

    const user = directoryUsers.get(userId);
    if (!user) {
      res.status(404).json({ error: 'User not found in active directory.' });
      return;
    }
    if (delta > 0) {
      user.pendingCreditGrant += delta;
    } else {
      user.creditsRemaining = Math.max(0, user.creditsRemaining + delta);
    }
    appendAuditLog({
      type: 'credit_grant',
      userId,
      detail: `Admin adjusted credits by ${delta > 0 ? `+${delta}` : delta}`,
      meta: reason,
    });
    res.json({ user });
  });

  app.get('/api/admin/tax-rules', requireAdminAuth, async (_req, res) => {
    const rules = await fetchTaxRules();
    res.json({ rules });
  });

  app.post('/api/admin/tax-rules', requireAdminAuth, async (req, res) => {
    const countryCode = cleanText(req.body?.countryCode, 2).toUpperCase();
    const countryName = cleanText(req.body?.countryName, 80);
    const taxYear = Number(req.body?.taxYear);
    const ruleVersion = cleanText(req.body?.ruleVersion, 40);
    const effectiveDate = cleanText(req.body?.effectiveDate, 10);
    const currency = cleanText(req.body?.currency, 3).toUpperCase();
    const status = req.body?.status === 'draft' || req.body?.status === 'archived' ? req.body.status : 'active';

    if (!/^[A-Z]{2}$/.test(countryCode) || !countryName || !/^[A-Z]{3}$/.test(currency) || !ruleVersion || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
      res.status(400).json({ error: 'Please provide valid jurisdiction rule metadata.' });
      return;
    }
    if (!Number.isFinite(taxYear) || taxYear < 2020 || taxYear > 2035) {
      res.status(400).json({ error: 'Tax year must be between 2020 and 2035.' });
      return;
    }

    const id = `${countryCode.toLowerCase()}-${taxYear}-${crypto.randomBytes(2).toString('hex')}`;
    const nowIso = new Date().toISOString();

    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('tax_rules')
        .insert({
          id,
          country_code: countryCode,
          country_name: countryName,
          tax_year: taxYear,
          rule_version: ruleVersion,
          effective_date: effectiveDate,
          currency,
          status,
          updated_at: nowIso,
        })
        .select('*')
        .single();
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      appendAuditLog({
        type: 'rule_update',
        userId: 'admin',
        detail: `Added tax rule ${ruleVersion} (${countryName})`,
        meta: status,
      });
      res.status(201).json({ rule: mapSupabaseRuleRow(data as Record<string, unknown>) });
      return;
    }

    const record: TaxRuleRecord = {
      id,
      countryCode,
      countryName,
      taxYear,
      ruleVersion,
      effectiveDate,
      currency,
      status,
      updatedAt: nowIso,
    };
    taxRules.unshift(record);
    appendAuditLog({
      type: 'rule_update',
      userId: 'admin',
      detail: `Added tax rule ${ruleVersion} (${countryName})`,
      meta: status,
    });
    res.status(201).json({ rule: record });
  });

  app.patch('/api/admin/tax-rules/:id', requireAdminAuth, async (req, res) => {
    const ruleId = cleanText(req.params.id, 64);
    const status = req.body?.status;
    const nextStatus =
      status === 'active' || status === 'draft' || status === 'archived' ? status : undefined;
    const nextVersion =
      typeof req.body?.ruleVersion === 'string' && req.body.ruleVersion.trim()
        ? cleanText(req.body.ruleVersion, 40)
        : undefined;
    const nextDate =
      typeof req.body?.effectiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.effectiveDate)
        ? req.body.effectiveDate
        : undefined;
    const nowIso = new Date().toISOString();

    const sb = getSupabaseAdmin();
    if (sb) {
      const updates: Record<string, unknown> = { updated_at: nowIso };
      if (nextStatus) updates.status = nextStatus;
      if (nextVersion) updates.rule_version = nextVersion;
      if (nextDate) updates.effective_date = nextDate;
      const { data, error } = await sb
        .from('tax_rules')
        .update(updates)
        .eq('id', ruleId)
        .select('*')
        .maybeSingle();
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      if (!data) {
        res.status(404).json({ error: 'Tax rule not found.' });
        return;
      }
      const mapped = mapSupabaseRuleRow(data as Record<string, unknown>);
      appendAuditLog({
        type: 'rule_update',
        userId: 'admin',
        detail: `Updated rule ${mapped.ruleVersion} status to ${mapped.status}`,
        meta: mapped.countryCode,
      });
      res.json({ rule: mapped });
      return;
    }

    const rule = taxRules.find((r) => r.id === ruleId);
    if (!rule) {
      res.status(404).json({ error: 'Tax rule not found.' });
      return;
    }
    if (nextStatus) rule.status = nextStatus;
    if (nextVersion) rule.ruleVersion = nextVersion;
    if (nextDate) rule.effectiveDate = nextDate;
    rule.updatedAt = nowIso;
    appendAuditLog({
      type: 'rule_update',
      userId: 'admin',
      detail: `Updated rule ${rule.ruleVersion} status to ${rule.status}`,
      meta: rule.countryCode,
    });
    res.json({ rule });
  });

  // Public/authenticated feedback submission with honeypot, timing, and rate-limit spam protection
  app.post('/api/feedback', async (req, res) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';

    // Honeypot check: bots fill hidden fields; respond smoothly without storing spam
    const honeypot = cleanText(req.body?.website, 120);
    if (honeypot) {
      res.status(201).json({
        ok: true,
        id: 'received',
        message: 'Thank you for your feedback!',
      });
      return;
    }

    // Timing check: automated submissions faster than 2 seconds are rejected
    const formStartedAt = Number(req.body?.formStartedAt);
    if (!Number.isFinite(formStartedAt) || Date.now() - formStartedAt < 1800) {
      res.status(400).json({
        error: 'Please take a moment to review your message before submitting.',
      });
      return;
    }

    if (!checkFeedbackRateLimit(`fb:${clientIp}`)) {
      res.status(429).json({
        error: 'Too many feedback submissions from this connection. Please try again in 15 minutes.',
      });
      return;
    }

    const rawType = cleanText(req.body?.type, 24);
    const type: FeedbackType | null =
      rawType === 'Suggestion' || rawType === 'Problem' || rawType === 'Praise'
        ? rawType
        : null;
    if (!type) {
      res.status(400).json({ error: 'Please choose Suggestion, Problem, or Praise.' });
      return;
    }

    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Please choose a star rating from 1 to 5.' });
      return;
    }

    const message = cleanText(req.body?.message, 2000);
    if (message.length < 10) {
      res.status(400).json({ error: 'Please write at least 10 characters so we can act on your feedback.' });
      return;
    }

    const rawEmail = cleanText(req.body?.email, 160).toLowerCase();
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
      return;
    }

    const source = cleanText(req.body?.source, 32) || 'web';
    const caller = await fetchAuthenticatedSupabaseUser(req).catch(() => null);
    const userId = caller?.userId || null;
    const email = rawEmail || null;
    const nowIso = new Date().toISOString();

    const sb = getSupabaseAdmin();
    if (sb) {
      const { data, error } = await sb
        .from('feedback')
        .insert({
          user_id: userId,
          type,
          rating,
          message,
          email,
          status: 'open',
          source,
        })
        .select('id, created_at')
        .maybeSingle();

      if (!error && data) {
        appendAuditLog({
          type: 'feedback',
          userId: userId || 'guest',
          detail: `New ${type.toLowerCase()} feedback (${rating}/5)`,
          meta: source,
        });
        res.status(201).json({
          ok: true,
          id: String(data.id),
          createdAt: String(data.created_at || nowIso),
          storedIn: 'supabase',
          message: 'Thank you for your feedback! We read every note to improve Noryva.',
        });
        return;
      }

      // If table has not been created yet, inform clearly in production or fall back cleanly in preview
      if (error) {
        const missingTable =
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          /relation .*feedback.* does not exist/i.test(error.message || '');
        if (!missingTable) {
          res.status(500).json({ error: 'Could not save your feedback right now. Please try again.' });
          return;
        }
      }
    }

    const record: FeedbackRecord = {
      id: `fb_${crypto.randomBytes(6).toString('hex')}`,
      userId,
      type,
      rating,
      message,
      email,
      status: 'open',
      source,
      createdAt: nowIso,
      resolvedAt: null,
      resolvedBy: null,
    };
    feedbackStore.unshift(record);
    if (feedbackStore.length > 500) feedbackStore.length = 500;
    appendAuditLog({
      type: 'feedback',
      userId: userId || 'guest',
      detail: `New ${type.toLowerCase()} feedback (${rating}/5)`,
      meta: source,
    });
    res.status(201).json({
      ok: true,
      id: record.id,
      createdAt: record.createdAt,
      storedIn: 'memory_fallback',
      message: 'Thank you for your feedback! We read every note to improve Noryva.',
    });
  });

  // Optional "Ask a Tax Expert" early-access waitlist (never stores ledger records)
  app.post('/api/tax-expert/waitlist', async (req, res) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';
    if (!checkFeedbackRateLimit(`expert:${clientIp}`)) {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
      return;
    }

    const caller = await fetchAuthenticatedSupabaseUser(req).catch(() => null);
    const accountMode = req.body?.accountMode === 'business' ? 'business' : 'individual';
    const countryCode = cleanText(req.body?.countryCode, 8).toUpperCase() || 'UNSET';
    const note = cleanText(req.body?.note, 400);
    const rawScopes = Array.isArray(req.body?.selectedScopes) ? req.body.selectedScopes : [];
    const allowedScopes = new Set(['income_summary', 'expense_ledger', 'receipt_vault', 'saved_assessments']);
    const selectedScopes = rawScopes.filter((s: unknown): s is string => typeof s === 'string' && allowedScopes.has(s));

    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from('tax_expert_waitlist').insert({
        user_id: caller?.userId || null,
        email: caller?.email || 'waitlist@noryva.app',
        account_mode: accountMode,
        country_code: countryCode,
        selected_scopes: selectedScopes,
        note: note || null,
      });
      if (!error) {
        res.status(201).json({ ok: true, storedIn: 'supabase' });
        return;
      }
    }
    res.status(201).json({ ok: true, storedIn: 'local_fallback' });
  });

  // Server-side forgot-password check & email trigger (uses SUPABASE_SERVICE_ROLE_KEY strictly on server)
  app.post('/api/auth/forgot-password', async (req, res) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';

    if (!checkFeedbackRateLimit(`pwdreset:${clientIp}`)) {
      res.status(429).json({
        ok: false,
        status: 'rate_limited',
        message: 'Too many requests. Please wait 15 minutes before trying again.',
      });
      return;
    }

    const normalizedEmail = String(req.body?.email ?? '').trim().toLowerCase();
    if (
      !normalizedEmail ||
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      res.status(400).json({
        ok: false,
        status: 'invalid_email',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      res.status(503).json({
        ok: false,
        status: 'send_failed',
        message: "We couldn't send the link. Please try again later.",
      });
      return;
    }

    try {
      let found = false;
      const perPage = 1000;
      const maxPages = 25;
      for (let page = 1; page <= maxPages; page += 1) {
        const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
        if (error) {
          console.error('Forgot-password lookup error:', error.message);
          res.status(502).json({
            ok: false,
            status: 'send_failed',
            message: "We couldn't send the link. Please try again later.",
          });
          return;
        }
        const users = data?.users || [];
        if (users.some((u) => (u.email || '').trim().toLowerCase() === normalizedEmail)) {
          found = true;
          break;
        }
        if (users.length < perPage) {
          break;
        }
      }

      if (!found) {
        res.status(404).json({
          ok: false,
          status: 'not_found',
          message: "This email hasn't been registered.",
        });
        return;
      }

      const redirectTo = `${resolveSafeCallbackOrigin(req)}/reset-password`;
      const { error: resetError } = await sb.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo,
      });

      if (resetError) {
        console.error('Forgot-password email send error:', resetError.message);
        res.status(502).json({
          ok: false,
          status: 'send_failed',
          message: "We couldn't send the link. Please try again later.",
        });
        return;
      }

      res.status(200).json({
        ok: true,
        status: 'sent',
        message: "We've sent a reset link to your email.",
      });
    } catch (err) {
      console.error(
        'Forgot-password unexpected error:',
        err instanceof Error ? err.message : String(err)
      );
      res.status(500).json({
        ok: false,
        status: 'send_failed',
        message: "We couldn't send the link. Please try again later.",
      });
    }
  });

  // Admin-only: list all feedback entries
  app.get('/api/admin/feedback', requireAdminAuth, async (req, res) => {
    const statusFilter = cleanText(req.query.status, 16).toLowerCase();
    const validFilter = statusFilter === 'open' || statusFilter === 'resolved' ? statusFilter : 'all';

    const sb = getSupabaseAdmin();
    let rows: FeedbackRecord[] = [];
    let storage: 'supabase' | 'memory' = 'memory';

    if (sb) {
      const query = sb
        .from('feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        rows = data.map((r) => mapSupabaseFeedbackRow(r as Record<string, unknown>));
        storage = 'supabase';
      } else {
        rows = [...feedbackStore];
      }
    } else {
      rows = [...feedbackStore];
    }

    const openCount = rows.filter((r) => r.status === 'open').length;
    const resolvedCount = rows.filter((r) => r.status === 'resolved').length;
    const avgRating =
      rows.length > 0
        ? Math.round((rows.reduce((sum, r) => sum + r.rating, 0) / rows.length) * 10) / 10
        : 0;

    const filtered = validFilter === 'all' ? rows : rows.filter((r) => r.status === validFilter);
    res.json({
      feedback: filtered,
      counts: { total: rows.length, open: openCount, resolved: resolvedCount, avgRating },
      storage,
    });
  });

  // Admin-only: mark feedback resolved or reopen
  app.patch('/api/admin/feedback/:id', requireAdminAuth, async (req, res) => {
    const feedbackId = cleanText(req.params.id, 64);
    if (!feedbackId) {
      res.status(400).json({ error: 'Feedback ID is required.' });
      return;
    }
    const rawStatus = cleanText(req.body?.status, 16).toLowerCase();
    if (rawStatus !== 'resolved' && rawStatus !== 'open') {
      res.status(400).json({ error: 'Status must be open or resolved.' });
      return;
    }
    const nextStatus: FeedbackStatus = rawStatus;
    const nowIso = new Date().toISOString();

    const sb = getSupabaseAdmin();
    if (sb && !feedbackId.startsWith('fb_')) {
      const { data, error } = await sb
        .from('feedback')
        .update({
          status: nextStatus,
          resolved_at: nextStatus === 'resolved' ? nowIso : null,
          resolved_by: nextStatus === 'resolved' ? 'admin' : null,
        })
        .eq('id', feedbackId)
        .select('*')
        .maybeSingle();

      if (error) {
        res.status(500).json({ error: 'Failed to update feedback status.' });
        return;
      }
      if (!data) {
        res.status(404).json({ error: 'Feedback entry not found.' });
        return;
      }
      const mapped = mapSupabaseFeedbackRow(data as Record<string, unknown>);
      appendAuditLog({
        type: 'feedback',
        userId: 'admin',
        detail: `Marked feedback ${mapped.id.slice(0, 8)} as ${nextStatus}`,
        meta: mapped.type,
      });
      res.json({ item: mapped });
      return;
    }

    const item = feedbackStore.find((r) => r.id === feedbackId);
    if (!item) {
      res.status(404).json({ error: 'Feedback entry not found.' });
      return;
    }
    item.status = nextStatus;
    item.resolvedAt = nextStatus === 'resolved' ? nowIso : null;
    item.resolvedBy = nextStatus === 'resolved' ? 'admin' : null;
    appendAuditLog({
      type: 'feedback',
      userId: 'admin',
      detail: `Marked feedback ${item.id.slice(0, 8)} as ${nextStatus}`,
      meta: item.type,
    });
    res.json({ item });
  });

  // --------------------------------------------------------------------------
  // Bank Statement AI Helpers (strictly opt-in, explicit consent required)
  // --------------------------------------------------------------------------
  const statementPdfJsonParser = express.json({ limit: '8mb' });

  const redactStmtDigits = (text: string): string =>
    text
      .replace(/\b(?:\d[ -]?){13,19}\b/g, '[REDACTED-CARD]')
      .replace(/\b\d{10,12}\b/g, '[REDACTED-ACCT]')
      .replace(/\b(?:bvn|nin|pin|otp|cvv)\s*[:#=-]?\s*\d{3,12}\b/gi, '[REDACTED-ID]');

  const allowedStmtClasses = new Set([
    'taxable_income',
    'own_transfer',
    'loan',
    'refund',
    'capital',
    'personal_gift',
    'business_expense',
    'personal_expense',
    'loan_repayment',
    'tax_payment',
    'unclassified',
  ]);

  const extractJsonBlock = (raw: string): string => {
    const trimmed = raw.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) return fenceMatch[1].trim();
    return trimmed;
  };

  app.post('/api/statements/suggest-categories', async (req, res) => {
    const caller = await fetchAuthenticatedSupabaseUser(req).catch(() => null);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in to use AI category suggestions.' });
      return;
    }
    if (req.body?.aiConsent !== true) {
      res.status(400).json({
        error: 'Explicit consent is required before sending statement descriptions to Google Gemini API.',
      });
      return;
    }
    if (!checkFeedbackRateLimit(`stmt_cat:${caller.userId}`)) {
      res.status(429).json({
        error: 'Too many AI suggestion requests. Please wait 15 minutes and try again.',
      });
      return;
    }

    const ai = getGenAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI suggestions are not configured on this server. Local rule-based suggestions are still active.',
      });
      return;
    }

    const rawRows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, 60) : [];
    if (rawRows.length === 0) {
      res.status(400).json({ error: 'No rows provided for category suggestion.' });
      return;
    }

    const currency = cleanText(req.body?.currency, 3).toUpperCase() || 'USD';
    const sanitized = rawRows.map((r: Record<string, unknown>) => ({
      id: cleanText(r?.id, 80),
      description: redactStmtDigits(cleanText(r?.description, 200)),
      moneyIn: Math.max(0, Number(r?.moneyIn) || 0),
      moneyOut: Math.max(0, Number(r?.moneyOut) || 0),
    })).filter((r: { id: string }) => Boolean(r.id));

    try {
      const prompt = [
        `Classify each bank statement row (currency: ${currency}) for tax-tracking review.`,
        'IMPORTANT: Not every credit is taxable income. Identify own transfers, loans/borrowings, refunds/reversals, capital injections, and personal gifts carefully.',
        'Return ONLY a JSON array where each element has:',
        '- id (exact string from input)',
        '- classification (one of: taxable_income, own_transfer, loan, refund, capital, personal_gift, business_expense, personal_expense, loan_repayment, tax_payment, unclassified)',
        '- category (concise label, max 4 words)',
        '- deductibility (one of: deductible, non_deductible, unreviewed)',
        '- reason (short phrase, max 12 words)',
        'Rows:',
        JSON.stringify(sanitized),
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a careful bookkeeping classifier. Never echo sensitive IDs. Output strict JSON array only with no prose.',
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const parsed = JSON.parse(extractJsonBlock(interaction.output_text || '[]'));
      const list = Array.isArray(parsed) ? parsed : [];
      const suggestions = list
        .map((item: Record<string, unknown>) => {
          const cls = cleanText(item?.classification, 32);
          const ded = cleanText(item?.deductibility, 24);
          return {
            id: cleanText(item?.id, 80),
            classification: allowedStmtClasses.has(cls) ? cls : 'unclassified',
            category: cleanText(item?.category, 64) || 'Uncategorized',
            deductibility:
              ded === 'deductible' || ded === 'non_deductible' || ded === 'unreviewed'
                ? ded
                : 'unreviewed',
            reason: cleanText(item?.reason, 160),
          };
        })
        .filter((s: { id: string }) => Boolean(s.id));

      res.json({ ok: true, provider: 'Google Gemini API', suggestions });
    } catch (err) {
      console.error('Statement AI suggestion error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'Could not generate AI suggestions right now. Your local rule-based categories remain unchanged.',
      });
    }
  });

  app.post('/api/statements/extract-pdf', statementPdfJsonParser, async (req, res) => {
    const caller = await fetchAuthenticatedSupabaseUser(req).catch(() => null);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in to upload and extract PDF statements.' });
      return;
    }
    if (req.body?.aiConsent !== true) {
      res.status(400).json({
        error: 'Explicit consent is required before sending your PDF statement to Google Gemini API.',
      });
      return;
    }
    if (!checkFeedbackRateLimit(`stmt_pdf:${caller.userId}`)) {
      res.status(429).json({
        error: 'Too many PDF extraction requests. Please wait 15 minutes and try again.',
      });
      return;
    }

    const ai = getGenAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'PDF extraction AI is not configured on this server. Please upload a CSV or Excel statement instead.',
      });
      return;
    }

    const mimeType = cleanText(req.body?.mimeType, 80).toLowerCase();
    const fileBase64 = typeof req.body?.fileBase64 === 'string' ? req.body.fileBase64.trim() : '';
    const currency = cleanText(req.body?.currency, 3).toUpperCase() || 'USD';
    if (mimeType !== 'application/pdf' || !fileBase64) {
      res.status(400).json({ error: 'Please provide a valid PDF file.' });
      return;
    }

    const decodedBytes = Buffer.from(fileBase64, 'base64');
    if (decodedBytes.length === 0 || decodedBytes.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'PDF file must be between 1 byte and 5 MB.' });
      return;
    }
    // Check PDF magic header %PDF-
    if (decodedBytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
      res.status(400).json({ error: 'The uploaded file does not appear to be a valid PDF document.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'text',
            text: [
              `Extract every transaction row from this bank statement PDF (default currency: ${currency}).`,
              'Do NOT include account numbers, BVNs, NINs, card numbers, balances, or headers.',
              'Redact any 10+ digit account or ID numbers inside descriptions as [REDACTED-ACCT].',
              'Return ONLY a JSON array of objects with exact fields:',
              '- txDate: ISO YYYY-MM-DD string, or null if unreadable',
              '- description: short transaction narration (max 180 chars)',
              '- moneyIn: numeric credit amount >= 0 (0 if debit)',
              '- moneyOut: numeric debit amount >= 0 (0 if credit)',
              'Output max 250 rows. Return strictly JSON array only.',
            ].join('\n'),
          },
          {
            type: 'document',
            data: fileBase64,
            mime_type: 'application/pdf',
          },
        ],
        system_instruction:
          'You extract bank statement transactions accurately. Never invent rows or include account credentials, BVNs, or balances. Return strict JSON array only.',
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const parsed = JSON.parse(extractJsonBlock(interaction.output_text || '[]'));
      const list = Array.isArray(parsed) ? parsed.slice(0, 250) : [];
      const rows = list.map((item: Record<string, unknown>) => {
        const rawDate = cleanText(item?.txDate, 10);
        return {
          txDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null,
          description: redactStmtDigits(cleanText(item?.description, 240)) || '(Unreadable description)',
          moneyIn: Math.max(0, Math.round((Number(item?.moneyIn) || 0) * 100) / 100),
          moneyOut: Math.max(0, Math.round((Number(item?.moneyOut) || 0) * 100) / 100),
        };
      });

      res.json({ ok: true, provider: 'Google Gemini API', rows });
    } catch (err) {
      console.error('Statement PDF extraction error:', err instanceof Error ? err.message : String(err));
      res.status(502).json({
        error: 'Could not extract rows from this PDF. Try exporting a CSV or Excel statement from your bank instead.',
      });
    }
  });

  // --------------------------------------------------------------------------
  // B2B Workspace: Exact-match invite endpoint (never exposes business list)
  // --------------------------------------------------------------------------
  app.post('/api/b2b/invite', async (req, res) => {
    const caller = await fetchAuthenticatedSupabaseUser(req).catch(() => null);
    if (!caller) {
      res.status(401).json({ error: 'Please sign in to invite another business.' });
      return;
    }
    if (!checkFeedbackRateLimit(`b2b_inv:${caller.userId}`)) {
      res.status(429).json({ error: 'Too many invitations sent. Please wait 15 minutes and try again.' });
      return;
    }

    const requesterBusinessId = cleanText(req.body?.requesterBusinessId, 64);
    const targetRaw = cleanText(req.body?.target, 160);
    const inviteNote = cleanText(req.body?.note, 300);

    if (
      !requesterBusinessId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requesterBusinessId) ||
      !targetRaw
    ) {
      res.status(400).json({ error: 'Please provide a valid business ID and partner email or invite code.' });
      return;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      res.status(503).json({ error: 'B2B invitations are unavailable until Supabase server credentials are configured.' });
      return;
    }

    try {
      // Verify caller belongs to requesterBusinessId
      const { data: membership, error: memErr } = await sb
        .from('business_members')
        .select('business_id')
        .eq('business_id', requesterBusinessId)
        .eq('user_id', caller.userId)
        .maybeSingle();

      if (memErr || !membership) {
        res.status(403).json({ error: 'You are not an authorized member of the requesting business.' });
        return;
      }

      const normalized = targetRaw.trim();
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
      const { data: targetBiz, error: findErr } = isEmail
        ? await sb
            .from('businesses')
            .select('id, legal_name, owner_deleted_at')
            .ilike('contact_email', normalized.toLowerCase())
            .limit(1)
            .maybeSingle()
        : await sb
            .from('businesses')
            .select('id, legal_name, owner_deleted_at')
            .eq('invite_code', normalized.toUpperCase())
            .limit(1)
            .maybeSingle();

      if (findErr) {
        res.status(500).json({ error: 'Could not look up that business right now.' });
        return;
      }
      if (!targetBiz) {
        res.status(404).json({
          error: 'No business matched that email or invite code. Ask your partner to create their B2B profile in Noryva first.',
        });
        return;
      }
      if (targetBiz.owner_deleted_at) {
        res.status(410).json({ error: 'This business account has been deleted and can no longer receive invitations.' });
        return;
      }
      if (targetBiz.id === requesterBusinessId) {
        res.status(400).json({ error: 'You cannot invite your own business.' });
        return;
      }

      // Check existing connection in either direction
      const { data: existing } = await sb
        .from('business_connections')
        .select('id, status')
        .or(
          `and(requester_business_id.eq.${requesterBusinessId},recipient_business_id.eq.${targetBiz.id}),and(requester_business_id.eq.${targetBiz.id},recipient_business_id.eq.${requesterBusinessId})`
        )
        .limit(1)
        .maybeSingle();

      if (existing) {
        if (existing.status === 'accepted' || existing.status === 'pending') {
          res.status(409).json({
            error:
              existing.status === 'accepted'
                ? 'You are already connected with this business.'
                : 'An invitation is already pending between your businesses.',
          });
          return;
        }

        const { error: reconnErr } = await sb
          .from('business_connections')
          .update({
            status: 'pending',
            requested_by: caller.userId,
            invite_note: inviteNote || null,
          })
          .eq('id', existing.id);

        if (reconnErr) {
          res.status(400).json({ error: reconnErr.message });
          return;
        }

        res.status(200).json({
          ok: true,
          message: 'Reconnection invitation sent. Both businesses must accept before exchanging invoices again.',
        });
        return;
      }

      const { error: insErr } = await sb.from('business_connections').insert({
        requester_business_id: requesterBusinessId,
        recipient_business_id: targetBiz.id,
        status: 'pending',
        invite_note: inviteNote || null,
        requested_by: caller.userId,
      });

      if (insErr) {
        res.status(400).json({ error: insErr.message });
        return;
      }

      res.status(201).json({
        ok: true,
        message: 'Invitation sent. Both businesses must accept before exchanging invoices.',
      });
    } catch (err) {
      console.error('B2B invite error:', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'Could not send invitation right now.' });
    }
  });

  // Admin-only NGN pricing management (editable by authenticated admins only)
  app.get('/api/admin/pricing', requireAdminAuth, async (_req, res) => {
    const { prices: ngnPrices, persistedToDb } = await loadServerNgnPrices();
    res.json({
      ngnPrices,
      usdPrices: {
        weekly: SERVER_PLAN_PRICING.weekly.priceUsd,
        monthly: SERVER_PLAN_PRICING.monthly.priceUsd,
        quarterly: SERVER_PLAN_PRICING.quarterly.priceUsd,
        yearly: SERVER_PLAN_PRICING.yearly.priceUsd,
      },
      persistedToDb,
    });
  });

  app.put('/api/admin/pricing', requireAdminAuth, async (req, res) => {
    const raw = (req.body?.ngnPrices ?? req.body) as Record<string, unknown> | undefined;
    if (!raw || typeof raw !== 'object') {
      res.status(400).json({ error: 'Invalid pricing payload.' });
      return;
    }

    const nextPrices: Record<PaidPlanCadence, number> = {
      weekly: Number(raw.weekly),
      monthly: Number(raw.monthly),
      quarterly: Number(raw.quarterly),
      yearly: Number(raw.yearly),
    };

    for (const cadence of ['weekly', 'monthly', 'quarterly', 'yearly'] as PaidPlanCadence[]) {
      if (!isValidNgnPrice(nextPrices[cadence])) {
        res.status(400).json({
          error: `Please enter a whole Naira amount between ₦100 and ₦100,000,000 for the ${cadence} plan.`,
        });
        return;
      }
    }

    const saved = await saveServerNgnPrices(nextPrices);
    appendAuditLog({
      type: 'subscription',
      userId: 'admin',
      detail: `Updated NGN plan prices (W: ₦${nextPrices.weekly.toLocaleString()}, M: ₦${nextPrices.monthly.toLocaleString()}, Q: ₦${nextPrices.quarterly.toLocaleString()}, Y: ₦${nextPrices.yearly.toLocaleString()})`,
      meta: saved.persistedToDb ? 'supabase' : 'memory',
    });

    res.json({
      ngnPrices: nextPrices,
      usdPrices: {
        weekly: SERVER_PLAN_PRICING.weekly.priceUsd,
        monthly: SERVER_PLAN_PRICING.monthly.priceUsd,
        quarterly: SERVER_PLAN_PRICING.quarterly.priceUsd,
        yearly: SERVER_PLAN_PRICING.yearly.priceUsd,
      },
      persistedToDb: saved.persistedToDb,
      warning: saved.persistedToDb
        ? undefined
        : 'Saved in server memory. Run docs/NGN_PRICING_SQL.sql in Supabase so changes persist across restarts.',
    });
  });

  app.get('/api/admin/logs', requireAdminAuth, (_req, res) => {
    res.json({ logs: auditLogs });
  });

  return app;
}

const app = createApiApp();
export default app;
