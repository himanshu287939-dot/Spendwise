-- ============================================================================
-- SpendWise — Savings Challenge Hub
-- Migration: 002_profiles_and_realtime.sql
--
-- Adds:
--   1. public.user_profiles (linked 1:1 to auth.users with strict RLS)
--   2. Automatic profile creation/sync trigger on auth.users
--   3. Supabase Realtime publication for cross-device live sync
--   4. Explicit RPC privilege hardening (authenticated only; revoke anon/public)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. user_profiles
-- ----------------------------------------------------------------------------
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  phone text,
  full_name text check (full_name is null or char_length(full_name) <= 120),
  avatar_url text,
  default_currency text not null default 'INR' check (default_currency in ('INR', 'USD', 'EUR', 'GBP')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.handle_savings_updated_at();

alter table public.user_profiles enable row level security;

drop policy if exists "Users can view own profile" on public.user_profiles;
create policy "Users can view own profile"
  on public.user_profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.user_profiles;
create policy "Users can insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.user_profiles;
create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users can delete own profile" on public.user_profiles;
create policy "Users can delete own profile"
  on public.user_profiles for delete
  using (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- 2. Auto-create / refresh user_profiles when a user signs up via Google,
--    Email, or Phone OTP.
-- ----------------------------------------------------------------------------
create or replace function public.handle_spendwise_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, phone, full_name, avatar_url)
  values (
    new.id,
    new.email,
    new.phone,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture')
  )
  on conflict (id) do update
    set email = coalesce(excluded.email, public.user_profiles.email),
        phone = coalesce(excluded.phone, public.user_profiles.phone),
        full_name = coalesce(excluded.full_name, public.user_profiles.full_name),
        avatar_url = coalesce(excluded.avatar_url, public.user_profiles.avatar_url),
        updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_spendwise on auth.users;
create trigger on_auth_user_created_spendwise
  after insert on auth.users
  for each row execute function public.handle_spendwise_new_user();

-- ----------------------------------------------------------------------------
-- 3. Enable Supabase Realtime for live cross-device synchronization
--    (idempotent — safe to run repeatedly)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'savings_challenges'
    ) then
      alter publication supabase_realtime add table public.savings_challenges;
    end if;

    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'savings_contributions'
    ) then
      alter publication supabase_realtime add table public.savings_contributions;
    end if;

    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'savings_reminders'
    ) then
      alter publication supabase_realtime add table public.savings_reminders;
    end if;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 4. Explicit RPC privilege hardening
-- ----------------------------------------------------------------------------
revoke all on function public.record_savings_contribution(uuid, numeric, date, text, text, boolean) from public, anon;
grant execute on function public.record_savings_contribution(uuid, numeric, date, text, text, boolean) to authenticated;

revoke all on function public.restart_savings_challenge(uuid) from public, anon;
grant execute on function public.restart_savings_challenge(uuid) to authenticated;

revoke all on function public.sync_challenge_actual_saved() from public, anon, authenticated;
revoke all on function public.handle_spendwise_new_user() from public, anon, authenticated;
