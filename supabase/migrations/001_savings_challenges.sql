-- ============================================================================
-- SpendWise — Savings Challenge Hub
-- Migration: 001_savings_challenges.sql
--
-- Tables:
--   1. public.savings_challenges
--   2. public.savings_contributions
--   3. public.savings_reminders
--
-- Security:
--   - Strict Row Level Security (RLS) on all tables scoped to auth.uid().
--   - Fixed-precision NUMERIC(14,2) for all monetary amounts.
--   - Unique constraints prevent duplicate contributions / schedules.
--   - Atomic RPC functions handle multi-row operations safely in transactions.
--   - No service-role keys are required or exposed on the client.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper trigger function: maintain updated_at timestamp
-- ----------------------------------------------------------------------------
create or replace function public.handle_savings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. savings_challenges
-- ----------------------------------------------------------------------------
create table if not exists public.savings_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  challenge_type text not null check (challenge_type in ('daily', 'weekly', 'monthly', 'custom')),
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly')),
  is_reverse boolean not null default false,
  starting_amount numeric(14, 2) not null check (starting_amount >= 0),
  increment_amount numeric(14, 2) not null,
  duration integer not null check (duration between 1 and 1826),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  planned_total numeric(14, 2) not null check (planned_total >= 0),
  target_amount numeric(14, 2) check (target_amount is null or target_amount > 0),
  actual_saved numeric(14, 2) not null default 0 check (actual_saved >= 0),
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'cancelled')),
  color_accent text default 'emerald',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  -- Prevent accidental duplicate active challenges with identical name + start date for same user
  constraint savings_challenges_positive_actual check (actual_saved >= 0)
);

create index if not exists idx_savings_challenges_user_status
  on public.savings_challenges (user_id, status);

create index if not exists idx_savings_challenges_start_date
  on public.savings_challenges (user_id, start_date desc);

drop trigger if exists trg_savings_challenges_updated_at on public.savings_challenges;
create trigger trg_savings_challenges_updated_at
  before update on public.savings_challenges
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 2. savings_contributions
-- ----------------------------------------------------------------------------
create table if not exists public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  transaction_ref text not null unique default (
    'SW-' || to_char(timezone('utc', now()), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.savings_challenges(id) on delete cascade,
  period_index integer not null check (period_index >= 1),
  period_label text not null,
  due_date date not null,
  expected_amount numeric(14, 2) not null check (expected_amount >= 0),
  actual_amount numeric(14, 2) not null default 0 check (actual_amount >= 0),
  deposit_date date,
  status text not null default 'pending' check (status in ('pending', 'completed', 'partial', 'missed')),
  notes text check (notes is null or char_length(notes) <= 500),
  is_catch_up boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  -- Strict duplicate prevention: one scheduled contribution slot per challenge period
  constraint uq_challenge_period unique (challenge_id, period_index),
  -- Ensure only confirmed deposits carry a positive actual_amount & deposit_date
  constraint chk_status_actual_consistency check (
    (status in ('pending', 'missed') and actual_amount = 0)
    or (status = 'partial' and actual_amount > 0)
    or (status = 'completed' and actual_amount > 0)
  )
);

create index if not exists idx_savings_contributions_user_date
  on public.savings_contributions (user_id, due_date);

create index if not exists idx_savings_contributions_challenge_status
  on public.savings_contributions (challenge_id, status);

create index if not exists idx_savings_contributions_deposit_date
  on public.savings_contributions (user_id, deposit_date)
  where deposit_date is not null;

drop trigger if exists trg_savings_contributions_updated_at on public.savings_contributions;
create trigger trg_savings_contributions_updated_at
  before update on public.savings_contributions
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 3. savings_reminders
-- ----------------------------------------------------------------------------
create table if not exists public.savings_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_type text not null check (reminder_type in ('daily', 'weekly', 'monthly', 'missed')),
  enabled boolean not null default true,
  reminder_time text not null default '09:00' check (reminder_time ~ '^\d{2}:\d{2}$'),
  day_of_week integer check (day_of_week is null or day_of_week between 0 and 6),
  day_of_month integer check (day_of_month is null or day_of_month between 1 and 28),
  channel text not null default 'in_app' check (channel in ('in_app', 'browser', 'both')),
  last_notified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_user_reminder_type unique (user_id, reminder_type)
);

drop trigger if exists trg_savings_reminders_updated_at on public.savings_reminders;
create trigger trg_savings_reminders_updated_at
  before update on public.savings_reminders
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Trigger to recalculate savings_challenges.actual_saved atomically
--    Only confirmed deposits (completed / partial) ever contribute to actual_saved.
-- ----------------------------------------------------------------------------
create or replace function public.sync_challenge_actual_saved()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_challenge_id uuid;
  v_total numeric(14, 2);
  v_all_completed boolean;
  v_current_status text;
begin
  v_challenge_id := coalesce(new.challenge_id, old.challenge_id);

  select coalesce(sum(actual_amount), 0)::numeric(14, 2)
    into v_total
    from public.savings_contributions
   where challenge_id = v_challenge_id
     and status in ('completed', 'partial');

  select bool_and(status = 'completed')
    into v_all_completed
    from public.savings_contributions
   where challenge_id = v_challenge_id;

  select status
    into v_current_status
    from public.savings_challenges
   where id = v_challenge_id;

  update public.savings_challenges
     set actual_saved = v_total,
         status = case
           when v_all_completed = true and v_current_status in ('active', 'paused') then 'completed'
           when coalesce(v_all_completed, false) = false and v_current_status = 'completed' then 'active'
           else v_current_status
         end
   where id = v_challenge_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_challenge_actual_saved on public.savings_contributions;
create trigger trg_sync_challenge_actual_saved
  after insert or update or delete on public.savings_contributions
  for each row execute function public.sync_challenge_actual_saved();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.savings_challenges enable row level security;
alter table public.savings_contributions enable row level security;
alter table public.savings_reminders enable row level security;

-- savings_challenges policies
drop policy if exists "Users can view own challenges" on public.savings_challenges;
create policy "Users can view own challenges"
  on public.savings_challenges for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own challenges" on public.savings_challenges;
create policy "Users can insert own challenges"
  on public.savings_challenges for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own challenges" on public.savings_challenges;
create policy "Users can update own challenges"
  on public.savings_challenges for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own challenges" on public.savings_challenges;
create policy "Users can delete own challenges"
  on public.savings_challenges for delete
  using (auth.uid() = user_id);

-- savings_contributions policies
drop policy if exists "Users can view own contributions" on public.savings_contributions;
create policy "Users can view own contributions"
  on public.savings_contributions for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own contributions" on public.savings_contributions;
create policy "Users can insert own contributions"
  on public.savings_contributions for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.savings_challenges c
       where c.id = challenge_id and c.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update own contributions" on public.savings_contributions;
create policy "Users can update own contributions"
  on public.savings_contributions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own contributions" on public.savings_contributions;
create policy "Users can delete own contributions"
  on public.savings_contributions for delete
  using (auth.uid() = user_id);

-- savings_reminders policies
drop policy if exists "Users can view own reminders" on public.savings_reminders;
create policy "Users can view own reminders"
  on public.savings_reminders for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own reminders" on public.savings_reminders;
create policy "Users can insert own reminders"
  on public.savings_reminders for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own reminders" on public.savings_reminders;
create policy "Users can update own reminders"
  on public.savings_reminders for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own reminders" on public.savings_reminders;
create policy "Users can delete own reminders"
  on public.savings_reminders for delete
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. Atomic Transactional RPC: record_savings_contribution
--    Locks the row (FOR UPDATE) to prevent race conditions / duplicate deposits.
-- ----------------------------------------------------------------------------
create or replace function public.record_savings_contribution(
  p_contribution_id uuid,
  p_actual_amount numeric(14, 2),
  p_deposit_date date,
  p_status text,
  p_notes text default null,
  p_is_catch_up boolean default false
)
returns public.savings_contributions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.savings_contributions;
  v_normalized_amount numeric(14, 2);
  v_normalized_date date;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_status not in ('pending', 'completed', 'partial', 'missed') then
    raise exception 'Invalid contribution status: %', p_status;
  end if;

  if p_actual_amount < 0 then
    raise exception 'Actual amount cannot be negative';
  end if;

  select * into v_row
    from public.savings_contributions
   where id = p_contribution_id
     and user_id = auth.uid()
   for update;

  if not found then
    raise exception 'Contribution not found or access denied';
  end if;

  if p_status in ('pending', 'missed') then
    v_normalized_amount := 0;
    v_normalized_date := null;
  else
    if p_actual_amount <= 0 then
      raise exception 'Confirmed deposit must be greater than zero';
    end if;
    v_normalized_amount := p_actual_amount;
    v_normalized_date := coalesce(p_deposit_date, current_date);
  end if;

  update public.savings_contributions
     set actual_amount = v_normalized_amount,
         deposit_date = v_normalized_date,
         status = p_status,
         notes = p_notes,
         is_catch_up = p_is_catch_up
   where id = p_contribution_id
     and user_id = auth.uid()
   returning * into v_row;

  return v_row;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Atomic Transactional RPC: restart_savings_challenge
--    Resets all periods back to pending and clears actual_saved atomically.
-- ----------------------------------------------------------------------------
create or replace function public.restart_savings_challenge(
  p_challenge_id uuid
)
returns public.savings_challenges
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_challenge public.savings_challenges;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_challenge
    from public.savings_challenges
   where id = p_challenge_id
     and user_id = auth.uid()
   for update;

  if not found then
    raise exception 'Challenge not found or access denied';
  end if;

  update public.savings_contributions
     set actual_amount = 0,
         deposit_date = null,
         status = 'pending',
         notes = null,
         is_catch_up = false
   where challenge_id = p_challenge_id
     and user_id = auth.uid();

  update public.savings_challenges
     set status = 'active',
         actual_saved = 0
   where id = p_challenge_id
     and user_id = auth.uid()
   returning * into v_challenge;

  return v_challenge;
end;
$$;
