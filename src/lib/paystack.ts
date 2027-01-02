import { supabase } from '@/src/lib/supabase';
import type { PlanCadence, SubscriptionRecord } from '@/src/types';

export interface PaystackConfigInfo {
  configured: boolean;
  mode: 'test' | 'live' | 'unconfigured';
  currency: string;
  autoRenew: boolean;
  ngnPrices?: Record<PlanCadence, number>;
}

export interface PaystackInitResult {
  authorizationUrl: string;
  reference: string;
  planCadence: PlanCadence;
  amountUsd: number;
  chargeAmount?: number;
  currency: string;
  mode: 'test' | 'live';
  autoRenew: boolean;
}

export interface PaystackStatusResult {
  paymentStatus: 'pending' | 'verified' | 'failed' | 'unknown';
  activated: boolean;
  subscription: SubscriptionRecord | null;
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Please log in before continuing to checkout.');
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function getPaystackConfig(): Promise<PaystackConfigInfo> {
  const res = await fetch('/api/paystack/config');
  if (!res.ok) {
    return { configured: false, mode: 'unconfigured', currency: 'USD', autoRenew: false };
  }
  return (await res.json()) as PaystackConfigInfo;
}

export async function initializePaystackCheckout(
  planCadence: PlanCadence
): Promise<PaystackInitResult> {
  const authHeaders = await getBearerHeader();
  const res = await fetch('/api/paystack/initialize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({ planCadence }),
  });
  const json = (await res.json().catch(() => ({}))) as Partial<PaystackInitResult> & {
    error?: string;
  };
  if (!res.ok || !json.authorizationUrl || !json.reference) {
    throw new Error(json.error || 'Unable to start Paystack checkout right now.');
  }
  return json as PaystackInitResult;
}

export async function checkPaystackPaymentStatus(
  reference?: string
): Promise<PaystackStatusResult> {
  const authHeaders = await getBearerHeader();
  const qs = reference ? `?reference=${encodeURIComponent(reference)}` : '';
  const res = await fetch(`/api/paystack/status${qs}`, {
    method: 'GET',
    headers: authHeaders,
  });
  const json = (await res.json().catch(() => ({}))) as Partial<PaystackStatusResult> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || 'Unable to check payment status.');
  }
  return {
    paymentStatus: json.paymentStatus || 'unknown',
    activated: Boolean(json.activated),
    subscription: json.subscription || null,
  };
}
