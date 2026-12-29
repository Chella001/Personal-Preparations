-- Run this in Supabase SQL Editor to create user-isolated study profiles with strict RLS
create table if not exists public.study_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  selected_exams jsonb not null default '["RRB","IFoS"]'::jsonb,
  state_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.study_profiles enable row level security;

-- Strict Row-Level Security: users can ONLY read/write their own record
create policy "Users can view own study profile"
  on public.study_profiles for select
  using (auth.uid() = user_id);

create policy "Users can insert own study profile"
  on public.study_profiles for insert
  with check (auth.uid() = user_id);

create policy "Users can update own study profile"
  on public.study_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
