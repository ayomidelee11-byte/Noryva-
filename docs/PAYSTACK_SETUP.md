# Paystack Checkout & Webhook Setup (Noryva)

## 1. Environment Variables (Server-Only)

Add these in **Vercel → Project Settings → Environment Variables** (and AI Studio **Secrets** if testing inside preview). **Never prefix with `VITE_`.**

| Variable | Value |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | Your Paystack **Test Secret Key** (`sk_test_...`). Switch to `sk_live_...` when going live. |
| `PAYSTACK_WEBHOOK_SECRET` | Optional — defaults to `PAYSTACK_SECRET_KEY` (Paystack signs `x-paystack-signature` with your secret key). |
| `SUPABASE_URL` | `https://abugnyzcygmqwdeoxfri.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase `service_role` key (required so the webhook can activate verified subscriptions). |
| `VITE_SUPABASE_URL` | `https://abugnyzcygmqwdeoxfri.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase public `anon` key. |

## 2. Paystack Dashboard Settings

1. **Test Mode Toggle:** Keep Paystack switched to **Test Mode** while using `sk_test_...`.
2. **Webhook URL** (Settings → API Keys & Webhooks → Test Webhook URL):
   ```
   https://noryvawebsite.vercel.app/api/paystack/webhook
   ```
   *(Set the same URL under Live Webhook URL before switching to `sk_live_...`.)*
3. **Callback URL** (Settings → API Keys & Webhooks → Test Callback URL):
   ```
   https://noryvawebsite.vercel.app/workspace
   ```
4. **USD Currency:** Enable **USD** international/multi-currency payments in Paystack Settings → Preferences / Currencies (plans charge `$9`, `$24`, `$59`, and `$199` USD).

## 3. Recommended Supabase Table (Persistent Payment Idempotency & Audit)

Run in **Supabase → SQL Editor** so verified Paystack references survive serverless restarts:

```sql
create table if not exists public.paystack_transactions (
  reference text primary key,
  user_id uuid not null,
  email text,
  plan_cadence text not null check (plan_cadence in ('weekly', 'monthly', 'quarterly', 'yearly')),
  expected_amount integer not null,
  paid_amount integer,
  currency text not null default 'USD',
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed')),
  created_at timestamptz not null default now(),
  verified_at timestamptz
);

alter table public.paystack_transactions enable row level security;

create policy "Users can view their own paystack transactions"
  on public.paystack_transactions
  for select
  using (auth.uid() = user_id);
```

*(Only the server using `SUPABASE_SERVICE_ROLE_KEY` can insert or update rows.)*

## 4. Security Summary

- Checkout amounts (`900`, `2400`, `5900`, `19900` USD cents) and currency (`USD`) are set strictly on the server.
- Logged-out users must authenticate before `/api/paystack/initialize` creates a transaction.
- Plans are activated **only** by `POST /api/paystack/webhook` after verifying `x-paystack-signature` (HMAC-SHA512 over raw bytes) **and** double-verifying `status`, `amount`, and `currency` against Paystack's `/transaction/verify/:reference` API.
- Plans do not auto-renew; both the server and client lock paid features again when `renewal_date` passes.
