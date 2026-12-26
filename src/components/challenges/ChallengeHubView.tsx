import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Flame,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useSavings } from '@/contexts/SavingsContext'
import { ChallengeStatusBadge, ContributionStatusBadge } from '@/components/ui/StatusBadge'
import type { ChallengeStatus, SavingsContribution } from '@/types/savings'
import {
  CHALLENGE_PRESETS,
  COMBINED_DEFAULT_PLANNED_MAJOR,
  calculateChallengeMetrics,
  getEffectiveStatus,
  type ChallengePreset,
} from '@/lib/savings-engine'
import { formatCurrency, formatCurrencyFromMinor } from '@/lib/currency'
import { formatReadableDate } from '@/lib/date-utils'

interface ChallengeHubViewProps {
  onOpenChallenge: (challengeId: string) => void
  onOpenCreate: (presetId?: ChallengePreset['id'] | 'custom') => void
  onQuickLogContribution: (
    challengeId: string,
    challengeName: string,
    currency: 'INR' | 'USD' | 'EUR' | 'GBP',
    contribution: SavingsContribution
  ) => void
}

export function ChallengeHubView({
  onOpenChallenge,
  onOpenCreate,
  onQuickLogContribution,
}: ChallengeHubViewProps) {
  const { items, summary, todayISO, loading, handleUpdateChallenge, handleRestartChallenge } =
    useSavings()
  const [statusFilter, setStatusFilter] = useState<'all' | ChallengeStatus>('all')

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return items
    return items.filter((i) => i.challenge.status === statusFilter)
  }, [items, statusFilter])

  // Recent confirmed deposits across all challenges
  const recentDeposits = useMemo(() => {
    const rows: {
      id: string
      challengeId: string
      challengeName: string
      currency: 'INR' | 'USD' | 'EUR' | 'GBP'
      contribution: SavingsContribution
    }[] = []
    for (const { challenge, contributions } of items) {
      for (const c of contributions) {
        if (c.status === 'completed' || c.status === 'partial') {
          rows.push({
            id: c.id,
            challengeId: challenge.id,
            challengeName: challenge.name,
            currency: challenge.currency,
            contribution: c,
          })
        }
      }
    }
    return rows
      .sort((a, b) => (a.contribution.updatedAt < b.contribution.updatedAt ? 1 : -1))
      .slice(0, 6)
  }, [items])

  const methodCards = [
    {
      preset: CHALLENGE_PRESETS[0],
      icon: CalendarDays,
      existing: items.find(
        (i) => i.challenge.challengeType === 'daily' && i.challenge.status !== 'cancelled'
      ),
    },
    {
      preset: CHALLENGE_PRESETS[1],
      icon: Calendar,
      existing: items.find(
        (i) =>
          i.challenge.challengeType === 'weekly' &&
          !i.challenge.isReverse &&
          i.challenge.status !== 'cancelled'
      ),
    },
    {
      preset: CHALLENGE_PRESETS[3],
      icon: Layers,
      existing: items.find(
        (i) => i.challenge.challengeType === 'monthly' && i.challenge.status !== 'cancelled'
      ),
    },
  ]

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)]"
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-7 animate-fade-in">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b1528] text-slate-100 p-5 sm:p-7 shadow-xl">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 sm:gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              SpendWise · Savings Challenge Hub 2027
            </div>
            <h1 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight font-mono-num text-white">
              {formatCurrency(COMBINED_DEFAULT_PLANNED_MAJOR, 'INR')}
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Combined planned savings across the three default challenges
            </p>
            <p className="mt-2.5 text-xs text-slate-400 leading-relaxed max-w-xl">
              Illustrative targets; all three are separate challenges and their combined total is
              not a guaranteed savings outcome. Only confirmed deposits increase your actual savings
              balance.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 lg:min-w-[230px]">
            <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Your Actual Saved
              </div>
              <div className="mt-1 text-2xl font-bold font-mono-num text-emerald-400">
                {formatCurrencyFromMinor(summary.totalActualSavedMinor, 'INR')}
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                  style={{ width: `${summary.overallCompletionRate}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>{summary.overallCompletionRate}% of active target</span>
                <span className="font-mono-num">
                  {formatCurrencyFromMinor(summary.totalRemainingMinor, 'INR')} left
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenCreate('custom')}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Create New Challenge
            </button>
          </div>
        </div>
        {/* Subtle geometric accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl"
        />
      </section>

      {/* Missed Alert Strip */}
      {summary.missedContributionsCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-3">
          <div className="flex items-start sm:items-center gap-2.5 text-sm">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5 sm:mt-0" />
            <span className="text-[var(--ink)]">
              You have{' '}
              <strong className="font-mono-num">{summary.missedContributionsCount}</strong> missed
              or past-due {summary.missedContributionsCount === 1 ? 'contribution' : 'contributions'}.
              Missed days can be caught up anytime without losing progress.
            </span>
          </div>
          {items.find((i) => i.challenge.status === 'active' && calculateChallengeMetrics(i.challenge, i.contributions, todayISO).missedCount > 0) && (
            <button
              type="button"
              onClick={() => {
                const target = items.find(
                  (i) =>
                    i.challenge.status === 'active' &&
                    calculateChallengeMetrics(i.challenge, i.contributions, todayISO).missedCount > 0
                )
                if (target) onOpenChallenge(target.challenge.id)
              }}
              className="text-xs font-semibold text-[var(--warning)] hover:underline whitespace-nowrap"
            >
              Review & Catch Up →
            </button>
          )}
        </div>
      )}

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="sw-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Total Actual Saved</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--emerald-soft)] text-[var(--emerald)]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(summary.totalActualSavedMinor, 'INR')}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            Planned: <span className="font-mono-num">{formatCurrencyFromMinor(summary.totalPlannedMinor, 'INR')}</span>
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Active Challenges</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--info-soft)] text-[var(--info)]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {summary.activeChallengesCount}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            {summary.completedChallengesCount} completed · {summary.pausedChallengesCount} paused
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Overall Progress</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--emerald-soft)] text-[var(--emerald)]">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {summary.overallCompletionRate}%
          </div>
          <div className="mt-2.5 sw-progress-track h-2">
            <div
              className="sw-progress-fill"
              style={{ width: `${summary.overallCompletionRate}%` }}
            />
          </div>
        </div>

        <div className="sw-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Next Contribution</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--warning-soft)] text-[var(--warning)]">
              <Calendar className="h-4 w-4" />
            </span>
          </div>
          {summary.nextUpcoming ? (
            <div className="mt-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-bold font-mono-num text-[var(--ink)]">
                  {formatCurrencyFromMinor(
                    summary.nextUpcoming.contribution.expectedAmountMinor,
                    summary.nextUpcoming.challenge.currency
                  )}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onQuickLogContribution(
                      summary.nextUpcoming!.challenge.id,
                      summary.nextUpcoming!.challenge.name,
                      summary.nextUpcoming!.challenge.currency,
                      summary.nextUpcoming!.contribution
                    )
                  }
                  className="text-xs font-semibold text-[var(--emerald)] hover:underline"
                >
                  Log now →
                </button>
              </div>
              <div className="mt-0.5 text-xs text-[var(--ink-muted)] truncate">
                {summary.nextUpcoming.contribution.periodLabel} ·{' '}
                {formatReadableDate(summary.nextUpcoming.contribution.dueDate)}
              </div>
            </div>
          ) : (
            <div className="mt-3 text-sm text-[var(--ink-muted)]">No upcoming deposits due</div>
          )}
        </div>
      </section>

      {/* Three Primary Savings Methods */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-[var(--ink)]">Three Primary Savings Methods</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Choose a rhythm that fits your cash flow — or launch a Reverse Weekly challenge.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreate('weekly_52_reverse')}
            className="text-xs font-semibold text-[var(--emerald)] hover:underline"
          >
            Try 52-Week Reverse (₹52 → ₹1) →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {methodCards.map(({ preset, icon: Icon, existing }) => {
            const metrics = existing
              ? calculateChallengeMetrics(existing.challenge, existing.contributions, todayISO)
              : null

            return (
              <div
                key={preset.id}
                className="sw-card sw-card-interactive p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald)] border border-[var(--emerald-border)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    {existing ? (
                      <ChallengeStatusBadge status={existing.challenge.status} />
                    ) : (
                      <span className="text-[11px] font-medium text-[var(--ink-muted)] rounded-full border border-[var(--border)] px-2.5 py-0.5">
                        Not Started
                      </span>
                    )}
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[var(--ink)]">
                    {preset.shortTitle} ({formatCurrency(preset.expectedTotal, 'INR')})
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[var(--emerald)]">
                    {preset.tagline}
                  </p>
                  <p className="mt-2 text-xs text-[var(--ink-muted)] leading-relaxed">
                    {preset.description}
                  </p>
                </div>

                <div className="space-y-3">
                  {metrics && (
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-[var(--ink-muted)]">Saved</span>
                        <span className="font-mono-num font-semibold text-[var(--ink)]">
                          {formatCurrencyFromMinor(metrics.actualSavedMinor, 'INR')} ({metrics.completionRate}%)
                        </span>
                      </div>
                      <div className="sw-progress-track h-1.5">
                        <div
                          className="sw-progress-fill"
                          style={{ width: `${metrics.completionRate}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {existing ? (
                    <button
                      type="button"
                      onClick={() => onOpenChallenge(existing.challenge.id)}
                      className="sw-btn-secondary w-full justify-between text-xs py-2"
                    >
                      <span>Open Tracker</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenCreate(preset.id)}
                      className="sw-btn-primary w-full text-xs py-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Start {preset.shortTitle}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Active & Saved Challenges List */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Your Challenges</h2>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {(['all', 'active', 'paused', 'completed', 'cancelled'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === tab
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border border-[var(--emerald-border)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] border border-transparent'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="sw-card p-8 text-center">
            <p className="text-sm text-[var(--ink-muted)]">
              No {statusFilter === 'all' ? '' : statusFilter} challenges found.
            </p>
            <button
              type="button"
              onClick={() => onOpenCreate('custom')}
              className="mt-3 sw-btn-primary text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Create a Challenge
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredItems.map(({ challenge, contributions }) => {
              const m = calculateChallengeMetrics(challenge, contributions, todayISO)
              const targetMinor = challenge.targetAmountMinor ?? m.plannedTotalMinor

              return (
                <div
                  key={challenge.id}
                  className="sw-card sw-card-interactive p-5 flex flex-col gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-[var(--ink)] truncate">
                          {challenge.name}
                        </h3>
                        <ChallengeStatusBadge status={challenge.status} />
                      </div>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        <span className="capitalize">{challenge.frequency}</span> ·{' '}
                        {challenge.duration} periods · {formatReadableDate(challenge.startDate)} →{' '}
                        {formatReadableDate(challenge.endDate)}
                        {challenge.isReverse ? ' · Reverse' : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs text-[var(--ink-muted)]">Streak</div>
                      <div className="flex items-center justify-end gap-1 text-sm font-bold font-mono-num text-[var(--emerald)]">
                        <Flame className="h-3.5 w-3.5" />
                        {m.currentStreak}
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-mono-num font-semibold text-[var(--ink)]">
                        {formatCurrencyFromMinor(m.actualSavedMinor, challenge.currency)} saved
                      </span>
                      <span className="font-mono-num text-[var(--ink-muted)]">
                        {m.completionRate}% of{' '}
                        {formatCurrencyFromMinor(targetMinor, challenge.currency)}
                      </span>
                    </div>
                    <div className="sw-progress-track h-2.5">
                      <div
                        className="sw-progress-fill"
                        style={{ width: `${m.completionRate}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--ink-muted)]">
                      <span>{m.completedCount} completed</span>
                      {m.partialCount > 0 && (
                        <span className="text-[var(--warning)]">{m.partialCount} partial</span>
                      )}
                      {m.missedCount > 0 && (
                        <span className="text-[var(--danger)]">{m.missedCount} missed</span>
                      )}
                      <span>
                        {formatCurrencyFromMinor(m.remainingMinor, challenge.currency)} remaining
                      </span>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                    <div className="flex items-center gap-1.5">
                      {challenge.status === 'active' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateChallenge(challenge.id, { status: 'paused' })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Pause className="h-3.5 w-3.5" /> Pause
                        </button>
                      )}
                      {challenge.status === 'paused' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateChallenge(challenge.id, { status: 'active' })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--emerald-ink)]"
                        >
                          <Play className="h-3.5 w-3.5" /> Resume
                        </button>
                      )}
                      {(challenge.status === 'completed' || challenge.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => void handleRestartChallenge(challenge.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Restart
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenChallenge(challenge.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--emerald-soft)] border border-[var(--emerald-border)] px-3 py-1.5 text-xs font-semibold text-[var(--emerald-ink)] hover:opacity-90 transition-opacity"
                    >
                      Open Schedule
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Challenge History / Recent Confirmed Deposits */}
      <section className="sw-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">Recent Confirmed Deposits</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Only verified deposits appear here and increase your savings balance.
            </p>
          </div>
        </div>

        {recentDeposits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] py-8 px-4 text-center text-sm text-[var(--ink-muted)]">
            No deposits confirmed yet. Open any challenge and mark your first contribution to start
            building your streak!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  <th className="py-2 pr-4">Transaction ID</th>
                  <th className="py-2 pr-4">Challenge</th>
                  <th className="py-2 pr-4">Period</th>
                  <th className="py-2 pr-4">Deposit Date</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Actual Saved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {recentDeposits.map(({ id, challengeId, challengeName, currency, contribution }) => (
                  <tr
                    key={id}
                    onClick={() => onOpenChallenge(challengeId)}
                    className="hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pr-4 font-mono-num text-xs text-[var(--ink-muted)]">
                      {contribution.transactionRef}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-[var(--ink)]">{challengeName}</td>
                    <td className="py-2.5 pr-4 text-[var(--ink-secondary)]">
                      {contribution.periodLabel}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-num text-xs text-[var(--ink-secondary)]">
                      {contribution.depositDate ? formatReadableDate(contribution.depositDate) : '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <ContributionStatusBadge status={getEffectiveStatus(contribution, todayISO)} />
                    </td>
                    <td className="py-2.5 text-right font-mono-num font-semibold text-[var(--emerald)]">
                      +{formatCurrencyFromMinor(contribution.actualAmountMinor, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
