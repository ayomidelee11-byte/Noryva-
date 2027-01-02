-- ============================================================================
-- Noryva Bank Statement Upload SQL (run once in Supabase SQL Editor)
-- Leaves all existing tables (income_transactions, expense_transactions, etc.)
-- completely untouched.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Uploaded bank statement metadata (strict per-user RLS)
create table if not exists public.bank_statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 180),
  file_type text not null check (file_type in ('csv', 'xlsx', 'xls', 'pdf')),
  mime_type text not null check (char_length(mime_type) <= 120),
  file_size bigint not null check (file_size > 0 and file_size <= 5242880),
  storage_path text unique,
  currency text not null check (char_length(currency) = 3),
  total_rows integer not null default 0 check (total_rows >= 0),
  flagged_duplicate_rows integer not null default 0 check (flagged_duplicate_rows >= 0),
  unreadable_rows integer not null default 0 check (unreadable_rows >= 0),
  confirmed_rows integer not null default 0 check (confirmed_rows >= 0),
  status text not null default 'reviewing'
    check (status in ('parsing', 'reviewing', 'completed', 'error')),
  -- Explicit AI-provider consent tracking (false/null = never sent to any AI provider)
  ai_consent_granted boolean not null default false,
  ai_consent_scope text null check (ai_consent_scope is null or ai_consent_scope in ('suggest_categories', 'extract_pdf', 'both')),
  ai_consent_at timestamptz null,
  ai_provider text null check (ai_provider is null or char_length(ai_provider) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bank_statements_user_created_idx
  on public.bank_statements (user_id, created_at desc);

alter table public.bank_statements enable row level security;

drop policy if exists "Users read own bank statements" on public.bank_statements;
create policy "Users read own bank statements"
  on public.bank_statements for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert own bank statements" on public.bank_statements;
create policy "Users insert own bank statements"
  on public.bank_statements for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own bank statements" on public.bank_statements;
create policy "Users update own bank statements"
  on public.bank_statements for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own bank statements" on public.bank_statements;
create policy "Users delete own bank statements"
  on public.bank_statements for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Staging / review rows extracted from each statement
create table if not exists public.bank_statement_rows (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.bank_statements (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  row_index integer not null check (row_index >= 0),
  tx_date date null,
  description text not null default '' check (char_length(description) <= 500),
  raw_excerpt text null check (raw_excerpt is null or char_length(raw_excerpt) <= 600),
  money_in numeric(18, 2) not null default 0 check (money_in >= 0),
  money_out numeric(18, 2) not null default 0 check (money_out >= 0),
  currency text not null check (char_length(currency) = 3),
  fingerprint text null check (fingerprint is null or char_length(fingerprint) <= 128),
  -- Parsing & duplicate checks
  parse_status text not null default 'ok' check (parse_status in ('ok', 'unreadable')),
  parse_issue text null check (parse_issue is null or char_length(parse_issue) <= 240),
  is_duplicate boolean not null default false,
  duplicate_reason text null check (duplicate_reason is null or char_length(duplicate_reason) <= 200),
  -- Classification & suggestions (user always has final say before saving)
  classification text not null default 'unclassified'
    check (classification in (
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
      'unclassified'
    )),
  is_taxable_income boolean not null default false,
  deductibility text not null default 'unreviewed'
    check (deductibility in ('deductible', 'non_deductible', 'unreviewed')),
  suggested_category text null check (suggested_category is null or char_length(suggested_category) <= 64),
  suggestion_source text not null default 'none'
    check (suggestion_source in ('none', 'local_rule', 'ai_gemini')),
  category text not null default 'Uncategorized' check (char_length(category) <= 64),
  notes text null check (notes is null or char_length(notes) <= 500),
  -- Human review & promotion to ledger
  review_status text not null default 'pending'
    check (review_status in ('pending', 'confirmed', 'excluded')),
  linked_transaction_table text null
    check (linked_transaction_table is null or linked_transaction_table in ('income_transactions', 'expense_transactions')),
  linked_transaction_id text null check (linked_transaction_id is null or char_length(linked_transaction_id) <= 80),
  confirmed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Guardrail: non-taxable credit types can never be marked taxable_income accidentally
  constraint bank_stmt_nontaxable_guard check (
    not (
      is_taxable_income = true
      and classification in ('own_transfer', 'loan', 'refund', 'capital', 'personal_gift', 'business_expense', 'personal_expense', 'loan_repayment', 'tax_payment')
    )
  )
);

create index if not exists bank_stmt_rows_statement_idx
  on public.bank_statement_rows (statement_id, row_index asc);

create index if not exists bank_stmt_rows_user_status_idx
  on public.bank_statement_rows (user_id, review_status, tx_date desc);

create index if not exists bank_stmt_rows_user_fingerprint_idx
  on public.bank_statement_rows (user_id, fingerprint)
  where fingerprint is not null;

alter table public.bank_statement_rows enable row level security;

drop policy if exists "Users read own statement rows" on public.bank_statement_rows;
create policy "Users read own statement rows"
  on public.bank_statement_rows for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users insert own statement rows" on public.bank_statement_rows;
create policy "Users insert own statement rows"
  on public.bank_statement_rows for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.bank_statements s
      where s.id = statement_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users update own statement rows" on public.bank_statement_rows;
create policy "Users update own statement rows"
  on public.bank_statement_rows for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own statement rows" on public.bank_statement_rows;
create policy "Users delete own statement rows"
  on public.bank_statement_rows for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. Automatic updated_at trigger helper
create or replace function public.set_noryva_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_bank_statements_updated_at on public.bank_statements;
create trigger trg_bank_statements_updated_at
  before update on public.bank_statements
  for each row execute function public.set_noryva_updated_at();

drop trigger if exists trg_bank_statement_rows_updated_at on public.bank_statement_rows;
create trigger trg_bank_statement_rows_updated_at
  before update on public.bank_statement_rows
  for each row execute function public.set_noryva_updated_at();

-- 4. Private Supabase Storage bucket for bank statement files (max 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bank-statements',
  'bank-statements',
  false,
  5242880,
  array[
    'text/csv',
    'application/csv',
    'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/pdf'
  ]
)
on conflict (id) do nothing;

drop policy if exists "Users upload own bank statement files" on storage.objects;
create policy "Users upload own bank statement files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'bank-statements'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users view own bank statement files" on storage.objects;
create policy "Users view own bank statement files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'bank-statements'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users delete own bank statement files" on storage.objects;
create policy "Users delete own bank statement files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'bank-statements'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
