-- Run this SQL in your Supabase Dashboard -> SQL Editor to create the feedback table with strict Row Level Security.
-- Users cannot read anyone else's feedback. Only the Noryva server (using SUPABASE_SERVICE_ROLE_KEY)
-- can insert validated feedback and allow admins to view/resolve entries via /api/admin/feedback.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null references auth.users(id) on delete set null,
  type text not null check (type in ('Suggestion', 'Problem', 'Praise')),
  rating integer not null check (rating between 1 and 5),
  message text not null check (char_length(message) between 10 and 2000),
  email text null check (email is null or char_length(email) <= 160),
  status text not null default 'open' check (status in ('open', 'resolved')),
  source text not null default 'web' check (char_length(source) <= 32),
  created_at timestamptz not null default now(),
  resolved_at timestamptz null,
  resolved_by text null check (resolved_by is null or char_length(resolved_by) <= 64)
);

-- Enable Row Level Security (RLS)
alter table public.feedback enable row level security;

-- Lock down direct client access:
-- Do NOT grant SELECT, UPDATE, or DELETE policies to anon or authenticated roles,
-- so users can never read, modify, or delete anyone else's feedback.
revoke all on public.feedback from anon, authenticated;

-- Helpful indexes for admin triage
create index if not exists idx_feedback_status_created
  on public.feedback (status, created_at desc);

create index if not exists idx_feedback_user_id
  on public.feedback (user_id);
