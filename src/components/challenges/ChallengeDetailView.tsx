import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  CheckCheck,
  Download,
  Flame,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react'
import { ChallengeStatusBadge, ContributionStatusBadge } from '@/components/ui/StatusBadge'
import { Modal } from '@/components/ui/Modal'
import type {
  ChallengeWithContributions,
  SavingsContribution,
} from '@/types/savings'
import {
  buildContributionsCsv,
  calculateChallengeMetrics,
  getEffectiveStatus,
  triggerCsvDownload,
} from '@/lib/savings-engine'
import { formatCurrencyFromMinor, fromMinorUnits } from '@/lib/currency'
import {
  formatReadableDate,
  formatShortDate,
  getMonthKey,
  getMonthName,
} from '@/lib/date-utils'
import { CatchUpModal } from './CatchUpModal'

interface ChallengeDetailViewProps {
  data: ChallengeWithContributions
  todayISO: string
  onBack: () => void
  onSelectContribution: (contribution: SavingsContribution) => void
  onUpdateStatus: (status: 'active' | 'paused' | 'cancelled') => Promise<void>
  onEditDetails: (name: string, targetAmount: number | null) => Promise<void>
  onRestart: () => Promise<void>
  onDelete: () => Promise<void>
  onBulkCatchUp: (ids: string[], depositDate: string, notes?: string) => Promise<number>
}

export function ChallengeDetailView({
  data,
  todayISO,
  onBack,
  onSelectContribution,
  onUpdateStatus,
  onEditDetails,
  onRestart,
  onDelete,
  onBulkCatchUp,
}: ChallengeDetailViewProps) {
  const { challenge, contributions } = data
  const [viewMode, setViewMode] = useState<'tracker' | 'history'>('tracker')
  const [monthFilter, setMonthFilter] = useState<string>('all')
  const [historySearch, setHistorySearch] = useState('')
  const [catchUpOpen, setCatchUpOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState(challenge.name)
  const [editTarget, setEditTarget] = useState(
    challenge.targetAmountMinor ? String(fromMinorUnits(challenge.targetAmountMinor)) : ''
  )
  const [confirmAction, setConfirmAction] = useState<'restart' | 'delete' | 'cancel' | null>(null)

  const metrics = useMemo(
    () => calculateChallengeMetrics(challenge, contributions, todayISO),
    [challenge, contributions, todayISO]
  )

  const targetMinor = challenge.targetAmountMinor ?? metrics.plannedTotalMinor

  const monthKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const c of contributions) keys.add(getMonthKey(c.dueDate))
    return Array.from(keys).sort()
  }, [contributions])

  const missedList = useMemo(
    () =>
      contributions.filter(
        (c) =>
          getEffectiveStatus(c, todayISO) === 'missed' &&
          c.status !== 'completed'
      ),
    [contributions, todayISO]
  )

  const visibleTrackerItems = useMemo(() => {
    if (challenge.frequency !== 'daily' || monthFilter === 'all') return contributions
    return contributions.filter((c) => getMonthKey(c.dueDate) === monthFilter)
  }, [contributions, challenge.frequency, monthFilter])

  const historyItems = useMemo(() => {
    const q = historySearch.trim().toLowerCase()
    return contributions.filter((c) => {
      if (!q) return true
      return (
        c.periodLabel.toLowerCase().includes(q) ||
        c.transactionRef.toLowerCase().includes(q) ||
        (c.notes ?? '').toLowerCase().includes(q) ||
        c.dueDate.includes(q)
      )
    })
  }, [contributions, historySearch])

  const handleExportCsv = () => {
    const csv = buildContributionsCsv(
      contributions.map((contribution) => ({
        challengeName: challenge.name,
        currency: challenge.currency,
        contribution,
        todayISO,
      }))
    )
    const slug = challenge.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)
    triggerCsvDownload(csv, `spendwise-${slug}.csv`)
  }

  const getCellStyle = (c: SavingsContribution) => {
    const eff = getEffectiveStatus(c, todayISO)
    const isToday = c.dueDate === todayISO
    if (eff === 'completed') {
      return 'bg-[var(--emerald-soft)] border-[var(--emerald)] text-[var(--emerald-ink)]'
    }
    if (eff === 'partial') {
      return 'bg-[var(--warning-soft)] border-[var(--warning)] text-[var(--warning)]'
    }
    if (eff === 'missed') {
      return 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
    }
    if (isToday) {
      return 'bg-[var(--info-soft)] border-sky-500 text-[var(--ink)] ring-1 ring-sky-500/40'
    }
    return 'bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-secondary)] hover:border-[var(--emerald-border)]'
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Breadcrumb & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] w-fit"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Savings Challenges
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {missedList.length > 0 && challenge.status === 'active' && (
            <button
              type="button"
              onClick={() => setCatchUpOpen(true)}
              className="sw-btn-primary py-2 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Catch Up ({missedList.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="sw-btn-secondary py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditName(challenge.name)
              setEditTarget(
                challenge.targetAmountMinor
                  ? String(fromMinorUnits(challenge.targetAmountMinor))
                  : ''
              )
              setEditOpen(true)
            }}
            className="sw-btn-secondary py-2 text-xs"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
        </div>
      </div>

      {/* Challenge Summary Header */}
      <section className="sw-card p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[var(--ink)]">{challenge.name}</h1>
              <ChallengeStatusBadge status={challenge.status} />
              {challenge.isReverse && (
                <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-600 dark:text-cyan-300">
                  Reverse Mode
                </span>
              )}
            </div>
            {challenge.description && (
              <p className="mt-1.5 text-sm text-[var(--ink-muted)] max-w-2xl">
                {challenge.description}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {formatReadableDate(challenge.startDate)} → {formatReadableDate(challenge.endDate)}
              </span>
              <span className="capitalize">
                {challenge.frequency} · {challenge.duration} periods
              </span>
              <span className="font-mono-num">
                Start {formatCurrencyFromMinor(challenge.startingAmountMinor, challenge.currency)} ·
                Step {challenge.incrementAmountMinor >= 0 ? '+' : ''}
                {formatCurrencyFromMinor(challenge.incrementAmountMinor, challenge.currency)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {challenge.status === 'active' && (
              <button
                type="button"
                onClick={() => void onUpdateStatus('paused')}
                className="sw-btn-secondary py-1.5 px-3 text-xs"
              >
                <Pause className="h-3.5 w-3.5" /> Pause
              </button>
            )}
            {challenge.status === 'paused' && (
              <button
                type="button"
                onClick={() => void onUpdateStatus('active')}
                className="sw-btn-primary py-1.5 px-3 text-xs"
              >
                <Play className="h-3.5 w-3.5" /> Resume
              </button>
            )}
            {challenge.status !== 'cancelled' && (
              <button
                type="button"
                onClick={() => setConfirmAction('cancel')}
                className="sw-btn-secondary py-1.5 px-3 text-xs text-[var(--warning)]"
              >
                <XCircle className="h-3.5 w-3.5" /> Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmAction('restart')}
              className="sw-btn-secondary py-1.5 px-3 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restart
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction('delete')}
              className="sw-btn-secondary py-1.5 px-3 text-xs text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-[11px] text-[var(--ink-muted)]">Actual Saved</div>
            <div className="mt-1 text-xl font-bold font-mono-num text-[var(--emerald)]">
              {formatCurrencyFromMinor(metrics.actualSavedMinor, challenge.currency)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-[11px] text-[var(--ink-muted)]">Remaining Target</div>
            <div className="mt-1 text-xl font-bold font-mono-num text-[var(--ink)]">
              {formatCurrencyFromMinor(metrics.remainingMinor, challenge.currency)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-[11px] text-[var(--ink-muted)]">Planned Total</div>
            <div className="mt-1 text-xl font-bold font-mono-num text-[var(--ink)]">
              {formatCurrencyFromMinor(targetMinor, challenge.currency)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-[11px] text-[var(--ink-muted)]">Completion</div>
            <div className="mt-1 text-xl font-bold font-mono-num text-[var(--ink)]">
              {metrics.completionRate}%
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-[11px] text-[var(--ink-muted)]">Current / Best Streak</div>
            <div className="mt-1 flex items-center gap-1.5 text-xl font-bold font-mono-num text-[var(--ink)]">
              <Flame className="h-4 w-4 text-[var(--emerald)]" />
              {metrics.currentStreak}
              <span className="text-xs font-normal text-[var(--ink-muted)]">
                / {metrics.bestStreak}
              </span>
            </div>
          </div>
        </div>

        {/* Progress Track */}
        <div>
          <div className="sw-progress-track h-3">
            <div className="sw-progress-fill" style={{ width: `${metrics.completionRate}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--emerald)]" />
              Completed: <strong className="text-[var(--ink)]">{metrics.completedCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--warning)]" />
              Partial: <strong className="text-[var(--ink)]">{metrics.partialCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--danger)]" />
              Missed: <strong className="text-[var(--ink)]">{metrics.missedCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--border-strong)]" />
              Pending: <strong className="text-[var(--ink)]">{metrics.pendingCount}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1 w-fit">
          <button
            type="button"
            onClick={() => setViewMode('tracker')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'tracker'
                ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            Interactive Calendar / Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('history')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === 'history'
                ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            Contribution Ledger ({contributions.length})
          </button>
        </div>

        {viewMode === 'tracker' && challenge.frequency === 'daily' && (
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="sw-input w-full sm:w-48 py-1.5 text-xs"
          >
            <option value="all">All {contributions.length} Days</option>
            {monthKeys.map((mk) => (
              <option key={mk} value={mk}>
                {getMonthName(`${mk}-01`, true)} {mk.slice(0, 4)}
              </option>
            ))}
          </select>
        )}

        {viewMode === 'history' && (
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search ref, period, note..."
              className="sw-input pl-8 py-1.5 text-xs"
            />
          </div>
        )}
      </div>

      {/* Tracker Grids */}
      {viewMode === 'tracker' ? (
        challenge.frequency === 'monthly' ? (
          /* 12-Month Ladder Progress Cards */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {visibleTrackerItems.map((c) => {
              const eff = getEffectiveStatus(c, todayISO)
              const pct =
                c.expectedAmountMinor > 0
                  ? Math.min(100, Math.round((c.actualAmountMinor / c.expectedAmountMinor) * 100))
                  : 0
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectContribution(c)}
                  className={`text-left rounded-xl border p-4 transition-all hover:-translate-y-0.5 ${getCellStyle(c)}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{getMonthName(c.dueDate, true)}</span>
                    <ContributionStatusBadge status={eff} />
                  </div>
                  <div className="mt-3 text-xl font-bold font-mono-num text-[var(--ink)]">
                    {formatCurrencyFromMinor(c.expectedAmountMinor, challenge.currency)}
                  </div>
                  <div className="mt-1 text-[11px] opacity-80">
                    Due {formatReadableDate(c.dueDate)}
                  </div>
                  <div className="mt-3 h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--emerald)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] font-mono-num">
                    Saved: {formatCurrencyFromMinor(c.actualAmountMinor, challenge.currency)}
                    {c.isCatchUp ? ' · Catch-up' : ''}
                  </div>
                </button>
              )
            })}
          </div>
        ) : challenge.frequency === 'weekly' ? (
          /* 52-Week Grid */
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-13 gap-2.5">
            {visibleTrackerItems.map((c) => {
              const eff = getEffectiveStatus(c, todayISO)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectContribution(c)}
                  className={`rounded-xl border p-3 text-left transition-all hover:-translate-y-0.5 ${getCellStyle(c)}`}
                  title={`${c.periodLabel} · Due ${c.dueDate} · Status: ${eff}`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span>W{c.periodIndex}</span>
                    {c.isCatchUp && <span className="text-[9px] uppercase">CU</span>}
                  </div>
                  <div className="mt-1 text-sm font-bold font-mono-num">
                    {formatCurrencyFromMinor(c.expectedAmountMinor, challenge.currency)}
                  </div>
                  <div className="mt-1 text-[10px] opacity-75">{formatShortDate(c.dueDate)}</div>
                </button>
              )
            })}
          </div>
        ) : (
          /* Interactive 365-Day Calendar Grid */
          <div className="sw-card p-4">
            <div className="mb-3 flex items-center justify-between text-xs text-[var(--ink-muted)]">
              <span>Click any day tile to log, edit, mark partial, or catch up a deposit.</span>
              <span className="font-mono-num">{visibleTrackerItems.length} days shown</span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 md:grid-cols-10 lg:grid-cols-12 xl:grid-cols-15 gap-1.5 sm:gap-2">
              {visibleTrackerItems.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectContribution(c)}
                  className={`rounded-lg border p-2 text-center transition-all hover:scale-105 ${getCellStyle(c)}`}
                  title={`${c.periodLabel} (${c.dueDate}) · Expected ${formatCurrencyFromMinor(
                    c.expectedAmountMinor,
                    challenge.currency
                  )} · Saved ${formatCurrencyFromMinor(c.actualAmountMinor, challenge.currency)}`}
                >
                  <div className="text-[10px] font-medium opacity-80">D{c.periodIndex}</div>
                  <div className="text-[11px] font-bold font-mono-num mt-0.5">
                    {formatCurrencyFromMinor(c.expectedAmountMinor, challenge.currency, {
                      compact: c.expectedAmountMinor >= 1000000,
                    })}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        /* Full Contribution Ledger Table */
        <div className="sw-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-left text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Expected</th>
                  <th className="px-4 py-3">Actual</th>
                  <th className="px-4 py-3">Deposit Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {historyItems.slice(0, 400).map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--bg-subtle)] transition-colors">
                    <td className="px-4 py-2.5 font-mono-num text-xs text-[var(--ink-muted)]">
                      {c.transactionRef}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[var(--ink)]">{c.periodLabel}</td>
                    <td className="px-4 py-2.5 font-mono-num text-xs text-[var(--ink-secondary)]">
                      {c.dueDate}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-[var(--ink)]">
                      {formatCurrencyFromMinor(c.expectedAmountMinor, challenge.currency)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-[var(--emerald)]">
                      {c.actualAmountMinor > 0
                        ? formatCurrencyFromMinor(c.actualAmountMinor, challenge.currency)
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-xs text-[var(--ink-secondary)]">
                      {c.depositDate ?? '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <ContributionStatusBadge status={getEffectiveStatus(c, todayISO)} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectContribution(c)}
                        className="text-xs font-semibold text-[var(--emerald)] hover:underline"
                      >
                        {c.status === 'completed' || c.status === 'partial' ? 'Edit' : 'Log'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {historyItems.length > 400 && (
            <div className="px-4 py-2.5 text-xs text-[var(--ink-muted)] border-t border-[var(--border)]">
              Showing first 400 of {historyItems.length} rows. Use search or CSV export for all rows.
            </div>
          )}
        </div>
      )}

      {/* Bulk Catch-Up Modal */}
      <CatchUpModal
        open={catchUpOpen}
        missedContributions={missedList}
        challengeName={challenge.name}
        currency={challenge.currency}
        onClose={() => setCatchUpOpen(false)}
        onCatchUp={async (ids, date, notes) => {
          await onBulkCatchUp(ids, date, notes)
        }}
      />

      {/* Edit Challenge Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Challenge Details"
        maxWidthClass="max-w-md"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            await onEditDetails(
              editName.trim(),
              editTarget ? Number(editTarget) : null
            )
            setEditOpen(false)
          }}
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Challenge Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="sw-input"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Optional Target Override ({challenge.currency})
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={editTarget}
              onChange={(e) => setEditTarget(e.target.value)}
              placeholder={String(fromMinorUnits(metrics.plannedTotalMinor))}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditOpen(false)} className="sw-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="sw-btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Destructive / Lifecycle Action Modal */}
      <Modal
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        title={
          confirmAction === 'delete'
            ? 'Delete Challenge?'
            : confirmAction === 'restart'
              ? 'Restart Challenge?'
              : 'Cancel Challenge?'
        }
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-sm text-[var(--ink-secondary)]">
          <p>
            {confirmAction === 'delete' &&
              'This permanently removes the challenge and all recorded contribution history.'}
            {confirmAction === 'restart' &&
              'All periods will reset to Pending and actual saved for this challenge will reset to zero.'}
            {confirmAction === 'cancel' &&
              'The challenge will stop counting toward your active planned total. Your confirmed deposits remain visible in history.'}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="sw-btn-secondary"
            >
              Keep
            </button>
            <button
              type="button"
              onClick={async () => {
                const action = confirmAction
                setConfirmAction(null)
                if (action === 'delete') {
                  await onDelete()
                  onBack()
                } else if (action === 'restart') {
                  await onRestart()
                } else if (action === 'cancel') {
                  await onUpdateStatus('cancelled')
                }
              }}
              className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                confirmAction === 'delete'
                  ? 'bg-red-600 hover:bg-red-500'
                  : 'bg-amber-600 hover:bg-amber-500'
              }`}
            >
              {confirmAction === 'delete'
                ? 'Delete'
                : confirmAction === 'restart'
                  ? 'Restart'
                  : 'Cancel Challenge'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
