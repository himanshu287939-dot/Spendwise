# SpendWise — Savings Challenge Hub

A production-quality, standalone **Savings Challenge Hub** built with SpendWise's architecture (React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Zod, and Supabase PostgreSQL with strict Row Level Security).

> **Illustrative 2027 Default Targets (₹1,46,173 combined)**
> - **365-Day Increasing Savings Challenge**: ₹1 → ₹365 (**₹66,795**)
> - **52-Week Increasing Savings Challenge**: ₹1 → ₹52 (**₹1,378**) + optional **Reverse Weekly** (₹52 → ₹1, **₹1,378**)
> - **12-Month Savings Ladder**: ₹1,000 → ₹12,000 (**₹78,000**)
>
> All three are separate challenges and their combined total is not a guaranteed savings outcome. **Only confirmed deposits** ever increase your actual savings balance.

## Key Features
- **Savings Challenge Hub Dashboard**: Total actual saved, active/completed counts, overall progress bar, next upcoming contribution quick-log, missed-deposit recovery banner, and recent confirmed deposit history.
- **Interactive Challenge Trackers**:
  - 365-Day interactive calendar grid with month filter, streaks, partial/missed/completed states, and catch-up deposits.
  - 52-Week progress grid + Reverse Weekly mode (front-loads larger deposits early).
  - 12-Month Savings Ladder progress cards (Jan–Dec).
- **Custom Challenge Creator + Smart Affordability Check**:
  - Custom name, starting amount, increment (positive or negative), frequency (daily/weekly/monthly), duration, currency (`INR`, `USD`, `EUR`, `GBP`), start/end dates, and optional target override.
  - Evaluates peak month and average monthly requirement against your disposable budget (`Comfortable`, `Moderate`, `Stretched`, `Tight`) and offers one-click comfortable adjustments.
- **Truthful Deposit Ledger**: Unique transaction reference per entry, expected vs actual deposit, deposit date, status (`pending`, `completed`, `partial`, `missed`), notes, edit/delete deposit, bulk catch-up recovery, and duplicate prevention.
- **Lifecycle Controls**: Pause, resume, cancel, restart, edit, and delete challenges.
- **Analytics & CSV Export**: Date filters (`All Time`, `2027`, `This Month`, `Last 30d`, `Last 90d`, custom), cumulative Planned vs Actual growth chart, Daily/Weekly/Monthly breakdown chart, challenge-wise progress, searchable ledger, and formula-safe RFC 4180 CSV download.
- **Configurable Reminders**: Daily, weekly, monthly, and missed contribution reminder toggles with time/day settings, in-app alert popover, and optional browser notifications.
- **Dual-Mode Persistence**: Works immediately in **Local Persistence Mode** (no setup required, persists across refreshes) and switches seamlessly to **Supabase Cloud Sync** once configured.
- **Dark Navy & Emerald Fintech Design**: Crisp dark mode (default) and light mode toggle, responsive mobile-first navigation drawer, tabular numeric typography.

## Getting Started

```bash
npm install
npm run dev
```

Run verification:

```bash
npm run typecheck
npm test
npm run build
```

## Connecting Supabase (Database Migration Instructions)

1. Open your Supabase project → **SQL Editor**.
2. Paste and run [`supabase/migrations/001_savings_challenges.sql`](./supabase/migrations/001_savings_challenges.sql).
   - Creates `savings_challenges`, `savings_contributions`, and `savings_reminders` with `NUMERIC(14,2)` precision.
   - Adds unique constraint `uq_challenge_period (challenge_id, period_index)` for duplicate prevention.
   - Enables strict **Row Level Security (RLS)** on all tables scoped to `auth.uid() = user_id`.
   - Adds trigger `trg_sync_challenge_actual_saved` so only `completed` and `partial` deposits contribute to `actual_saved`.
   - Adds atomic transactional RPCs `record_savings_contribution` (with `FOR UPDATE` row locking) and `restart_savings_challenge`.
3. Copy `.env.example` to `.env.local` and set:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-public-key
   ```
   **Never** put a `service_role` key in any `VITE_*` variable.
4. Restart `npm run dev` and click **Account / Sync** in the sidebar to sign in or create an account.

## Security Summary
- Row Level Security enforces complete user isolation across all tables.
- Contributions validate ownership of the parent challenge on `INSERT`.
- Database check constraints reject negative amounts and enforce consistency between `status` and `actual_amount`.
- All client financial math uses integer minor units (paise/cents) to eliminate floating-point rounding drift.
- CSV export neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`).
