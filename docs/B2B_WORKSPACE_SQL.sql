-- ============================================================================
-- Noryva B2B Workspace SQL (run once in Supabase SQL Editor)
-- Hardened cross-tenant isolation:
--   1. Partners only read legal_name, contact_email, country_code, and tax_id
--      via get_partner_businesses() (qualified businesses.id) — never invite_code
--      or owner_user_id.
--   2. Audit log rows with NULL invoice_id are visible ONLY when
--      entity_type = 'connection', so deleted drafts never leak to receivers.
--   3. guard_b2b_invoice_update() blocks clients from changing created_by,
--      created_at, sent_at, confirmed_at, confirmed_by, disputed_at, or
--      disputed_by. Only the trigger may set workflow timestamps/actors.
--      Only the sender can edit tax_note on a draft; only the receiver can set
--      dispute_reason when disputing.
--   4. connection_id must match the invoice's sender_business_id and
--      receiver_business_id (enforced on INSERT, UPDATE, and RLS).
--   5. Comment author_business_id and attachment uploaded_by_business_id must
--      be the invoice's sender or receiver (enforced by trigger and RLS).
--   6. Account deletion succeeds cleanly even for users with invoices, without
--      erasing the other business's records (nullable ON DELETE SET NULL user
--      references + business anonymization & auto-revocation on sole-owner
--      deletion).
--   7. Revoked connections default to Read-Only Tax Archive: both parties keep
--      read access to previously shared (non-draft) invoices, comments,
--      attachments, and audit logs for tax compliance, while ALL new drafts,
--      edits, status changes, comments, and uploads are blocked.
--      (See note on can_access_b2b_invoice below if you prefer strict cutoff.)
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Businesses & membership
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid null references auth.users (id) on delete set null,
  owner_deleted_at timestamptz null,
  legal_name text not null check (char_length(legal_name) between 2 and 140),
  invite_code text not null unique
    default upper(encode(gen_random_bytes(5), 'hex')),
  contact_email text not null check (char_length(contact_email) between 5 and 160),
  tax_id text null check (tax_id is null or char_length(tax_id) <= 64),
  country_code text not null check (char_length(country_code) = 2),
  default_currency text not null check (char_length(default_currency) = 3),
  address text null check (address is null or char_length(address) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe upgrade columns/nullability if table already exists from an earlier run
alter table public.businesses add column if not exists owner_deleted_at timestamptz null;
alter table public.businesses alter column owner_user_id drop not null;
alter table public.businesses drop constraint if exists businesses_owner_user_id_fkey;
alter table public.businesses
  add constraint businesses_owner_user_id_fkey
  foreign key (owner_user_id) references auth.users (id) on delete set null;

create index if not exists businesses_owner_idx on public.businesses (owner_user_id);
create index if not exists businesses_email_lower_idx on public.businesses (lower(contact_email));

create table if not exists public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create index if not exists business_members_user_idx on public.business_members (user_id);

-- Auto-enroll owner in business_members on business creation
create or replace function public.enroll_business_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.owner_user_id is not null then
    insert into public.business_members (business_id, user_id, role)
    values (new.id, new.owner_user_id, 'owner')
    on conflict (business_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enroll_business_owner on public.businesses;
create trigger trg_enroll_business_owner
  after insert on public.businesses
  for each row execute function public.enroll_business_owner();

-- Guard business updates (block hijacking owner_user_id / created_at / owner_deleted_at)
create or replace function public.guard_business_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id <> old.id then
    raise exception 'Business ID cannot be changed.';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be changed.';
  end if;

  if new.owner_user_id is distinct from old.owner_user_id then
    if not (
      old.owner_user_id is not null
      and new.owner_user_id is null
      and not exists (select 1 from auth.users u where u.id = old.owner_user_id)
    ) then
      raise exception 'owner_user_id cannot be changed.';
    end if;
  end if;

  if new.owner_deleted_at is distinct from old.owner_deleted_at then
    if not (
      old.owner_deleted_at is null
      and auth.uid() is null
      and old.owner_user_id is null
    ) then
      raise exception 'owner_deleted_at is managed by the system.';
    end if;
  end if;

  -- Skip bumping updated_at during automated account deletion cleanup
  if new.owner_user_id is null and old.owner_user_id is not null
     and new.legal_name = old.legal_name
     and new.contact_email = old.contact_email then
    return new;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_business_update on public.businesses;
create trigger trg_guard_business_update
  before update on public.businesses
  for each row execute function public.guard_business_update();

-- 2. Mutual B2B connections (both businesses must accept)
create table if not exists public.business_connections (
  id uuid primary key default gen_random_uuid(),
  requester_business_id uuid not null references public.businesses (id) on delete restrict,
  recipient_business_id uuid not null references public.businesses (id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'revoked')),
  invite_note text null check (invite_note is null or char_length(invite_note) <= 300),
  requested_by uuid null references auth.users (id) on delete set null,
  responded_by uuid null references auth.users (id) on delete set null,
  accepted_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint b2b_no_self_connection check (requester_business_id <> recipient_business_id)
);

-- Safe upgrade constraints if table already exists from an earlier run
alter table public.business_connections alter column requested_by drop not null;
alter table public.business_connections drop constraint if exists business_connections_requested_by_fkey;
alter table public.business_connections
  add constraint business_connections_requested_by_fkey
  foreign key (requested_by) references auth.users (id) on delete set null;
alter table public.business_connections drop constraint if exists business_connections_requester_business_id_fkey;
alter table public.business_connections
  add constraint business_connections_requester_business_id_fkey
  foreign key (requester_business_id) references public.businesses (id) on delete restrict;
alter table public.business_connections drop constraint if exists business_connections_recipient_business_id_fkey;
alter table public.business_connections
  add constraint business_connections_recipient_business_id_fkey
  foreign key (recipient_business_id) references public.businesses (id) on delete restrict;

-- Prevent duplicate opposing invitations between the same pair of businesses
create unique index if not exists b2b_connections_unique_pair_idx
  on public.business_connections (
    least(requester_business_id, recipient_business_id),
    greatest(requester_business_id, recipient_business_id)
  );

create index if not exists b2b_connections_req_idx on public.business_connections (requester_business_id, status);
create index if not exists b2b_connections_rec_idx on public.business_connections (recipient_business_id, status);

-- 3. B2B Invoices with VAT & WHT breakdown
create table if not exists public.b2b_invoices (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.business_connections (id) on delete restrict,
  sender_business_id uuid not null references public.businesses (id) on delete restrict,
  receiver_business_id uuid not null references public.businesses (id) on delete restrict,
  invoice_number text not null check (char_length(invoice_number) between 1 and 64),
  title text not null check (char_length(title) between 2 and 160),
  currency text not null check (char_length(currency) = 3),
  issue_date date not null default current_date,
  due_date date not null,
  line_items jsonb not null default '[]'::jsonb,
  subtotal numeric(18, 2) not null default 0 check (subtotal >= 0),
  vat_rate numeric(6, 3) not null default 0 check (vat_rate >= 0 and vat_rate <= 100),
  vat_amount numeric(18, 2) not null default 0 check (vat_amount >= 0),
  wht_rate numeric(6, 3) not null default 0 check (wht_rate >= 0 and wht_rate <= 100),
  wht_amount numeric(18, 2) not null default 0 check (wht_amount >= 0),
  gross_total numeric(18, 2) not null default 0 check (gross_total >= 0),
  net_payable numeric(18, 2) not null default 0 check (net_payable >= 0),
  tax_note text null check (tax_note is null or char_length(tax_note) <= 400),
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'confirmed', 'disputed', 'void')),
  dispute_reason text null check (dispute_reason is null or char_length(dispute_reason) <= 500),
  created_by uuid null references auth.users (id) on delete set null,
  sent_at timestamptz null,
  confirmed_at timestamptz null,
  confirmed_by uuid null references auth.users (id) on delete set null,
  disputed_at timestamptz null,
  disputed_by uuid null references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint b2b_invoice_distinct_parties check (sender_business_id <> receiver_business_id),
  constraint b2b_invoice_due_after_issue check (due_date >= issue_date)
);

-- Safe upgrade constraints if table already exists from an earlier run
alter table public.b2b_invoices alter column created_by drop not null;
alter table public.b2b_invoices drop constraint if exists b2b_invoices_created_by_fkey;
alter table public.b2b_invoices
  add constraint b2b_invoices_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

-- Safely add b2b_invoice_totals_match (idempotent; uses NOT VALID + conditional
-- VALIDATE so any legacy row never breaks the migration while all new inserts
-- and updates are strictly checked with a tiny rounding tolerance).
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'b2b_invoice_totals_match'
      and conrelid = 'public.b2b_invoices'::regclass
  ) then
    alter table public.b2b_invoices
      add constraint b2b_invoice_totals_match
      check (
        abs(vat_amount - round(subtotal * vat_rate / 100, 2)) <= 0.02
        and abs(gross_total - (subtotal + vat_amount)) <= 0.01
        and abs(wht_amount - round(subtotal * wht_rate / 100, 2)) <= 0.02
        and abs(net_payable - greatest(0, gross_total - wht_amount)) <= 0.01
      ) not valid;
  end if;

  if not exists (
    select 1
    from public.b2b_invoices
    where abs(vat_amount - round(subtotal * vat_rate / 100, 2)) > 0.02
       or abs(gross_total - (subtotal + vat_amount)) > 0.01
       or abs(wht_amount - round(subtotal * wht_rate / 100, 2)) > 0.02
       or abs(net_payable - greatest(0, gross_total - wht_amount)) > 0.01
  ) then
    alter table public.b2b_invoices
      validate constraint b2b_invoice_totals_match;
  end if;
end $$;

create index if not exists b2b_invoices_sender_idx on public.b2b_invoices (sender_business_id, created_at desc);
create index if not exists b2b_invoices_receiver_idx on public.b2b_invoices (receiver_business_id, status, created_at desc);
create index if not exists b2b_invoices_connection_idx on public.b2b_invoices (connection_id);

-- 4. Comments thread on shared invoices
create table if not exists public.b2b_invoice_comments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.b2b_invoices (id) on delete cascade,
  author_business_id uuid not null references public.businesses (id) on delete restrict,
  author_user_id uuid null references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.b2b_invoice_comments alter column author_user_id drop not null;
alter table public.b2b_invoice_comments drop constraint if exists b2b_invoice_comments_author_user_id_fkey;
alter table public.b2b_invoice_comments
  add constraint b2b_invoice_comments_author_user_id_fkey
  foreign key (author_user_id) references auth.users (id) on delete set null;

create index if not exists b2b_comments_invoice_idx
  on public.b2b_invoice_comments (invoice_id, created_at asc);

-- 5. Private attachments (credit notes, receipts, supporting docs)
create table if not exists public.b2b_invoice_attachments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.b2b_invoices (id) on delete cascade,
  uploaded_by_business_id uuid not null references public.businesses (id) on delete restrict,
  uploaded_by_user_id uuid null references auth.users (id) on delete set null,
  attachment_type text not null check (attachment_type in ('credit_note', 'receipt', 'supporting')),
  file_name text not null check (char_length(file_name) between 1 and 180),
  mime_type text not null check (char_length(mime_type) <= 120),
  file_size bigint not null check (file_size > 0 and file_size <= 5242880),
  storage_path text not null unique,
  note text null check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);

alter table public.b2b_invoice_attachments alter column uploaded_by_user_id drop not null;
alter table public.b2b_invoice_attachments drop constraint if exists b2b_invoice_attachments_uploaded_by_user_id_fkey;
alter table public.b2b_invoice_attachments
  add constraint b2b_invoice_attachments_uploaded_by_user_id_fkey
  foreign key (uploaded_by_user_id) references auth.users (id) on delete set null;

create index if not exists b2b_attachments_invoice_idx
  on public.b2b_invoice_attachments (invoice_id, created_at desc);

-- 6. Immutable append-only B2B audit log
create table if not exists public.b2b_audit_log (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('connection', 'invoice', 'comment', 'attachment')),
  entity_id uuid not null,
  invoice_id uuid null references public.b2b_invoices (id) on delete set null,
  connection_id uuid null references public.business_connections (id) on delete set null,
  sender_business_id uuid null,
  receiver_business_id uuid null,
  actor_user_id uuid null references auth.users (id) on delete set null,
  action text not null check (char_length(action) <= 64),
  summary text not null check (char_length(summary) <= 400),
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists b2b_audit_invoice_idx on public.b2b_audit_log (invoice_id, created_at desc);
create index if not exists b2b_audit_connection_idx on public.b2b_audit_log (connection_id, created_at desc);

-- ============================================================================
-- Recursion-free SECURITY DEFINER helper functions (fixed search_path)
-- ============================================================================

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.business_members m
      where m.business_id = target_business_id
        and m.user_id = auth.uid()
    );
$$;

create or replace function public.is_connected_business(biz_a uuid, biz_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.business_connections c
    where c.status = 'accepted'
      and least(c.requester_business_id, c.recipient_business_id) = least(biz_a, biz_b)
      and greatest(c.requester_business_id, c.recipient_business_id) = greatest(biz_a, biz_b)
  );
$$;

-- Verifies connection_id actually belongs to (biz_a, biz_b) in either direction
create or replace function public.connection_matches_parties(
  target_connection_id uuid,
  biz_a uuid,
  biz_b uuid,
  require_accepted boolean default true
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.business_connections c
    where c.id = target_connection_id
      and (not require_accepted or c.status = 'accepted')
      and (
        (c.requester_business_id = biz_a and c.recipient_business_id = biz_b)
        or (c.requester_business_id = biz_b and c.recipient_business_id = biz_a)
      )
  );
$$;

-- Verifies target_business_id is the sender or receiver of target_invoice_id
create or replace function public.is_invoice_party(
  target_invoice_id uuid,
  target_business_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.b2b_invoices i
    where i.id = target_invoice_id
      and (
        i.sender_business_id = target_business_id
        or i.receiver_business_id = target_business_id
      )
  );
$$;

-- Single source of truth for READ access to an invoice row (checks row columns
-- directly without re-querying b2b_invoices, so INSERT ... RETURNING and
-- UPDATE ... RETURNING always see the new row in PostgreSQL).
--
-- Revoked-connection policy (Recommended — Read-Only Tax Archive):
--   Both businesses keep read-only access to previously shared (non-draft)
--   invoices and supporting records when a connection is revoked. Drafts remain
--   private to the sender.
--   If you prefer a strict cutoff where receivers lose access immediately on
--   revoke, change `c.status in ('accepted', 'revoked')` below to
--   `c.status = 'accepted'`.
create or replace function public.can_read_b2b_invoice_row(
  target_connection_id uuid,
  target_sender_business_id uuid,
  target_receiver_business_id uuid,
  target_status text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_connections c
    where c.id = target_connection_id
      and (
        (c.requester_business_id = target_sender_business_id and c.recipient_business_id = target_receiver_business_id)
        or (c.requester_business_id = target_receiver_business_id and c.recipient_business_id = target_sender_business_id)
      )
      and (
        public.is_business_member(target_sender_business_id)
        or (
          target_status <> 'draft'
          and public.is_business_member(target_receiver_business_id)
          and c.status in ('pending', 'accepted', 'revoked')
        )
      )
  );
$$;

-- READ access wrapper by invoice_id (used by comments, attachments, audit log,
-- and storage policies). Delegates to can_read_b2b_invoice_row().
create or replace function public.can_access_b2b_invoice(target_invoice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.b2b_invoices i
    where i.id = target_invoice_id
      and public.can_read_b2b_invoice_row(
        i.connection_id,
        i.sender_business_id,
        i.receiver_business_id,
        i.status
      )
  );
$$;

-- WRITE access for comments and attachments: strictly requires an ACCEPTED
-- connection matching the invoice's sender and receiver.
create or replace function public.can_collaborate_on_b2b_invoice(target_invoice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.b2b_invoices i
    join public.business_connections c on c.id = i.connection_id
    where i.id = target_invoice_id
      and c.status = 'accepted'
      and (
        (c.requester_business_id = i.sender_business_id and c.recipient_business_id = i.receiver_business_id)
        or (c.requester_business_id = i.receiver_business_id and c.recipient_business_id = i.sender_business_id)
      )
      and (
        public.is_business_member(i.sender_business_id)
        or (
          i.status <> 'draft'
          and public.is_business_member(i.receiver_business_id)
        )
      )
  );
$$;

-- Partner directory RPC (column-safe: NEVER exposes invite_code, owner_user_id,
-- or address to connected partners). Returns caller's own business plus any
-- business linked via a pending, accepted, or revoked connection.
create or replace function public.get_partner_businesses(target_business_ids uuid[])
returns table (
  id uuid,
  legal_name text,
  contact_email text,
  country_code text,
  tax_id text,
  owner_deleted boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id,
    b.legal_name,
    b.contact_email,
    b.country_code,
    b.tax_id,
    (b.owner_deleted_at is not null) as owner_deleted
  from public.businesses b
  where auth.uid() is not null
    and b.id = any(target_business_ids)
    and (
      public.is_business_member(b.id)
      or exists (
        select 1 from public.business_connections c
        where c.status in ('pending', 'accepted', 'revoked')
          and (
            (c.requester_business_id = b.id and public.is_business_member(c.recipient_business_id))
            or (c.recipient_business_id = b.id and public.is_business_member(c.requester_business_id))
          )
      )
    );
$$;

revoke all on function public.get_partner_businesses(uuid[]) from public, anon;
grant execute on function public.get_partner_businesses(uuid[]) to authenticated;

-- ============================================================================
-- Integrity & Authorization Triggers
-- ============================================================================

-- Guard invoice INSERT: connection_id must match sender/receiver & be accepted,
-- and workflow timestamps/actors/dispute_reason cannot be spoofed at creation.
create or replace function public.guard_b2b_invoice_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status <> 'draft' then
    raise exception 'New invoices must start in draft status.';
  end if;

  if not public.connection_matches_parties(new.connection_id, new.sender_business_id, new.receiver_business_id, true) then
    raise exception 'connection_id must refer to an accepted connection between the invoice sender and receiver.';
  end if;

  if new.sent_at is not null
     or new.confirmed_at is not null
     or new.confirmed_by is not null
     or new.disputed_at is not null
     or new.disputed_by is not null
     or new.dispute_reason is not null then
    raise exception 'System-managed fields and dispute_reason cannot be set when creating a draft.';
  end if;

  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_b2b_invoice_insert on public.b2b_invoices;
create trigger trg_guard_b2b_invoice_insert
  before insert on public.b2b_invoices
  for each row execute function public.guard_b2b_invoice_insert();

-- Guard invoice UPDATE:
--   - Blocks changing parties, connection_id, id
--   - Blocks users from setting/altering created_by, created_at, sent_at,
--     confirmed_at, confirmed_by, disputed_at, disputed_by (except Postgres
--     ON DELETE SET NULL clearing user FKs after auth.users deletion)
--   - Only sender may edit amounts/dates/tax_note while status = 'draft'
--   - Only receiver may set dispute_reason when transitioning to 'disputed'
--     on an accepted connection
create or replace function public.guard_b2b_invoice_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_sender boolean := public.is_business_member(old.sender_business_id);
  is_receiver boolean := public.is_business_member(old.receiver_business_id);
  clearing_deleted_user boolean := false;
  only_user_fks_changed boolean := false;
begin
  if new.id <> old.id
     or new.sender_business_id <> old.sender_business_id
     or new.receiver_business_id <> old.receiver_business_id
     or new.connection_id <> old.connection_id then
    raise exception 'Invoice parties and connection_id cannot be changed.';
  end if;

  if not public.connection_matches_parties(new.connection_id, new.sender_business_id, new.receiver_business_id, false) then
    raise exception 'connection_id does not match the invoice sender and receiver.';
  end if;

  -- Check if this UPDATE is strictly Postgres ON DELETE SET NULL clearing a deleted user FK
  if new.created_by is distinct from old.created_by then
    if old.created_by is not null
       and new.created_by is null
       and not exists (select 1 from auth.users u where u.id = old.created_by) then
      clearing_deleted_user := true;
    else
      raise exception 'created_by cannot be changed.';
    end if;
  end if;

  if new.confirmed_by is distinct from old.confirmed_by then
    if old.confirmed_by is not null
       and new.confirmed_by is null
       and not exists (select 1 from auth.users u where u.id = old.confirmed_by) then
      clearing_deleted_user := true;
    else
      raise exception 'confirmed_by is managed by the system and cannot be changed.';
    end if;
  end if;

  if new.disputed_by is distinct from old.disputed_by then
    if old.disputed_by is not null
       and new.disputed_by is null
       and not exists (select 1 from auth.users u where u.id = old.disputed_by) then
      clearing_deleted_user := true;
    else
      raise exception 'disputed_by is managed by the system and cannot be changed.';
    end if;
  end if;

  -- Strictly immutable/system-managed timestamps
  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be changed.';
  end if;
  if new.sent_at is distinct from old.sent_at then
    raise exception 'sent_at is managed by the system and cannot be changed.';
  end if;
  if new.confirmed_at is distinct from old.confirmed_at then
    raise exception 'confirmed_at is managed by the system and cannot be changed.';
  end if;
  if new.disputed_at is distinct from old.disputed_at then
    raise exception 'disputed_at is managed by the system and cannot be changed.';
  end if;

  -- Detect pure ON DELETE SET NULL housekeeping update so we skip bumping updated_at
  only_user_fks_changed := (
    clearing_deleted_user
    and new.status = old.status
    and new.invoice_number = old.invoice_number
    and new.title = old.title
    and new.currency = old.currency
    and new.issue_date = old.issue_date
    and new.due_date = old.due_date
    and new.line_items is not distinct from old.line_items
    and new.subtotal = old.subtotal
    and new.vat_rate = old.vat_rate
    and new.vat_amount = old.vat_amount
    and new.wht_rate = old.wht_rate
    and new.wht_amount = old.wht_amount
    and new.gross_total = old.gross_total
    and new.net_payable = old.net_payable
    and new.tax_note is not distinct from old.tax_note
    and new.dispute_reason is not distinct from old.dispute_reason
  );
  if only_user_fks_changed then
    return new;
  end if;

  -- Sender-draft-only fields (now explicitly includes tax_note)
  if (new.invoice_number is distinct from old.invoice_number
      or new.title is distinct from old.title
      or new.line_items is distinct from old.line_items
      or new.subtotal is distinct from old.subtotal
      or new.vat_rate is distinct from old.vat_rate
      or new.vat_amount is distinct from old.vat_amount
      or new.wht_rate is distinct from old.wht_rate
      or new.wht_amount is distinct from old.wht_amount
      or new.gross_total is distinct from old.gross_total
      or new.net_payable is distinct from old.net_payable
      or new.due_date is distinct from old.due_date
      or new.issue_date is distinct from old.issue_date
      or new.currency is distinct from old.currency
      or new.tax_note is distinct from old.tax_note) then
    if not (is_sender and old.status = 'draft') then
      raise exception 'Only the sender can edit a draft invoice or its tax_note.';
    end if;
  end if;

  -- Receiver-only dispute_reason (only when transitioning to disputed)
  if new.dispute_reason is distinct from old.dispute_reason then
    if not (is_receiver and new.status = 'disputed' and old.status in ('sent', 'confirmed')) then
      raise exception 'Only the receiving business can set dispute_reason when disputing an invoice.';
    end if;
  end if;

  -- Status transitions (trigger sets sent_at, confirmed_at/by, disputed_at/by)
  if new.status <> old.status then
    if new.status = 'sent' then
      if not (is_sender and old.status in ('draft', 'disputed')) then
        raise exception 'Only the sender can send this invoice.';
      end if;
      if not public.connection_matches_parties(new.connection_id, new.sender_business_id, new.receiver_business_id, true) then
        raise exception 'Both businesses must have an active accepted connection before sending invoices.';
      end if;
      new.sent_at := coalesce(old.sent_at, now());
    elsif new.status = 'confirmed' then
      if not (is_receiver and old.status = 'sent') then
        raise exception 'Only the receiving business can confirm a sent invoice.';
      end if;
      if not public.connection_matches_parties(new.connection_id, new.sender_business_id, new.receiver_business_id, true) then
        raise exception 'Cannot confirm an invoice after the connection has been revoked.';
      end if;
      new.confirmed_at := now();
      new.confirmed_by := auth.uid();
    elsif new.status = 'disputed' then
      if not (is_receiver and old.status in ('sent', 'confirmed')) then
        raise exception 'Only the receiving business can dispute this invoice.';
      end if;
      if not public.connection_matches_parties(new.connection_id, new.sender_business_id, new.receiver_business_id, true) then
        raise exception 'Cannot dispute an invoice after the connection has been revoked.';
      end if;
      new.disputed_at := now();
      new.disputed_by := auth.uid();
    elsif new.status = 'void' then
      if not (is_sender and old.status in ('sent', 'disputed')) then
        raise exception 'Only the sender can void a sent or disputed invoice. Delete drafts instead.';
      end if;
      if not public.connection_matches_parties(new.connection_id, new.sender_business_id, new.receiver_business_id, true) then
        raise exception 'Cannot void a shared invoice after the connection has been revoked.';
      end if;
    else
      raise exception 'Invalid invoice status transition.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_b2b_invoice_update on public.b2b_invoices;
create trigger trg_guard_b2b_invoice_update
  before update on public.b2b_invoices
  for each row execute function public.guard_b2b_invoice_update();

-- Guard comments: author_business_id must be sender or receiver & connection accepted
create or replace function public.guard_b2b_comment_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_invoice_party(new.invoice_id, new.author_business_id) then
    raise exception 'Comment author business must be the invoice sender or receiver.';
  end if;
  if not public.connection_matches_parties(
    (select i.connection_id from public.b2b_invoices i where i.id = new.invoice_id),
    (select i.sender_business_id from public.b2b_invoices i where i.id = new.invoice_id),
    (select i.receiver_business_id from public.b2b_invoices i where i.id = new.invoice_id),
    true
  ) then
    raise exception 'Comments cannot be added after the connection has been revoked.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_b2b_comment_insert on public.b2b_invoice_comments;
create trigger trg_guard_b2b_comment_insert
  before insert on public.b2b_invoice_comments
  for each row execute function public.guard_b2b_comment_insert();

-- Guard attachments: uploaded_by_business_id must be sender or receiver,
-- storage_path must live under invoice_id folder, and connection accepted
create or replace function public.guard_b2b_attachment_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_invoice_party(new.invoice_id, new.uploaded_by_business_id) then
    raise exception 'Attachment uploader business must be the invoice sender or receiver.';
  end if;
  if not (new.storage_path like (new.invoice_id::text || '/%')) then
    raise exception 'Attachment storage_path must be stored inside the invoice folder.';
  end if;
  if not public.connection_matches_parties(
    (select i.connection_id from public.b2b_invoices i where i.id = new.invoice_id),
    (select i.sender_business_id from public.b2b_invoices i where i.id = new.invoice_id),
    (select i.receiver_business_id from public.b2b_invoices i where i.id = new.invoice_id),
    true
  ) then
    raise exception 'Attachments cannot be added after the connection has been revoked.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_b2b_attachment_insert on public.b2b_invoice_attachments;
create trigger trg_guard_b2b_attachment_insert
  before insert on public.b2b_invoice_attachments
  for each row execute function public.guard_b2b_attachment_insert();

-- Guard connection accept/decline/revoke/reconnect & handle ON DELETE SET NULL cleanly
create or replace function public.guard_b2b_connection_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  clearing_deleted_user boolean := false;
  is_reconnecting boolean := (old.status in ('declined', 'revoked') and new.status = 'pending');
  caller_is_requester boolean := public.is_business_member(old.requester_business_id);
  caller_is_recipient boolean := public.is_business_member(old.recipient_business_id);
  inviter_is_requester boolean := false;
  inviter_is_recipient boolean := false;
begin
  if new.id <> old.id
     or new.requester_business_id <> old.requester_business_id
     or new.recipient_business_id <> old.recipient_business_id then
    raise exception 'Connection businesses cannot be changed.';
  end if;

  if new.requested_by is distinct from old.requested_by then
    if is_reconnecting then
      if auth.uid() is not null then
        if new.requested_by is distinct from auth.uid() then
          raise exception 'requested_by must match the signed-in user when reconnecting.';
        end if;
      elsif new.requested_by is null or not exists (
        select 1 from public.business_members m
        where m.user_id = new.requested_by
          and m.business_id in (old.requester_business_id, old.recipient_business_id)
      ) then
        raise exception 'requested_by must belong to one of the connected businesses when reconnecting.';
      end if;
    elsif old.requested_by is not null
          and new.requested_by is null
          and not exists (select 1 from auth.users u where u.id = old.requested_by) then
      clearing_deleted_user := true;
    else
      raise exception 'requested_by cannot be changed.';
    end if;
  end if;

  if new.responded_by is distinct from old.responded_by then
    if old.responded_by is not null
       and new.responded_by is null
       and not exists (select 1 from auth.users u where u.id = old.responded_by) then
      clearing_deleted_user := true;
    else
      raise exception 'responded_by is managed by the system and cannot be changed.';
    end if;
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception 'created_at cannot be changed.';
  end if;

  if new.accepted_at is distinct from old.accepted_at then
    raise exception 'accepted_at is managed by the system and cannot be changed.';
  end if;

  if clearing_deleted_user and new.status = old.status then
    return new;
  end if;

  if new.status <> old.status then
    if new.status = 'pending' and old.status in ('declined', 'revoked') then
      -- Either active business may send a new reconnect invite (mutual consent required again).
      if not (
        caller_is_requester
        or caller_is_recipient
        or (
          auth.uid() is null
          and new.requested_by is not null
          and exists (
            select 1 from public.business_members m
            where m.user_id = new.requested_by
              and m.business_id in (old.requester_business_id, old.recipient_business_id)
          )
        )
      ) then
        raise exception 'Not authorized to reconnect these businesses.';
      end if;

      if exists (
        select 1 from public.businesses b
        where b.id in (old.requester_business_id, old.recipient_business_id)
          and b.owner_deleted_at is not null
      ) or not exists (
        select 1 from public.business_members m where m.business_id = old.requester_business_id
      ) or not exists (
        select 1 from public.business_members m where m.business_id = old.recipient_business_id
      ) then
        raise exception 'Cannot reconnect because one of the business accounts has been deleted.';
      end if;

      if auth.uid() is not null then
        new.requested_by := auth.uid();
      end if;
      new.responded_by := null;
      new.accepted_at := null;
    elsif new.status in ('accepted', 'declined') then
      if old.status <> 'pending' then
        raise exception 'Only a pending invitation can be accepted or declined.';
      end if;

      inviter_is_requester := (
        old.requested_by is null
        or exists (
          select 1 from public.business_members m
          where m.business_id = old.requester_business_id
            and m.user_id = old.requested_by
        )
      );
      inviter_is_recipient := (
        old.requested_by is not null
        and exists (
          select 1 from public.business_members m
          where m.business_id = old.recipient_business_id
            and m.user_id = old.requested_by
        )
      );

      if not (
        auth.uid() is not null
        and auth.uid() is distinct from old.requested_by
        and (
          (caller_is_recipient and not inviter_is_recipient)
          or (caller_is_requester and not inviter_is_requester)
        )
      ) then
        raise exception 'Only the invited business can accept or decline this invitation.';
      end if;
      new.responded_by := auth.uid();
      if new.status = 'accepted' then
        new.accepted_at := now();
      end if;
    elsif new.status = 'revoked' then
      if not (
        old.status in ('pending', 'accepted')
        and (
          caller_is_requester
          or caller_is_recipient
          or (
            auth.uid() is null
            and (
              not exists (select 1 from public.business_members m where m.business_id = old.requester_business_id)
              or not exists (select 1 from public.business_members m where m.business_id = old.recipient_business_id)
            )
          )
        )
      ) then
        raise exception 'Not authorized to revoke this connection.';
      end if;
    else
      raise exception 'Invalid connection status transition.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_b2b_connection_update on public.business_connections;
create trigger trg_guard_b2b_connection_update
  before update on public.business_connections
  for each row execute function public.guard_b2b_connection_update();

-- Clean account-deletion handler: preserves partner invoices, comments,
-- attachments, and audit history while scrubbing the deleted user's personal
-- contact details and revoking open connections on any business with no
-- remaining members.
create or replace function public.handle_deleted_user_b2b()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  biz_rec record;
begin
  -- business_members rows for old.id are already deleted via ON DELETE CASCADE
  -- and owner_user_id is set to NULL via ON DELETE SET NULL on AFTER DELETE.
  for biz_rec in
    select b.id
    from public.businesses b
    where b.owner_user_id is null
      and b.owner_deleted_at is null
      and not exists (
        select 1 from public.business_members m where m.business_id = b.id
      )
  loop
    update public.businesses
    set contact_email = 'deleted-' || left(biz_rec.id::text, 8) || '@deleted.invalid',
        address = null,
        owner_deleted_at = now()
    where id = biz_rec.id;

    update public.business_connections
    set status = 'revoked'
    where (requester_business_id = biz_rec.id or recipient_business_id = biz_rec.id)
      and status in ('pending', 'accepted');
  end loop;

  return old;
end;
$$;

drop trigger if exists trg_handle_deleted_user_b2b on auth.users;
create trigger trg_handle_deleted_user_b2b
  after delete on auth.users
  for each row execute function public.handle_deleted_user_b2b();

-- Immutable audit triggers (SECURITY DEFINER so history cannot be skipped)
create or replace function public.log_b2b_connection_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.b2b_audit_log (
      entity_type, entity_id, connection_id, sender_business_id, receiver_business_id,
      actor_user_id, action, summary, changes
    ) values (
      'connection', new.id, new.id, new.requester_business_id, new.recipient_business_id,
      auth.uid(), 'invite_sent', 'Invitation sent to connect businesses.',
      jsonb_build_object('status', new.status)
    );
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.b2b_audit_log (
      entity_type, entity_id, connection_id, sender_business_id, receiver_business_id,
      actor_user_id, action, summary, changes
    ) values (
      'connection', new.id, new.id, new.requester_business_id, new.recipient_business_id,
      auth.uid(),
      case
        when new.status = 'pending' and old.status in ('declined', 'revoked') then 'reconnect_requested'
        else 'connection_' || new.status
      end,
      case
        when new.status = 'pending' and old.status in ('declined', 'revoked') then 'Reconnection invitation sent.'
        else 'Connection status changed from ' || old.status || ' to ' || new.status || '.'
      end,
      jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_b2b_connection_audit on public.business_connections;
create trigger trg_log_b2b_connection_audit
  after insert or update on public.business_connections
  for each row execute function public.log_b2b_connection_audit();

create or replace function public.log_b2b_invoice_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.b2b_audit_log (
      entity_type, entity_id, invoice_id, connection_id, sender_business_id, receiver_business_id,
      actor_user_id, action, summary, changes
    ) values (
      'invoice', new.id, new.id, new.connection_id, new.sender_business_id, new.receiver_business_id,
      auth.uid(), 'invoice_created',
      'Draft invoice ' || new.invoice_number || ' created.',
      jsonb_build_object('status', new.status, 'net_payable', new.net_payable, 'currency', new.currency)
    );
  elsif tg_op = 'UPDATE' then
    -- Skip noise when ON DELETE SET NULL clears deleted auth.users FK columns
    if new.status = old.status and new.updated_at = old.updated_at then
      return new;
    end if;

    insert into public.b2b_audit_log (
      entity_type, entity_id, invoice_id, connection_id, sender_business_id, receiver_business_id,
      actor_user_id, action, summary, changes
    ) values (
      'invoice', new.id, new.id, new.connection_id, new.sender_business_id, new.receiver_business_id,
      auth.uid(),
      case when new.status <> old.status then 'invoice_' || new.status else 'invoice_updated' end,
      case
        when new.status <> old.status then 'Invoice ' || new.invoice_number || ' moved from ' || old.status || ' to ' || new.status || '.'
        else 'Invoice ' || new.invoice_number || ' details updated.'
      end,
      jsonb_build_object(
        'status_from', old.status,
        'status_to', new.status,
        'vat_rate', new.vat_rate,
        'wht_rate', new.wht_rate,
        'net_payable', new.net_payable,
        'dispute_reason', new.dispute_reason
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_b2b_invoice_audit on public.b2b_invoices;
create trigger trg_log_b2b_invoice_audit
  after insert or update on public.b2b_invoices
  for each row execute function public.log_b2b_invoice_audit();

create or replace function public.log_b2b_comment_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.b2b_invoices%rowtype;
begin
  select * into inv from public.b2b_invoices where id = new.invoice_id;
  insert into public.b2b_audit_log (
    entity_type, entity_id, invoice_id, connection_id, sender_business_id, receiver_business_id,
    actor_user_id, action, summary, changes
  ) values (
    'comment', new.id, inv.id, inv.connection_id, inv.sender_business_id, inv.receiver_business_id,
    auth.uid(), 'comment_added', 'Comment added to invoice ' || inv.invoice_number || '.',
    jsonb_build_object('comment_id', new.id)
  );
  return new;
end;
$$;

drop trigger if exists trg_log_b2b_comment_audit on public.b2b_invoice_comments;
create trigger trg_log_b2b_comment_audit
  after insert on public.b2b_invoice_comments
  for each row execute function public.log_b2b_comment_audit();

create or replace function public.log_b2b_attachment_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.b2b_invoices%rowtype;
begin
  select * into inv from public.b2b_invoices where id = new.invoice_id;
  insert into public.b2b_audit_log (
    entity_type, entity_id, invoice_id, connection_id, sender_business_id, receiver_business_id,
    actor_user_id, action, summary, changes
  ) values (
    'attachment', new.id, inv.id, inv.connection_id, inv.sender_business_id, inv.receiver_business_id,
    auth.uid(), 'attachment_added',
    'Attached ' || replace(new.attachment_type, '_', ' ') || ' (' || new.file_name || ').',
    jsonb_build_object('attachment_type', new.attachment_type, 'file_name', new.file_name)
  );
  return new;
end;
$$;

drop trigger if exists trg_log_b2b_attachment_audit on public.b2b_invoice_attachments;
create trigger trg_log_b2b_attachment_audit
  after insert on public.b2b_invoice_attachments
  for each row execute function public.log_b2b_attachment_audit();

-- ============================================================================
-- Row-Level Security (RLS)
-- ============================================================================

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_connections enable row level security;
alter table public.b2b_invoices enable row level security;
alter table public.b2b_invoice_comments enable row level security;
alter table public.b2b_invoice_attachments enable row level security;
alter table public.b2b_audit_log enable row level security;

revoke update, delete, truncate on public.b2b_audit_log from anon, authenticated;

-- RLS: businesses
-- Only owners/members read their own full row (including invite_code & address).
-- Partners read ONLY safe contact fields (id, legal_name, contact_email,
-- country_code, tax_id) via public.get_partner_businesses(), never invite_code.
drop policy if exists "Members and partners read businesses" on public.businesses;
drop policy if exists "Members read own business" on public.businesses;
create policy "Members read own business"
  on public.businesses for select
  to authenticated
  using (
    businesses.owner_user_id = auth.uid()
    or public.is_business_member(businesses.id)
  );

drop policy if exists "Users create own business" on public.businesses;
create policy "Users create own business"
  on public.businesses for insert
  to authenticated
  with check (
    owner_user_id = auth.uid()
    and owner_deleted_at is null
  );

drop policy if exists "Owners update own business" on public.businesses;
create policy "Owners update own business"
  on public.businesses for update
  to authenticated
  using (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

-- RLS: business_members
drop policy if exists "Members read own memberships" on public.business_members;
create policy "Members read own memberships"
  on public.business_members for select
  to authenticated
  using (user_id = auth.uid() or public.is_business_member(business_id));

-- RLS: business_connections
drop policy if exists "Parties read connections" on public.business_connections;
create policy "Parties read connections"
  on public.business_connections for select
  to authenticated
  using (
    public.is_business_member(requester_business_id)
    or public.is_business_member(recipient_business_id)
  );

drop policy if exists "Requester inserts connection" on public.business_connections;
create policy "Requester inserts connection"
  on public.business_connections for insert
  to authenticated
  with check (
    status = 'pending'
    and requested_by = auth.uid()
    and public.is_business_member(requester_business_id)
    and requester_business_id <> recipient_business_id
  );

drop policy if exists "Parties update connection" on public.business_connections;
create policy "Parties update connection"
  on public.business_connections for update
  to authenticated
  using (
    public.is_business_member(requester_business_id)
    or public.is_business_member(recipient_business_id)
  )
  with check (
    public.is_business_member(requester_business_id)
    or public.is_business_member(recipient_business_id)
  );

-- RLS: b2b_invoices
drop policy if exists "Parties read authorized invoices" on public.b2b_invoices;
create policy "Parties read authorized invoices"
  on public.b2b_invoices for select
  to authenticated
  using (
    public.can_read_b2b_invoice_row(connection_id, sender_business_id, receiver_business_id, status)
  );

drop policy if exists "Sender creates draft invoice" on public.b2b_invoices;
create policy "Sender creates draft invoice"
  on public.b2b_invoices for insert
  to authenticated
  with check (
    status = 'draft'
    and created_by = auth.uid()
    and public.is_business_member(sender_business_id)
    and public.connection_matches_parties(connection_id, sender_business_id, receiver_business_id, true)
  );

drop policy if exists "Parties update invoice per trigger guard" on public.b2b_invoices;
create policy "Parties update invoice per trigger guard"
  on public.b2b_invoices for update
  to authenticated
  using (
    public.can_read_b2b_invoice_row(connection_id, sender_business_id, receiver_business_id, status)
  )
  with check (
    public.can_read_b2b_invoice_row(connection_id, sender_business_id, receiver_business_id, status)
  );

drop policy if exists "Sender deletes draft invoice" on public.b2b_invoices;
create policy "Sender deletes draft invoice"
  on public.b2b_invoices for delete
  to authenticated
  using (status = 'draft' and public.is_business_member(sender_business_id));

-- RLS: b2b_invoice_comments
drop policy if exists "Parties read invoice comments" on public.b2b_invoice_comments;
create policy "Parties read invoice comments"
  on public.b2b_invoice_comments for select
  to authenticated
  using (public.can_access_b2b_invoice(invoice_id));

drop policy if exists "Parties insert invoice comments" on public.b2b_invoice_comments;
create policy "Parties insert invoice comments"
  on public.b2b_invoice_comments for insert
  to authenticated
  with check (
    author_user_id = auth.uid()
    and public.is_business_member(author_business_id)
    and public.is_invoice_party(invoice_id, author_business_id)
    and public.can_collaborate_on_b2b_invoice(invoice_id)
  );

-- RLS: b2b_invoice_attachments
drop policy if exists "Parties read invoice attachments" on public.b2b_invoice_attachments;
create policy "Parties read invoice attachments"
  on public.b2b_invoice_attachments for select
  to authenticated
  using (public.can_access_b2b_invoice(invoice_id));

drop policy if exists "Parties insert invoice attachments" on public.b2b_invoice_attachments;
create policy "Parties insert invoice attachments"
  on public.b2b_invoice_attachments for insert
  to authenticated
  with check (
    uploaded_by_user_id = auth.uid()
    and public.is_business_member(uploaded_by_business_id)
    and public.is_invoice_party(invoice_id, uploaded_by_business_id)
    and public.can_collaborate_on_b2b_invoice(invoice_id)
  );

drop policy if exists "Uploader deletes attachment on draft only" on public.b2b_invoice_attachments;
create policy "Uploader deletes attachment on draft only"
  on public.b2b_invoice_attachments for delete
  to authenticated
  using (
    uploaded_by_user_id = auth.uid()
    and exists (
      select 1 from public.b2b_invoices i
      where i.id = invoice_id and i.status = 'draft'
    )
  );

-- RLS: b2b_audit_log
-- Rows with NULL invoice_id are allowed ONLY when entity_type = 'connection',
-- so deleted draft invoices never become visible to the receiver.
drop policy if exists "Parties read relevant audit logs" on public.b2b_audit_log;
create policy "Parties read relevant audit logs"
  on public.b2b_audit_log for select
  to authenticated
  using (
    (invoice_id is not null and public.can_access_b2b_invoice(invoice_id))
    or (
      entity_type = 'connection'
      and invoice_id is null
      and (
        (sender_business_id is not null and public.is_business_member(sender_business_id))
        or (receiver_business_id is not null and public.is_business_member(receiver_business_id))
      )
    )
  );

-- 7. Private Supabase Storage bucket for B2B credit notes & receipts (max 5 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'b2b-attachments',
  'b2b-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "B2B parties upload invoice attachments" on storage.objects;
create policy "B2B parties upload invoice attachments"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'b2b-attachments'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.can_collaborate_on_b2b_invoice(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "B2B parties view invoice attachments" on storage.objects;
create policy "B2B parties view invoice attachments"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'b2b-attachments'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.can_access_b2b_invoice(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "B2B uploader deletes draft attachment" on storage.objects;
create policy "B2B uploader deletes draft attachment"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'b2b-attachments'
    and owner = auth.uid()
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and exists (
      select 1 from public.b2b_invoices i
      where i.id = ((storage.foldername(name))[1])::uuid and i.status = 'draft'
    )
  );
