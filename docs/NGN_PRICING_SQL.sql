-- Noryva: Server-only NGN pricing settings table (admin editable via service role only)
-- Idempotent and safe to run more than once in Supabase SQL Editor.

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

-- Lock down direct client access: no anon or authenticated INSERT/UPDATE/DELETE policies.
-- Only the server backend (using SUPABASE_SERVICE_ROLE_KEY inside admin-authenticated routes)
-- reads and writes this table.
revoke all on table public.app_settings from anon, authenticated;

-- Seed canonical NGN plan prices (whole Naira; server converts to kobo = value * 100)
insert into public.app_settings (key, value)
values (
  'paystack_ngn_prices',
  jsonb_build_object(
    'weekly', 12500,
    'monthly', 33300,
    'quarterly', 82000,
    'yearly', 276700
  )
)
on conflict (key) do nothing;
