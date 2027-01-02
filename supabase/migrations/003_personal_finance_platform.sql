-- ============================================================================
-- SpendWise — Personal Finance Management Platform
-- Migration: 003_personal_finance_platform.sql
--
-- Preserves all existing Savings Challenge tables (001 & 002) untouched.
-- Adds full personal finance tables, strict RLS, Storage bucket policies,
-- duplicate-safe notification keys, and Realtime publication.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. finance_categories (Default + Custom Expense & Income Categories)
-- ----------------------------------------------------------------------------
create table if not exists public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('expense', 'income')),
  icon text not null default 'Tag',
  color text not null default '#10b981',
  is_default boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_user_category_name_kind unique (user_id, name, kind)
);

drop trigger if exists trg_finance_categories_updated_at on public.finance_categories;
create trigger trg_finance_categories_updated_at
  before update on public.finance_categories
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 2. expenses
-- ----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.finance_categories(id) on delete set null,
  category_name text not null,
  subcategory text,
  title text not null check (char_length(trim(title)) between 1 and 140),
  merchant text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  expense_date date not null,
  expense_time text,
  payment_method text not null default 'UPI' check (
    payment_method in ('Cash', 'UPI', 'Debit card', 'Credit card', 'Bank transfer', 'Wallet', 'Other')
  ),
  account_name text default 'Primary Account',
  notes text check (notes is null or char_length(notes) <= 800),
  tags text[] not null default '{}',
  location_label text,
  receipt_attachment_id uuid,
  transaction_ref text,
  source text not null default 'manual' check (source in ('manual', 'receipt_scan', 'recurring')),
  recurring_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_expenses_user_date
  on public.expenses (user_id, expense_date desc);

create index if not exists idx_expenses_user_category
  on public.expenses (user_id, category_name);

create unique index if not exists uq_expenses_recurring_date
  on public.expenses (user_id, recurring_id, expense_date)
  where recurring_id is not null;

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 3. income
-- ----------------------------------------------------------------------------
create table if not exists public.income (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.finance_categories(id) on delete set null,
  category_name text not null default 'Salary',
  source text not null check (char_length(trim(source)) between 1 and 140),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  income_date date not null,
  payment_method text not null default 'Bank transfer' check (
    payment_method in ('Cash', 'UPI', 'Debit card', 'Credit card', 'Bank transfer', 'Wallet', 'Other')
  ),
  account_name text default 'Primary Account',
  notes text check (notes is null or char_length(notes) <= 800),
  is_recurring boolean not null default false,
  recurring_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_income_user_date
  on public.income (user_id, income_date desc);

create unique index if not exists uq_income_recurring_date
  on public.income (user_id, recurring_id, income_date)
  where recurring_id is not null;

drop trigger if exists trg_income_updated_at on public.income;
create trigger trg_income_updated_at
  before update on public.income
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 4. budgets
-- ----------------------------------------------------------------------------
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  category_id uuid references public.finance_categories(id) on delete set null,
  category_name text, -- null = overall monthly/weekly/custom budget
  period_type text not null check (period_type in ('monthly', 'weekly', 'custom')),
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  alert_thresholds integer[] not null default '{50,75,90,100}',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_budgets_user_active
  on public.budgets (user_id, is_active);

drop trigger if exists trg_budgets_updated_at on public.budgets;
create trigger trg_budgets_updated_at
  before update on public.budgets
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 5. recurring_transactions
-- ----------------------------------------------------------------------------
create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  title text not null check (char_length(trim(title)) between 1 and 140),
  merchant_or_source text not null default '',
  category_name text not null,
  amount numeric(14, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR', 'GBP')),
  payment_method text not null default 'UPI',
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly', 'custom')),
  interval_days integer check (interval_days is null or interval_days between 1 and 3650),
  start_date date not null,
  next_run_date date not null,
  last_run_date date,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_recurring_user_status
  on public.recurring_transactions (user_id, status, next_run_date);

drop trigger if exists trg_recurring_updated_at on public.recurring_transactions;
create trigger trg_recurring_updated_at
  before update on public.recurring_transactions
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 6. receipt_attachments
-- ----------------------------------------------------------------------------
create table if not exists public.receipt_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expense_id uuid references public.expenses(id) on delete set null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  ocr_status text not null default 'pending' check (ocr_status in ('pending', 'extracted', 'verified', 'failed')),
  ocr_provider text,
  extracted_json jsonb,
  confidence numeric(4, 3),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_receipts_user_created
  on public.receipt_attachments (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 7. notifications (Deduplicated smart budget & recurring alerts)
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('budget_alert', 'recurring', 'savings', 'system')),
  title text not null,
  message text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'danger')),
  is_read boolean not null default false,
  dedupe_key text,
  created_at timestamptz not null default timezone('utc', now()),
  constraint uq_notifications_user_dedupe unique (user_id, dedupe_key)
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 8. user_preferences
-- ----------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_currency text not null default 'INR' check (default_currency in ('INR', 'USD', 'EUR', 'GBP')),
  date_format text not null default 'DD MMM YYYY' check (date_format in ('DD MMM YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY')),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  budget_alerts_enabled boolean not null default true,
  budget_threshold_pct integer not null default 75 check (budget_threshold_pct between 10 and 100),
  recurring_auto_post boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function public.handle_savings_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Strict Row Level Security (RLS) on all tables
-- ----------------------------------------------------------------------------
alter table public.finance_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.income enable row level security;
alter table public.budgets enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.receipt_attachments enable row level security;
alter table public.notifications enable row level security;
alter table public.user_preferences enable row level security;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'finance_categories',
    'expenses',
    'income',
    'budgets',
    'recurring_transactions',
    'receipt_attachments',
    'notifications',
    'user_preferences'
  ]
  loop
    execute format('drop policy if exists "Users select own %1$s" on public.%1$s', tbl);
    execute format('create policy "Users select own %1$s" on public.%1$s for select using (auth.uid() = user_id)', tbl);

    execute format('drop policy if exists "Users insert own %1$s" on public.%1$s', tbl);
    execute format('create policy "Users insert own %1$s" on public.%1$s for insert with check (auth.uid() = user_id)', tbl);

    execute format('drop policy if exists "Users update own %1$s" on public.%1$s', tbl);
    execute format('create policy "Users update own %1$s" on public.%1$s for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', tbl);

    execute format('drop policy if exists "Users delete own %1$s" on public.%1$s', tbl);
    execute format('create policy "Users delete own %1$s" on public.%1$s for delete using (auth.uid() = user_id)', tbl);
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 10. Private Supabase Storage Bucket: receipts
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 8388608,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

drop policy if exists "Users read own receipt files" on storage.objects;
create policy "Users read own receipt files"
  on storage.objects for select
  using (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "Users upload own receipt files" on storage.objects;
create policy "Users upload own receipt files"
  on storage.objects for insert
  with check (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "Users update own receipt files" on storage.objects;
create policy "Users update own receipt files"
  on storage.objects for update
  using (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);

drop policy if exists "Users delete own receipt files" on storage.objects;
create policy "Users delete own receipt files"
  on storage.objects for delete
  using (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);

-- ----------------------------------------------------------------------------
-- 11. Enable Realtime for cross-device sync
-- ----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array[
      'finance_categories',
      'expenses',
      'income',
      'budgets',
      'recurring_transactions',
      'notifications',
      'user_preferences'
    ]
    loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;
