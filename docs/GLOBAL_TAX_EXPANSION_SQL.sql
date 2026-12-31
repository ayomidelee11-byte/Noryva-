-- Noryva Global Tax Expansion SQL (run once in Supabase SQL Editor)
-- Leaves all existing tables untouched.

-- 1. Optional cross-device Individual / Business guided setup preferences
create table if not exists public.user_tax_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  account_mode text not null default 'individual' check (account_mode in ('individual', 'business')),
  guided_setup_completed boolean not null default false,
  annual_rent_paid numeric not null default 0,
  pension_annual numeric not null default 0,
  company_turnover numeric not null default 0,
  company_fixed_assets numeric not null default 0,
  is_professional_service boolean not null default false,
  vat_registered boolean not null default false,
  has_employees boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_tax_preferences enable row level security;

drop policy if exists "Users read own tax prefs" on public.user_tax_preferences;
create policy "Users read own tax prefs"
  on public.user_tax_preferences for select
  using (auth.uid() = user_id);

drop policy if exists "Users upsert own tax prefs" on public.user_tax_preferences;
create policy "Users upsert own tax prefs"
  on public.user_tax_preferences for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own tax prefs" on public.user_tax_preferences;
create policy "Users update own tax prefs"
  on public.user_tax_preferences for update
  using (auth.uid() = user_id);

-- 2. Private Receipt Vault metadata table (strict per-user RLS)
create table if not exists public.receipt_vault (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  expense_id text,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 5242880),
  storage_path text not null unique,
  tax_year int not null,
  deductibility text not null default 'unreviewed' check (deductibility in ('deductible', 'non_deductible', 'unreviewed')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists receipt_vault_user_year_idx
  on public.receipt_vault (user_id, tax_year desc, created_at desc);

alter table public.receipt_vault enable row level security;

drop policy if exists "Users read own receipts" on public.receipt_vault;
create policy "Users read own receipts"
  on public.receipt_vault for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own receipts" on public.receipt_vault;
create policy "Users insert own receipts"
  on public.receipt_vault for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own receipts" on public.receipt_vault;
create policy "Users update own receipts"
  on public.receipt_vault for update
  using (auth.uid() = user_id);

drop policy if exists "Users delete own receipts" on public.receipt_vault;
create policy "Users delete own receipts"
  on public.receipt_vault for delete
  using (auth.uid() = user_id);

-- 3. Private Supabase Storage bucket for uploaded receipt files
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "Users upload own receipt files" on storage.objects;
create policy "Users upload own receipt files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users view own receipt files" on storage.objects;
create policy "Users view own receipt files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own receipt files" on storage.objects;
create policy "Users delete own receipt files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 4. Optional "Ask a Tax Expert" early-access waitlist (admin-only reads via service role)
create table if not exists public.tax_expert_waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text not null,
  account_mode text not null check (account_mode in ('individual', 'business')),
  country_code text not null,
  selected_scopes jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now()
);

alter table public.tax_expert_waitlist enable row level security;
revoke all on public.tax_expert_waitlist from anon, authenticated;
