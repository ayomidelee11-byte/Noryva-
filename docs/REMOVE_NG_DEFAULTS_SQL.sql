-- =============================================================================
-- Noryva: Remove hard-coded 'NG' / 'NGN' column defaults (SAFE, NO DATA CHANGES)
-- Review carefully before running in the Supabase SQL Editor.
-- This script ONLY drops column defaults and makes optional profile columns
-- nullable if you want new users to start unselected. It contains ZERO UPDATE
-- or DELETE statements, so all existing users' saved country, currency, and
-- records remain 100% untouched.
-- =============================================================================

-- 1. Inspect any existing 'NG' / 'NGN' column defaults in public schema first
select
  table_name,
  column_name,
  column_default,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    column_default ilike '%''NG''%'
    or column_default ilike '%''NGN''%'
  )
order by table_name, column_name;

-- 2. Safely drop hard-coded defaults (only runs if each table/column exists)
do $$
begin
  -- profiles
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'country_code'
  ) then
    alter table public.profiles alter column country_code drop default;
    alter table public.profiles alter column country_code drop not null;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'default_currency'
  ) then
    alter table public.profiles alter column default_currency drop default;
    alter table public.profiles alter column default_currency drop not null;
  end if;

  -- bank_statements
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bank_statements' and column_name = 'currency'
  ) then
    alter table public.bank_statements alter column currency drop default;
  end if;

  -- bank_statement_rows
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bank_statement_rows' and column_name = 'currency'
  ) then
    alter table public.bank_statement_rows alter column currency drop default;
  end if;

  -- businesses (B2B)
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'businesses' and column_name = 'country_code'
  ) then
    alter table public.businesses alter column country_code drop default;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'businesses' and column_name = 'default_currency'
  ) then
    alter table public.businesses alter column default_currency drop default;
  end if;

  -- b2b_invoices
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'b2b_invoices' and column_name = 'currency'
  ) then
    alter table public.b2b_invoices alter column currency drop default;
  end if;
end $$;

-- 3. Optional: confirm zero 'NG' / 'NGN' defaults remain
select
  table_name,
  column_name,
  column_default,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    column_default ilike '%''NG''%'
    or column_default ilike '%''NGN''%'
  )
order by table_name, column_name;
