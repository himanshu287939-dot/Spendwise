import type { ChallengeStatus, ContributionStatus } from '@/types/savings'

export function ChallengeStatusBadge({ status }: { status: ChallengeStatus }) {
  const styles: Record<ChallengeStatus, string> = {
    active:
      'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border-[var(--emerald-border)]',
    paused:
      'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]',
    completed:
      'bg-sky-500/10 text-sky-600 dark:text-sky-300 border-sky-500/30',
    cancelled:
      'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]',
  }

  const labels: Record<ChallengeStatus, string> = {
    active: 'Active',
    paused: 'Paused',
    completed: 'Completed',
    cancelled: 'Cancelled',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {labels[status]}
    </span>
  )
}

export function ContributionStatusBadge({ status }: { status: ContributionStatus }) {
  const styles: Record<ContributionStatus, string> = {
    completed:
      'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border-[var(--emerald-border)]',
    partial:
      'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]',
    missed:
      'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]',
    pending:
      'bg-[var(--bg-subtle)] text-[var(--ink-muted)] border-[var(--border)]',
  }

  const labels: Record<ContributionStatus, string> = {
    completed: 'Completed',
    partial: 'Partial',
    missed: 'Missed',
    pending: 'Pending',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  )
}
