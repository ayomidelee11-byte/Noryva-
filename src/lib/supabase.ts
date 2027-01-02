import { createClient, type User } from '@supabase/supabase-js';
import type {
  AiConversationMessage,
  CalendarItem,
  CountryCode,
  CreditLedgerEntry,
  CreditWallet,
  CurrencyCode,
  ExpenseTransaction,
  ExportEvent,
  FilingStatus,
  IncomeTransaction,
  PlanCadence,
  SubscriptionRecord,
  TaxAssessment,
  TaxRuleMetadata,
  UserProfile,
  UserType,
} from '@/src/types';
import { PLAN_PRICING } from '@/src/types';
import { TAX_RULES } from '@/src/lib/taxEngine';

function normalizeSupabaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

export const SUPABASE_URL = normalizeSupabaseUrl(rawUrl);
export const SUPABASE_ANON_KEY = rawAnonKey.trim();
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export type AuthUser = User;

function assertSupabaseError(error: { message: string } | null, context: string): void {
  if (error) {
    console.error(`Supabase error (${context}):`, error.message);
    throw new Error(error.message);
  }
}

export async function testConnection(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { error } = await supabase.from('tax_rules').select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchTaxRulesFromSupabase(): Promise<TaxRuleMetadata[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('tax_rules')
    .select('*')
    .order('effective_date', { ascending: true });
  if (error || !data) return [];
  return data.map((r) => ({
    id: String(r.id),
    countryCode: String(r.country_code),
    countryName: String(r.country_name),
    taxYear: Number(r.tax_year) || 2026,
    ruleVersion: String(r.rule_version),
    effectiveDate: String(r.effective_date),
    currency: String(r.currency),
    status: (r.status as 'active' | 'draft' | 'archived') || 'active',
    updatedAt: String(r.updated_at || new Date().toISOString()),
  }));
}

/* -------------------------------------------------------------------------- */
/* Auth                                                                       */
/* -------------------------------------------------------------------------- */

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export class UnconfirmedEmailError extends Error {
  email: string;
  constructor(email: string, message: string) {
    super(message);
    this.name = 'UnconfirmedEmailError';
    this.email = email;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('email not confirmed') || lower.includes('confirm your email')) {
      throw new UnconfirmedEmailError(
        cleanEmail,
        'Your email is not confirmed yet. Enter the confirmation code sent to your inbox to activate your account.'
      );
    }
    if (lower.includes('invalid login credentials')) {
      throw new Error('Incorrect email or password. Please try again.');
    }
    throw new Error(error.message);
  }

  if (!data.user) throw new Error('No user session returned.');

  // Extra safety gate: block unconfirmed accounts even if an edge config returns a session
  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut();
    throw new UnconfirmedEmailError(
      cleanEmail,
      'Your email is not confirmed yet. Enter the confirmation code sent to your inbox to activate your account.'
    );
  }

  return data.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  prefs: {
    displayName?: string;
    countryCode: CountryCode;
    defaultCurrency: CurrencyCode;
    userType: UserType;
  }
): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
  const cleanEmail = email.trim();
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/login?confirmed=1`,
      data: {
        full_name: prefs.displayName?.trim() || cleanEmail.split('@')[0],
        country_code: prefs.countryCode,
        default_currency: prefs.defaultCurrency,
        user_type: prefs.userType,
      },
    },
  });
  assertSupabaseError(error, 'signUpWithEmail');

  const needsEmailConfirmation = Boolean(
    data.user && (!data.session || !data.user.email_confirmed_at)
  );

  // If Supabase ever auto-issued a session without email confirmation, clear it immediately
  if (data.session && data.user && !data.user.email_confirmed_at) {
    await supabase.auth.signOut();
  }

  return {
    user: data.user,
    needsEmailConfirmation,
  };
}

export async function verifyEmailOtpCode(email: string, code: string): Promise<void> {
  const cleanEmail = email.trim();
  const cleanToken = code.replace(/\s+/g, '').trim();
  if (!cleanToken || !/^\d{6,8}$/.test(cleanToken)) {
    throw new Error('Please enter the 6- to 8-digit confirmation code from your email.');
  }

  const { error } = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'signup',
  });

  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('expired')) {
      throw new Error('This confirmation code has expired. Click "Resend code" to receive a new one.');
    }
    if (lower.includes('invalid') || lower.includes('token') || lower.includes('otp')) {
      throw new Error('Wrong confirmation code. Double-check the digits in your email or click "Resend code".');
    }
    throw new Error(error.message);
  }

  // Always sign out right after confirmation so the user explicitly logs in on /login
  await supabase.auth.signOut();
}

export async function resendEmailOtpCode(email: string): Promise<void> {
  const cleanEmail = email.trim();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: {
      emailRedirectTo: `${window.location.origin}/login?confirmed=1`,
    },
  });
  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('rate') || lower.includes('seconds') || lower.includes('wait')) {
      throw new Error('Please wait a moment before requesting another confirmation code.');
    }
    throw new Error(error.message);
  }
}

export type PasswordResetRequestResult =
  | { status: 'sent'; message: string }
  | { status: 'not_found'; message: string }
  | { status: 'rate_limited'; message: string }
  | { status: 'invalid_email'; message: string }
  | { status: 'send_failed'; message: string };

export async function requestPasswordReset(email: string): Promise<PasswordResetRequestResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      status: 'invalid_email',
      message: 'Please enter a valid email address.',
    };
  }

  try {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.status === 'sent') {
      return {
        status: 'sent',
        message: "We've sent a reset link to your email.",
      };
    }
    if (res.status === 404 || data.status === 'not_found') {
      return {
        status: 'not_found',
        message: "This email hasn't been registered.",
      };
    }
    if (res.status === 429 || data.status === 'rate_limited') {
      return {
        status: 'rate_limited',
        message:
          typeof data.message === 'string' && data.message
            ? data.message
            : 'Too many requests. Please wait 15 minutes before trying again.',
      };
    }
    if (res.status === 400 || data.status === 'invalid_email') {
      return {
        status: 'invalid_email',
        message: 'Please enter a valid email address.',
      };
    }
    return {
      status: 'send_failed',
      message: "We couldn't send the link. Please try again later.",
    };
  } catch {
    return {
      status: 'send_failed',
      message: "We couldn't send the link. Please try again later.",
    };
  }
}

export async function updateRecoveredPassword(newPassword: string): Promise<void> {
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('expired') || lower.includes('session') || lower.includes('invalid')) {
      throw new Error('This password reset link has expired or was already used. Please request a new one.');
    }
    if (lower.includes('same password') || lower.includes('different from the old')) {
      throw new Error('Please choose a password that is different from your previous password.');
    }
    throw new Error(error.message);
  }
}

export const GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ||
  '625215577851-sjf1c09hht4m6q14hn1ee70o8glq3gvc.apps.googleusercontent.com';

export interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

export interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    ux_mode?: 'popup' | 'redirect';
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      type?: 'standard' | 'icon';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number | string;
    }
  ) => void;
  cancel: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

export function loadGoogleIdentityScript(): Promise<GoogleAccountsId> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Google Sign-In is only available in the browser.'));
      return;
    }
    if (window.google?.accounts?.id) {
      resolve(window.google.accounts.id);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    const onLoad = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google.accounts.id);
      } else {
        reject(new Error('Google Sign-In script loaded, but did not initialize properly.'));
      }
    };
    const onError = () => {
      reject(new Error('Unable to load Google Sign-In. Please check your connection and try again.'));
    };

    if (existing) {
      existing.addEventListener('load', onLoad, { once: true });
      existing.addEventListener('error', onError, { once: true });
      // Also poll briefly in case the script finished loading before the listener attached
      const start = Date.now();
      const poll = window.setInterval(() => {
        if (window.google?.accounts?.id) {
          window.clearInterval(poll);
          resolve(window.google.accounts.id);
        } else if (Date.now() - start > 10000) {
          window.clearInterval(poll);
          reject(new Error('Google Sign-In took too long to load. Please refresh and try again.'));
        }
      }, 150);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = onLoad;
    script.onerror = onError;
    document.head.appendChild(script);
  });
}

export async function generateGoogleNonce(): Promise<{ rawNonce: string; hashedNonce: string }> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const rawNonce = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawNonce));
  const hashedNonce = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return { rawNonce, hashedNonce };
}

export async function signInWithGoogleIdToken(
  idToken: string,
  rawNonce: string
): Promise<User> {
  if (!idToken) {
    throw new Error('Google did not return an ID token. Please try again.');
  }
  if (!rawNonce) {
    throw new Error('Missing security nonce for Google sign-in. Please refresh and try again.');
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
    nonce: rawNonce,
  });

  if (error) {
    const lower = error.message.toLowerCase();
    if (lower.includes('nonce')) {
      throw new Error('Google sign-in security check (nonce) failed. Please try clicking Continue with Google again.');
    }
    if (lower.includes('audience') || lower.includes('client id')) {
      throw new Error(
        'Google Client ID is not authorized in Supabase. Add it under Supabase → Authentication → Providers → Google.'
      );
    }
    throw new Error(error.message);
  }

  if (!data.user) {
    throw new Error('No Supabase user session returned from Google sign-in.');
  }

  return data.user;
}

export async function logOutUser(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) console.error('Supabase signOut warning:', error.message);
}

/* -------------------------------------------------------------------------- */
/* Profile, Wallet & Subscription                                             */
/* -------------------------------------------------------------------------- */

export async function ensureUserProvisioned(
  user: User,
  defaults?: { countryCode?: CountryCode; defaultCurrency?: CurrencyCode; userType?: UserType }
): Promise<{
  profile: UserProfile;
  wallet: CreditWallet;
  subscription: SubscriptionRecord | null;
}> {
  const { data: existingProfile, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  assertSupabaseError(profErr, 'get profile');

  let profile: UserProfile;
  if (existingProfile) {
    let row = existingProfile;
    if (!existingProfile.country_code && defaults?.countryCode) {
      const derivedCurrency =
        defaults.defaultCurrency || TAX_RULES[defaults.countryCode]?.currency || '';
      const { data: updatedRow, error: updErr } = await supabase
        .from('profiles')
        .update({
          country_code: defaults.countryCode,
          default_currency: derivedCurrency || null,
          user_type: defaults.userType || existingProfile.user_type || 'freelancer',
        })
        .eq('id', user.id)
        .is('country_code', null)
        .select('*')
        .maybeSingle();
      if (!updErr && updatedRow) {
        row = updatedRow;
      }
    }
    profile = {
      uid: row.id,
      email: row.email,
      displayName: row.display_name,
      photoURL: row.photo_url || undefined,
      countryCode: (row.country_code as CountryCode) || '',
      defaultCurrency: (row.default_currency as CurrencyCode) || '',
      userType: (row.user_type as UserType) || 'freelancer',
      filingStatus: (row.filing_status as FilingStatus) || 'sole_proprietor',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } else {
    // Fallback if trigger hasn't fired yet — leave country/currency unselected until chosen by user
    const countryCode: CountryCode | '' = defaults?.countryCode || '';
    const defaultCurrency: CurrencyCode | '' =
      defaults?.defaultCurrency || (countryCode ? TAX_RULES[countryCode]?.currency || '' : '');
    const userType: UserType = defaults?.userType || 'freelancer';
    const displayName = (
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'Noryva Member'
    ).slice(0, 120);

    const { data: inserted, error: insertErr } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        email: user.email || 'user@noryva.com',
        display_name: displayName,
        photo_url: (user.user_metadata?.avatar_url as string | undefined) || null,
        country_code: countryCode || null,
        default_currency: defaultCurrency || null,
        user_type: userType,
        filing_status: 'sole_proprietor',
      })
      .select('*')
      .single();

    assertSupabaseError(insertErr, 'create profile');
    profile = {
      uid: inserted.id,
      email: inserted.email,
      displayName: inserted.display_name,
      photoURL: inserted.photo_url || undefined,
      countryCode: (inserted.country_code as CountryCode) || '',
      defaultCurrency: (inserted.default_currency as CurrencyCode) || '',
      userType: inserted.user_type as UserType,
      filingStatus: inserted.filing_status as FilingStatus,
      createdAt: inserted.created_at,
      updatedAt: inserted.updated_at,
    };
  }

  const { data: existingWallet, error: walletErr } = await supabase
    .from('credit_wallets')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  assertSupabaseError(walletErr, 'get wallet');

  let wallet: CreditWallet;
  if (existingWallet) {
    wallet = {
      userId: existingWallet.user_id,
      balance: Number(existingWallet.balance) || 0,
      initialAllocation: Number(existingWallet.initial_allocation) || 60,
      totalSpent: Number(existingWallet.total_spent) || 0,
      updatedAt: existingWallet.updated_at,
    };
  } else {
    const { data: createdWallet, error: cwErr } = await supabase
      .from('credit_wallets')
      .upsert({
        user_id: user.id,
        balance: 60,
        initial_allocation: 60,
        total_spent: 0,
      })
      .select('*')
      .single();
    assertSupabaseError(cwErr, 'create wallet');
    await supabase.from('credit_ledger').insert({
      user_id: user.id,
      delta: 60,
      reason: 'Welcome 3 free tries (60 points allocation)',
      feature: 'trial_grant',
      balance_after: 60,
    });
    wallet = {
      userId: createdWallet.user_id,
      balance: Number(createdWallet.balance),
      initialAllocation: Number(createdWallet.initial_allocation),
      totalSpent: Number(createdWallet.total_spent),
      updatedAt: createdWallet.updated_at,
    };
  }

  const { data: existingSub, error: subErr } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  assertSupabaseError(subErr, 'get subscription');

  const subscription: SubscriptionRecord | null = existingSub
    ? {
        userId: existingSub.user_id,
        planCadence: existingSub.plan_cadence as PlanCadence,
        status: existingSub.status as 'active' | 'cancelled',
        amount: Number(existingSub.amount) || 0,
        currency: (existingSub.currency as CurrencyCode) || 'USD',
        startedAt: existingSub.started_at,
        renewalDate: existingSub.renewal_date,
        updatedAt: existingSub.updated_at,
      }
    : null;

  return { profile, wallet, subscription };
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<Pick<UserProfile, 'displayName' | 'countryCode' | 'defaultCurrency' | 'userType' | 'filingStatus'>>
): Promise<void> {
  const clean: Record<string, unknown> = {};
  if (patch.displayName !== undefined) clean.display_name = patch.displayName.trim().slice(0, 120);
  if (patch.countryCode !== undefined) clean.country_code = patch.countryCode;
  if (patch.defaultCurrency !== undefined) clean.default_currency = patch.defaultCurrency;
  if (patch.userType !== undefined) clean.user_type = patch.userType;
  if (patch.filingStatus !== undefined) clean.filing_status = patch.filingStatus;

  const { error } = await supabase.from('profiles').update(clean).eq('id', uid);
  assertSupabaseError(error, 'update profile');
}

/* -------------------------------------------------------------------------- */
/* Workspace Data Loading                                                     */
/* -------------------------------------------------------------------------- */

export async function loadWorkspaceData(uid: string): Promise<{
  income: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  calendarItems: CalendarItem[];
  creditLedger: CreditLedgerEntry[];
  taxAssessments: TaxAssessment[];
  aiMessages: AiConversationMessage[];
  exports: ExportEvent[];
}> {
  const [incRes, expRes, calRes, ledRes, taxRes, aiRes, exRes] = await Promise.all([
    supabase
      .from('income_transactions')
      .select('*')
      .eq('user_id', uid)
      .order('tx_date', { ascending: false })
      .limit(120),
    supabase
      .from('expense_transactions')
      .select('*')
      .eq('user_id', uid)
      .order('tx_date', { ascending: false })
      .limit(120),
    supabase
      .from('calendar_items')
      .select('*')
      .eq('user_id', uid)
      .order('due_date', { ascending: false })
      .limit(60),
    supabase
      .from('credit_ledger')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('tax_assessments')
      .select('*')
      .eq('user_id', uid)
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase
      .from('ai_conversations')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: true })
      .limit(50),
    supabase
      .from('export_events')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  assertSupabaseError(incRes.error, 'list income');
  assertSupabaseError(expRes.error, 'list expenses');
  assertSupabaseError(calRes.error, 'list calendar');
  assertSupabaseError(ledRes.error, 'list credit ledger');
  assertSupabaseError(taxRes.error, 'list tax assessments');
  assertSupabaseError(aiRes.error, 'list ai conversations');
  assertSupabaseError(exRes.error, 'list export events');

  return {
    income: (incRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      amount: Number(r.amount),
      currency: r.currency as CurrencyCode,
      date: r.tx_date,
      source: r.source,
      category: r.category,
      paymentMethod: r.payment_method,
      status: r.status,
      notes: r.notes || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    expenses: (expRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      amount: Number(r.amount),
      currency: r.currency as CurrencyCode,
      date: r.tx_date,
      vendor: r.vendor,
      category: r.category,
      paymentMethod: r.payment_method,
      deductibility: r.deductibility,
      status: r.status,
      receiptNote: r.receipt_note || undefined,
      notes: r.notes || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    calendarItems: (calRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      title: r.title,
      dueDate: r.due_date,
      countryCode: r.country_code as CountryCode,
      category: r.category,
      completed: Boolean(r.completed),
      notes: r.notes || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    creditLedger: (ledRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      delta: Number(r.delta),
      reason: r.reason,
      feature: r.feature,
      balanceAfter: Number(r.balance_after),
      createdAt: r.created_at,
    })),
    taxAssessments: (taxRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      countryCode: r.country_code as CountryCode,
      taxYear: Number(r.tax_year),
      ruleVersion: r.rule_version,
      filingStatus: r.filing_status as FilingStatus,
      currency: r.currency as CurrencyCode,
      declaredIncome: Number(r.declared_income),
      eligibleAdjustments: Number(r.eligible_adjustments),
      taxableBasis: Number(r.taxable_basis),
      estimatedTax: Number(r.estimated_tax),
      effectiveRate: Number(r.effective_rate),
      completeness: Number(r.completeness),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    aiMessages: (aiRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      role: r.role,
      content: r.content,
      recordsUsedCount: r.records_used_count ?? undefined,
      ruleVersion: r.rule_version ?? undefined,
      creditCharged: r.credit_charged ?? undefined,
      createdAt: r.created_at,
    })),
    exports: (exRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      format: r.format,
      scope: r.scope,
      recordCount: Number(r.record_count),
      createdAt: r.created_at,
    })),
  };
}

/* -------------------------------------------------------------------------- */
/* Income CRUD                                                                */
/* -------------------------------------------------------------------------- */

export async function addIncomeDoc(
  uid: string,
  payload: Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<IncomeTransaction> {
  const { data, error } = await supabase
    .from('income_transactions')
    .insert({
      user_id: uid,
      amount: Number(payload.amount),
      currency: payload.currency,
      tx_date: payload.date,
      source: payload.source.trim().slice(0, 140),
      category: payload.category.trim().slice(0, 64),
      payment_method: payload.paymentMethod.trim().slice(0, 64),
      status: payload.status,
      notes: payload.notes?.trim() ? payload.notes.trim().slice(0, 500) : null,
    })
    .select('*')
    .single();
  assertSupabaseError(error, 'add income');
  return {
    id: data.id,
    userId: data.user_id,
    amount: Number(data.amount),
    currency: data.currency as CurrencyCode,
    date: data.tx_date,
    source: data.source,
    category: data.category,
    paymentMethod: data.payment_method,
    status: data.status,
    notes: data.notes || undefined,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function updateIncomeDoc(
  uid: string,
  id: string,
  payload: Partial<Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const clean: Record<string, unknown> = {};
  if (payload.amount !== undefined) clean.amount = Number(payload.amount);
  if (payload.currency !== undefined) clean.currency = payload.currency;
  if (payload.date !== undefined) clean.tx_date = payload.date;
  if (payload.source !== undefined) clean.source = payload.source.trim().slice(0, 140);
  if (payload.category !== undefined) clean.category = payload.category.trim().slice(0, 64);
  if (payload.paymentMethod !== undefined) clean.payment_method = payload.paymentMethod.trim().slice(0, 64);
  if (payload.status !== undefined) clean.status = payload.status;
  if (payload.notes !== undefined) clean.notes = payload.notes.trim() ? payload.notes.trim().slice(0, 500) : null;

  const { error } = await supabase.from('income_transactions').update(clean).eq('id', id).eq('user_id', uid);
  assertSupabaseError(error, 'update income');
}

export async function deleteIncomeDoc(uid: string, id: string): Promise<void> {
  const { error } = await supabase.from('income_transactions').delete().eq('id', id).eq('user_id', uid);
  assertSupabaseError(error, 'delete income');
}

/* -------------------------------------------------------------------------- */
/* Expense CRUD                                                               */
/* -------------------------------------------------------------------------- */

export async function addExpenseDoc(
  uid: string,
  payload: Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<ExpenseTransaction> {
  const { data, error } = await supabase
    .from('expense_transactions')
    .insert({
      user_id: uid,
      amount: Number(payload.amount),
      currency: payload.currency,
      tx_date: payload.date,
      vendor: payload.vendor.trim().slice(0, 140),
      category: payload.category.trim().slice(0, 64),
      payment_method: payload.paymentMethod.trim().slice(0, 64),
      deductibility: payload.deductibility,
      status: payload.status,
      receipt_note: payload.receiptNote?.trim() ? payload.receiptNote.trim().slice(0, 200) : null,
      notes: payload.notes?.trim() ? payload.notes.trim().slice(0, 500) : null,
    })
    .select('*')
    .single();
  assertSupabaseError(error, 'add expense');
  return {
    id: data.id,
    userId: data.user_id,
    amount: Number(data.amount),
    currency: data.currency as CurrencyCode,
    date: data.tx_date,
    vendor: data.vendor,
    category: data.category,
    paymentMethod: data.payment_method,
    deductibility: data.deductibility,
    status: data.status,
    receiptNote: data.receipt_note || undefined,
    notes: data.notes || undefined,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function updateExpenseDoc(
  uid: string,
  id: string,
  payload: Partial<Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const clean: Record<string, unknown> = {};
  if (payload.amount !== undefined) clean.amount = Number(payload.amount);
  if (payload.currency !== undefined) clean.currency = payload.currency;
  if (payload.date !== undefined) clean.tx_date = payload.date;
  if (payload.vendor !== undefined) clean.vendor = payload.vendor.trim().slice(0, 140);
  if (payload.category !== undefined) clean.category = payload.category.trim().slice(0, 64);
  if (payload.paymentMethod !== undefined) clean.payment_method = payload.paymentMethod.trim().slice(0, 64);
  if (payload.deductibility !== undefined) clean.deductibility = payload.deductibility;
  if (payload.status !== undefined) clean.status = payload.status;
  if (payload.receiptNote !== undefined) clean.receipt_note = payload.receiptNote.trim() ? payload.receiptNote.trim().slice(0, 200) : null;
  if (payload.notes !== undefined) clean.notes = payload.notes.trim() ? payload.notes.trim().slice(0, 500) : null;

  const { error } = await supabase.from('expense_transactions').update(clean).eq('id', id).eq('user_id', uid);
  assertSupabaseError(error, 'update expense');
}

export async function deleteExpenseDoc(uid: string, id: string): Promise<void> {
  const { error } = await supabase.from('expense_transactions').delete().eq('id', id).eq('user_id', uid);
  assertSupabaseError(error, 'delete expense');
}

/* -------------------------------------------------------------------------- */
/* Tax Assessments                                                            */
/* -------------------------------------------------------------------------- */

export async function saveTaxAssessmentDoc(
  uid: string,
  payload: Omit<TaxAssessment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<TaxAssessment> {
  const { data, error } = await supabase
    .from('tax_assessments')
    .insert({
      user_id: uid,
      country_code: payload.countryCode,
      tax_year: payload.taxYear,
      rule_version: payload.ruleVersion,
      filing_status: payload.filingStatus,
      currency: payload.currency,
      declared_income: payload.declaredIncome,
      eligible_adjustments: payload.eligibleAdjustments,
      taxable_basis: payload.taxableBasis,
      estimated_tax: payload.estimatedTax,
      effective_rate: payload.effectiveRate,
      completeness: payload.completeness,
    })
    .select('*')
    .single();
  assertSupabaseError(error, 'save tax assessment');
  return {
    id: data.id,
    userId: data.user_id,
    countryCode: data.country_code as CountryCode,
    taxYear: Number(data.tax_year),
    ruleVersion: data.rule_version,
    filingStatus: data.filing_status as FilingStatus,
    currency: data.currency as CurrencyCode,
    declaredIncome: Number(data.declared_income),
    eligibleAdjustments: Number(data.eligible_adjustments),
    taxableBasis: Number(data.taxable_basis),
    estimatedTax: Number(data.estimated_tax),
    effectiveRate: Number(data.effective_rate),
    completeness: Number(data.completeness),
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

/* -------------------------------------------------------------------------- */
/* Calendar Items                                                             */
/* -------------------------------------------------------------------------- */

export async function addCalendarItemDoc(
  uid: string,
  payload: Omit<CalendarItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<CalendarItem> {
  const { data, error } = await supabase
    .from('calendar_items')
    .insert({
      user_id: uid,
      title: payload.title.trim().slice(0, 160),
      due_date: payload.dueDate,
      country_code: payload.countryCode,
      category: payload.category.trim().slice(0, 64),
      completed: Boolean(payload.completed),
      notes: payload.notes?.trim() ? payload.notes.trim().slice(0, 300) : null,
    })
    .select('*')
    .single();
  assertSupabaseError(error, 'add calendar item');
  return {
    id: data.id,
    userId: data.user_id,
    title: data.title,
    dueDate: data.due_date,
    countryCode: data.country_code as CountryCode,
    category: data.category,
    completed: Boolean(data.completed),
    notes: data.notes || undefined,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function toggleCalendarItemDoc(uid: string, id: string, completed: boolean): Promise<void> {
  const { error } = await supabase
    .from('calendar_items')
    .update({ completed })
    .eq('id', id)
    .eq('user_id', uid);
  assertSupabaseError(error, 'toggle calendar item');
}

export async function deleteCalendarItemDoc(uid: string, id: string): Promise<void> {
  const { error } = await supabase.from('calendar_items').delete().eq('id', id).eq('user_id', uid);
  assertSupabaseError(error, 'delete calendar item');
}

/* -------------------------------------------------------------------------- */
/* Credits, Subscriptions, AI Messages & Exports                              */
/* -------------------------------------------------------------------------- */

export async function spendCreditsDoc(
  uid: string,
  currentWallet: CreditWallet,
  amount: number,
  feature: CreditLedgerEntry['feature'],
  reason: string
): Promise<{ wallet: CreditWallet; entry: CreditLedgerEntry }> {
  const nextBalance = Math.max(0, currentWallet.balance - amount);
  const nextSpent = currentWallet.totalSpent + amount;

  const { error: wErr } = await supabase
    .from('credit_wallets')
    .update({ balance: nextBalance, total_spent: nextSpent })
    .eq('user_id', uid);
  assertSupabaseError(wErr, 'update credit wallet');

  const { data: entryData, error: lErr } = await supabase
    .from('credit_ledger')
    .insert({
      user_id: uid,
      delta: -amount,
      reason: reason.slice(0, 160),
      feature,
      balance_after: nextBalance,
    })
    .select('*')
    .single();
  assertSupabaseError(lErr, 'insert credit ledger');

  return {
    wallet: {
      ...currentWallet,
      balance: nextBalance,
      totalSpent: nextSpent,
      updatedAt: new Date().toISOString(),
    },
    entry: {
      id: entryData.id,
      userId: entryData.user_id,
      delta: Number(entryData.delta),
      reason: entryData.reason,
      feature: entryData.feature,
      balanceAfter: Number(entryData.balance_after),
      createdAt: entryData.created_at,
    },
  };
}

export async function saveAiMessageDoc(
  uid: string,
  payload: Omit<AiConversationMessage, 'id' | 'userId' | 'createdAt'>
): Promise<AiConversationMessage> {
  const { data, error } = await supabase
    .from('ai_conversations')
    .insert({
      user_id: uid,
      role: payload.role,
      content: payload.content.slice(0, 4000),
      records_used_count: payload.recordsUsedCount ?? null,
      rule_version: payload.ruleVersion ? payload.ruleVersion.slice(0, 40) : null,
      credit_charged: payload.creditCharged ?? null,
    })
    .select('*')
    .single();
  assertSupabaseError(error, 'save ai message');

  return {
    id: data.id,
    userId: data.user_id,
    role: data.role,
    content: data.content,
    recordsUsedCount: data.records_used_count ?? undefined,
    ruleVersion: data.rule_version ?? undefined,
    creditCharged: data.credit_charged ?? undefined,
    createdAt: data.created_at,
  };
}

export async function logExportEventDoc(
  uid: string,
  payload: { format: 'CSV' | 'PDF' | 'PNG'; scope: string; recordCount: number }
): Promise<ExportEvent> {
  const { data, error } = await supabase
    .from('export_events')
    .insert({
      user_id: uid,
      format: payload.format,
      scope: payload.scope.slice(0, 80),
      record_count: payload.recordCount,
    })
    .select('*')
    .single();
  assertSupabaseError(error, 'log export event');

  return {
    id: data.id,
    userId: data.user_id,
    format: data.format,
    scope: data.scope,
    recordCount: Number(data.record_count),
    createdAt: data.created_at,
  };
}

/* -------------------------------------------------------------------------- */
/* Sample Starter Data Seeder (Uses Selected Country & Currency Only)         */
/* -------------------------------------------------------------------------- */

export async function seedSampleFinancialWorkspace(
  uid: string,
  currency: CurrencyCode,
  countryCode: CountryCode
): Promise<void> {
  if (!currency || !countryCode || !TAX_RULES[countryCode]) {
    throw new Error('Please choose your country and currency before loading sample data.');
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = (offset: number) => {
    const d = new Date(y, now.getMonth() - offset, 12);
    return d.toISOString().slice(0, 10);
  };
  const scale = currency === 'NGN' ? 1400 : currency === 'KES' ? 120 : currency === 'ZAR' ? 17 : currency === 'GHS' ? 15 : 1;

  const sampleIncome: Array<Omit<IncomeTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
    { amount: Math.round(6800 * scale), currency, date: m(0), source: 'Northstar Advisory Retainer', category: 'Retainer Contract', paymentMethod: 'Bank Transfer', status: 'verified', notes: 'Monthly product strategy retainer.' },
    { amount: Math.round(4200 * scale), currency, date: m(1), source: 'Camber Labs Design Sprint', category: 'Design & Creative', paymentMethod: 'Wire / SWIFT', status: 'verified', notes: 'Final milestone invoice.' },
    { amount: Math.round(3150 * scale), currency, date: m(1), source: 'Alder Fintech Workshop', category: 'Consulting & Advisory', paymentMethod: 'Bank Transfer', status: 'needs_review', notes: 'Confirm withholding treatment.' },
    { amount: Math.round(7400 * scale), currency, date: m(2), source: 'Northstar Advisory Retainer', category: 'Retainer Contract', paymentMethod: 'Bank Transfer', status: 'verified' },
    { amount: Math.round(5900 * scale), currency, date: m(3), source: 'Kestrel Platform Implementation', category: 'Software & Digital', paymentMethod: 'Wire / SWIFT', status: 'verified' },
  ];

  const sampleExpenses: Array<Omit<ExpenseTransaction, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
    { amount: Math.round(1450 * scale), currency, date: m(0), vendor: 'Harbour Works Studio', category: 'Office & Workspace', paymentMethod: 'Corporate Card', deductibility: 'deductible', status: 'verified', receiptNote: 'Invoice #HW-4091' },
    { amount: Math.round(320 * scale), currency, date: m(0), vendor: 'Cloudflare & Hosting Suite', category: 'Software & Cloud', paymentMethod: 'Corporate Card', deductibility: 'deductible', status: 'verified' },
    { amount: Math.round(640 * scale), currency, date: m(1), vendor: 'Regional Rail & Flights', category: 'Travel & Transit', paymentMethod: 'Debit Card', deductibility: 'unreviewed', status: 'needs_review', receiptNote: 'Attach client itinerary' },
    { amount: Math.round(1800 * scale), currency, date: m(2), vendor: 'Independent Dev Contractor', category: 'Contractors', paymentMethod: 'Bank Transfer', deductibility: 'deductible', status: 'verified' },
    { amount: Math.round(480 * scale), currency, date: m(3), vendor: 'Chartered Accounting Review', category: 'Professional Fees', paymentMethod: 'Bank Transfer', deductibility: 'deductible', status: 'verified' },
  ];

  await Promise.all([
    ...sampleIncome.map((i) => addIncomeDoc(uid, i)),
    ...sampleExpenses.map((e) => addExpenseDoc(uid, e)),
  ]);

  const rule = TAX_RULES[countryCode];
  await Promise.all(
    rule.upcomingDeadlines.slice(0, 3).map((d) =>
      addCalendarItemDoc(uid, {
        title: d.title,
        dueDate: d.dueDate,
        countryCode,
        category: d.category,
        completed: false,
        notes: `Source: ${rule.ruleVersion} illustrative calendar.`,
      })
    )
  );
}
