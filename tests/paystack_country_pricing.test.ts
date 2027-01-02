import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../api/index';
import { TAX_RULES } from '../src/lib/taxEngine';

// Configure isolated test environment (never uses real keys or external network)
process.env.PAYSTACK_SECRET_KEY = 'sk_test_mock_secret_key_for_local_verification';
process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_mock_secret_key_for_local_verification';
process.env.ADMIN_PASSCODE = 'TestAdminPass123!';
process.env.SUPABASE_URL = 'https://mock-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key';

type MockProfile = { id: string; email: string; country_code: string | null };
type MockTx = {
  reference: string;
  user_id: string;
  email: string;
  plan_cadence: string;
  expected_amount: number;
  paid_amount?: number | null;
  currency: string;
  status: string;
  verified_at?: string;
};
type MockSub = {
  user_id: string;
  plan_cadence: string;
  status: string;
  amount: number;
  currency: string;
  started_at: string;
  renewal_date: string;
  updated_at: string;
};

const profiles = new Map<string, MockProfile>([
  ['user-ng', { id: 'user-ng', email: 'ng@example.test', country_code: 'NG' }],
  ['user-us', { id: 'user-us', email: 'us@example.test', country_code: 'US' }],
  ['user-empty', { id: 'user-empty', email: 'empty@example.test', country_code: null }],
]);
const tokenToUser = new Map<string, MockProfile>([
  ['tok-ng', profiles.get('user-ng')!],
  ['tok-us', profiles.get('user-us')!],
  ['tok-empty', profiles.get('user-empty')!],
]);
const txTable = new Map<string, MockTx>();
const subTable = new Map<string, MockSub>();
const appSettings = new Map<string, unknown>();

const lastPaystackInitPayloads: Array<Record<string, unknown>> = [];
const verifyResponses = new Map<string, { status: string; amount: number; currency: string; metadata: Record<string, unknown>; email: string }>();

const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

  // Allow local HTTP server calls through directly
  if (url.startsWith('http://127.0.0.1:')) {
    return originalFetch(input, init);
  }

  // Mock Supabase Auth GET /auth/v1/user
  if (url.includes('/auth/v1/user')) {
    const authHeader = new Headers(init?.headers).get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const u = tokenToUser.get(token);
    if (!u) return new Response(JSON.stringify({ msg: 'Invalid token' }), { status: 401 });
    return new Response(JSON.stringify({ id: u.id, email: u.email }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Mock Supabase REST API tables
  if (url.startsWith('https://mock-project.supabase.co/rest/v1/')) {
    const parsed = new URL(url);
    const table = parsed.pathname.split('/').pop() || '';
    const method = (init?.method || 'GET').toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;

    const extractEq = (col: string): string | null => {
      const val = parsed.searchParams.get(col);
      if (!val || !val.startsWith('eq.')) return null;
      return val.slice(3);
    };

    if (table === 'profiles' && method === 'GET') {
      const id = extractEq('id');
      const row = id ? profiles.get(id) || null : null;
      return new Response(JSON.stringify(row), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (table === 'app_settings') {
      if (method === 'GET') {
        const key = extractEq('key');
        const val = key && appSettings.has(key) ? { key, value: appSettings.get(key) } : null;
        return new Response(JSON.stringify(val), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'POST' || method === 'PATCH') {
        const rec = Array.isArray(body) ? body[0] : body;
        if (rec?.key) appSettings.set(String(rec.key), rec.value);
        return new Response(JSON.stringify(rec), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    if (table === 'paystack_transactions') {
      if (method === 'GET') {
        const ref = extractEq('reference');
        const row = ref ? txTable.get(ref) || null : null;
        return new Response(JSON.stringify(row), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'POST') {
        const rec = (Array.isArray(body) ? body[0] : body) as MockTx;
        txTable.set(rec.reference, { ...(txTable.get(rec.reference) || {}), ...rec });
        return new Response(JSON.stringify(rec), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'PATCH') {
        const ref = extractEq('reference');
        if (ref && txTable.has(ref)) {
          txTable.set(ref, { ...txTable.get(ref)!, ...body });
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    if (table === 'subscriptions') {
      if (method === 'GET') {
        const uid = extractEq('user_id');
        const row = uid ? subTable.get(uid) || null : null;
        return new Response(JSON.stringify(row), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'POST') {
        const rec = (Array.isArray(body) ? body[0] : body) as MockSub;
        subTable.set(rec.user_id, rec);
        return new Response(JSON.stringify(rec), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    return new Response(JSON.stringify(null), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Mock Paystack initialize
  if (url === 'https://api.paystack.co/transaction/initialize') {
    const payload = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    lastPaystackInitPayloads.push(payload);
    const ref = String(payload.reference || 'ref');
    return new Response(
      JSON.stringify({
        status: true,
        message: 'Authorization URL created',
        data: {
          authorization_url: `https://checkout.paystack.test/${ref}`,
          access_code: `acc_${ref}`,
          reference: ref,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Mock Paystack verify
  if (url.startsWith('https://api.paystack.co/transaction/verify/')) {
    const ref = decodeURIComponent(url.split('/').pop() || '');
    const v = verifyResponses.get(ref);
    if (!v) {
      return new Response(JSON.stringify({ status: false, message: 'Not found' }), { status: 404 });
    }
    return new Response(
      JSON.stringify({
        status: true,
        data: {
          reference: ref,
          status: v.status,
          amount: v.amount,
          currency: v.currency,
          customer: { email: v.email },
          metadata: v.metadata,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  return new Response(JSON.stringify({ error: `Unexpected fetch: ${url}` }), { status: 500 });
}) as typeof fetch;

function signWebhook(rawBody: string): string {
  return crypto
    .createHmac('sha512', process.env.PAYSTACK_WEBHOOK_SECRET!)
    .update(rawBody)
    .digest('hex');
}

async function run() {
  // 1. Country -> currency automatic mapping checks
  assert.equal(TAX_RULES.NG.currency, 'NGN');
  assert.equal(TAX_RULES.CA.currency, 'CAD');
  assert.equal(TAX_RULES.US.currency, 'USD');

  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    // 2. Public config returns canonical NGN prices
    const cfgRes = await originalFetch(`${baseUrl}/api/paystack/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = (await cfgRes.json()) as { ngnPrices: Record<string, number>; currency: string };
    assert.equal(cfg.currency, 'USD');
    assert.deepEqual(cfg.ngnPrices, {
      weekly: 12500,
      monthly: 33300,
      quarterly: 82000,
      yearly: 276700,
    });

    // 3. Account without saved country is blocked from subscribing
    const emptyInit = await originalFetch(`${baseUrl}/api/paystack/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-empty',
      },
      body: JSON.stringify({ planCadence: 'monthly', countryCode: 'NG' }),
    });
    assert.equal(emptyInit.status, 400);
    const emptyJson = (await emptyInit.json()) as { code?: string };
    assert.equal(emptyJson.code, 'COUNTRY_REQUIRED');

    // 4. Nigerian account: all 4 plans charge exact NGN kobo and ignore spoofed client fields
    const expectedNgn: Array<[string, number, number]> = [
      ['weekly', 12500, 1250000],
      ['monthly', 33300, 3330000],
      ['quarterly', 82000, 8200000],
      ['yearly', 276700, 27670000],
    ];
    let ngMonthlyRef = '';
    for (const [cadence, ngn, kobo] of expectedNgn) {
      const r = await originalFetch(`${baseUrl}/api/paystack/initialize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-ng',
        },
        body: JSON.stringify({
          planCadence: cadence,
          countryCode: 'US', // spoofed
          currency: 'USD', // spoofed
          amount: 100, // spoofed
        }),
      });
      assert.equal(r.status, 200);
      const j = (await r.json()) as { currency: string; chargeAmount: number; reference: string };
      assert.equal(j.currency, 'NGN');
      assert.equal(j.chargeAmount, ngn);
      const sent = lastPaystackInitPayloads.at(-1)!;
      assert.equal(sent.currency, 'NGN');
      assert.equal(sent.amount, kobo);
      if (cadence === 'monthly') ngMonthlyRef = j.reference;
    }

    // 5. Nigerian webhook rejects wrong currency (USD) and wrong amount
    const sendWebhook = async (reference: string) => {
      const raw = JSON.stringify({ event: 'charge.success', data: { reference } });
      return originalFetch(`${baseUrl}/api/paystack/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-paystack-signature': signWebhook(raw),
        },
        body: raw,
      });
    };

    verifyResponses.set(ngMonthlyRef, {
      status: 'success',
      amount: 2400,
      currency: 'USD', // wrong currency for NG order
      email: 'ng@example.test',
      metadata: { user_id: 'user-ng', plan_cadence: 'monthly' },
    });
    assert.equal((await sendWebhook(ngMonthlyRef)).status, 400);
    assert.equal(subTable.has('user-ng'), false);

    verifyResponses.set(ngMonthlyRef, {
      status: 'success',
      amount: 3329900, // 10 NGN short
      currency: 'NGN',
      email: 'ng@example.test',
      metadata: { user_id: 'user-ng', plan_cadence: 'monthly' },
    });
    assert.equal((await sendWebhook(ngMonthlyRef)).status, 400);
    assert.equal(subTable.has('user-ng'), false);

    // Exact NGN match activates Nigerian subscription
    verifyResponses.set(ngMonthlyRef, {
      status: 'success',
      amount: 3330000,
      currency: 'NGN',
      email: 'ng@example.test',
      metadata: { user_id: 'user-ng', plan_cadence: 'monthly' },
    });
    const ngOk = await sendWebhook(ngMonthlyRef);
    assert.equal(ngOk.status, 200);
    assert.equal(subTable.get('user-ng')?.currency, 'NGN');
    assert.equal(subTable.get('user-ng')?.amount, 33300);

    // 6. US account: all 4 plans charge exact USD cents and ignore spoofed NGN client fields
    const expectedUsd: Array<[string, number, number]> = [
      ['weekly', 9, 900],
      ['monthly', 24, 2400],
      ['quarterly', 59, 5900],
      ['yearly', 199, 19900],
    ];
    let usMonthlyRef = '';
    for (const [cadence, usd, cents] of expectedUsd) {
      const r = await originalFetch(`${baseUrl}/api/paystack/initialize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok-us',
        },
        body: JSON.stringify({
          planCadence: cadence,
          countryCode: 'NG', // spoofed
          currency: 'NGN', // spoofed
          amount: 100, // spoofed
        }),
      });
      assert.equal(r.status, 200);
      const j = (await r.json()) as { currency: string; chargeAmount: number; reference: string };
      assert.equal(j.currency, 'USD');
      assert.equal(j.chargeAmount, usd);
      const sent = lastPaystackInitPayloads.at(-1)!;
      assert.equal(sent.currency, 'USD');
      assert.equal(sent.amount, cents);
      if (cadence === 'monthly') usMonthlyRef = j.reference;
    }

    // 7. US webhook rejects wrong currency (NGN) and activates only on exact USD match
    verifyResponses.set(usMonthlyRef, {
      status: 'success',
      amount: 3330000,
      currency: 'NGN',
      email: 'us@example.test',
      metadata: { user_id: 'user-us', plan_cadence: 'monthly' },
    });
    assert.equal((await sendWebhook(usMonthlyRef)).status, 400);
    assert.equal(subTable.has('user-us'), false);

    verifyResponses.set(usMonthlyRef, {
      status: 'success',
      amount: 2400,
      currency: 'USD',
      email: 'us@example.test',
      metadata: { user_id: 'user-us', plan_cadence: 'monthly' },
    });
    const usOk = await sendWebhook(usMonthlyRef);
    assert.equal(usOk.status, 200);
    assert.equal(subTable.get('user-us')?.currency, 'USD');
    assert.equal(subTable.get('user-us')?.amount, 24);

    // 8. Admin-only NGN pricing enforcement
    assert.equal((await originalFetch(`${baseUrl}/api/admin/pricing`)).status, 401);
    assert.equal(
      (
        await originalFetch(`${baseUrl}/api/admin/pricing`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-ng' },
          body: JSON.stringify({ weekly: 10000, monthly: 30000, quarterly: 80000, yearly: 250000 }),
        })
      ).status,
      401
    );

    const adminLoginRes = await originalFetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: process.env.ADMIN_PASSCODE }),
    });
    assert.equal(adminLoginRes.status, 200);
    const { token: adminToken } = (await adminLoginRes.json()) as { token: string };

    const updateRes = await originalFetch(`${baseUrl}/api/admin/pricing`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        ngnPrices: { weekly: 13000, monthly: 35000, quarterly: 85000, yearly: 280000 },
      }),
    });
    assert.equal(updateRes.status, 200);

    // Subsequent NG checkout uses updated admin NGN price; US stays USD
    const ngAfterAdmin = await originalFetch(`${baseUrl}/api/paystack/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-ng' },
      body: JSON.stringify({ planCadence: 'monthly' }),
    });
    assert.equal(ngAfterAdmin.status, 200);
    assert.equal(((await ngAfterAdmin.json()) as { chargeAmount: number }).chargeAmount, 35000);
    assert.equal(lastPaystackInitPayloads.at(-1)?.amount, 3500000);
    assert.equal(lastPaystackInitPayloads.at(-1)?.currency, 'NGN');

    const usAfterAdmin = await originalFetch(`${baseUrl}/api/paystack/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-us' },
      body: JSON.stringify({ planCadence: 'monthly' }),
    });
    assert.equal(usAfterAdmin.status, 200);
    assert.equal(((await usAfterAdmin.json()) as { chargeAmount: number }).chargeAmount, 24);
    assert.equal(lastPaystackInitPayloads.at(-1)?.amount, 2400);
    assert.equal(lastPaystackInitPayloads.at(-1)?.currency, 'USD');

    console.log('ALL PAYSTACK COUNTRY & PRICING CHECKS PASSED');
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
