import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { ContributionStatusBadge } from '@/components/ui/StatusBadge'
import type { ContributionStatus, CurrencyCode, SavingsContribution } from '@/types/savings'
import { formatCurrencyFromMinor, fromMinorUnits } from '@/lib/currency'
import { formatReadableDate, toLocalISODate } from '@/lib/date-utils'
import { getEffectiveStatus } from '@/lib/savings-engine'

interface ContributionModalProps {
  open: boolean
  contribution: SavingsContribution | null
  challengeName: string
  currency: CurrencyCode
  onClose: () => void
  onSave: (payload: {
    contributionId: string
    actualAmount: number
    depositDate: string
    status: ContributionStatus
    notes: string | null
    isCatchUp: boolean
  }) => Promise<void>
  onClear: (contributionId: string) => Promise<void>
}

export function ContributionModal({
  open,
  contribution,
  challengeName,
  currency,
  onClose,
  onSave,
  onClear,
}: ContributionModalProps) {
  const todayISO = toLocalISODate()
  const [status, setStatus] = useState<ContributionStatus>('completed')
  const [actualAmount, setActualAmount] = useState('')
  const [depositDate, setDepositDate] = useState(todayISO)
  const [notes, setNotes] = useState('')
  const [isCatchUp, setIsCatchUp] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!contribution) return
    const expectedMajor = fromMinorUnits(contribution.expectedAmountMinor)
    const actualMajor = fromMinorUnits(contribution.actualAmountMinor)
    const isPastDue = contribution.dueDate < todayISO

    if (contribution.status === 'completed' || contribution.status === 'partial') {
      setStatus(contribution.status)
      setActualAmount(String(actualMajor))
      setDepositDate(contribution.depositDate ?? todayISO)
    } else if (contribution.status === 'missed') {
      setStatus('completed')
      setActualAmount(String(expectedMajor))
      setDepositDate(todayISO)
    } else {
      setStatus('completed')
      setActualAmount(String(expectedMajor))
      setDepositDate(todayISO)
    }
    setNotes(contribution.notes ?? '')
    setIsCatchUp(contribution.isCatchUp || isPastDue)
    setError(null)
  }, [contribution, todayISO, open])

  if (!contribution) return null

  const expectedMajor = fromMinorUnits(contribution.expectedAmountMinor)
  const effectiveStatus = getEffectiveStatus(contribution, todayISO)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const numericActual = Number(actualAmount)

    if ((status === 'completed' || status === 'partial') && (!Number.isFinite(numericActual) || numericActual <= 0)) {
      setError('Enter a deposit amount greater than zero to confirm this deposit.')
      return
    }

    // Automatically suggest partial status if user enters less than expected
    const resolvedStatus: ContributionStatus =
      status === 'completed' && numericActual > 0 && numericActual < expectedMajor
        ? 'partial'
        : status

    setSaving(true)
    try {
      await onSave({
        contributionId: contribution.id,
        actualAmount: resolvedStatus === 'pending' || resolvedStatus === 'missed' ? 0 : numericActual,
        depositDate,
        status: resolvedStatus,
        notes: notes.trim() || null,
        isCatchUp: resolvedStatus === 'pending' || resolvedStatus === 'missed' ? false : isCatchUp,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save contribution.')
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveEntry = async () => {
    setSaving(true)
    setError(null)
    try {
      await onClear(contribution.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear deposit.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${contribution.periodLabel} · ${challengeName}`}
      subtitle={`Due ${formatReadableDate(contribution.dueDate)}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Metadata Strip */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--ink-muted)]">Transaction ID</span>
            <span className="font-mono-num text-[var(--ink)]">{contribution.transactionRef}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--ink-muted)]">Expected Contribution</span>
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {formatCurrencyFromMinor(contribution.expectedAmountMinor, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--ink-muted)]">Current Status</span>
            <ContributionStatusBadge status={effectiveStatus} />
          </div>
        </div>

        {/* Status Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--ink-secondary)]">Update Status</label>
          <div className="grid grid-cols-4 gap-1.5">
            {(['completed', 'partial', 'missed', 'pending'] as ContributionStatus[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setStatus(opt)
                  if (opt === 'completed' && (Number(actualAmount) <= 0 || !actualAmount)) {
                    setActualAmount(String(expectedMajor))
                  }
                }}
                className={`rounded-lg border py-2 text-xs font-semibold capitalize transition-colors ${
                  status === opt
                    ? opt === 'completed'
                      ? 'border-[var(--emerald)] bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                      : opt === 'partial'
                        ? 'border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning)]'
                        : opt === 'missed'
                          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink)]'
                    : 'border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        {(status === 'completed' || status === 'partial') && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--ink-secondary)]">
                  Actual Deposited ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={actualAmount}
                  onChange={(e) => setActualAmount(e.target.value)}
                  className="sw-input font-mono-num"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--ink-secondary)]">
                  Deposit Date
                </label>
                <input
                  type="date"
                  required
                  value={depositDate}
                  onChange={(e) => setDepositDate(e.target.value)}
                  className="sw-input font-mono-num"
                />
              </div>
            </div>

            {status === 'completed' &&
              Number(actualAmount) > 0 &&
              Number(actualAmount) < expectedMajor && (
                <p className="text-[11px] text-[var(--warning)]">
                  Amount is below the expected {expectedMajor}. Saving will automatically record this
                  as a <strong>Partial</strong> deposit.
                </p>
              )}

            <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isCatchUp}
                onChange={(e) => setIsCatchUp(e.target.checked)}
                className="accent-emerald-500 h-4 w-4 rounded"
              />
              Mark as a catch-up deposit
            </label>
          </>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--ink-secondary)]">
            Notes <span className="text-[var(--ink-muted)]">(optional)</span>
          </label>
          <textarea
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="UPI ref, bank transfer, or quick note..."
            className="sw-input resize-none"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
          {contribution.status === 'completed' || contribution.status === 'partial' ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleRemoveEntry}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Deposit
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="sw-btn-secondary py-2">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="sw-btn-primary py-2">
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Saving...' : 'Confirm'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
