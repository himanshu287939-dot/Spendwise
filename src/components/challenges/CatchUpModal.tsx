import { useEffect, useMemo, useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import type { CurrencyCode, SavingsContribution } from '@/types/savings'
import { formatCurrencyFromMinor, sumMinorUnits } from '@/lib/currency'
import { formatReadableDate, toLocalISODate } from '@/lib/date-utils'

interface CatchUpModalProps {
  open: boolean
  missedContributions: SavingsContribution[]
  challengeName: string
  currency: CurrencyCode
  onClose: () => void
  onCatchUp: (ids: string[], depositDate: string, notes?: string) => Promise<void>
}

export function CatchUpModal({
  open,
  missedContributions,
  challengeName,
  currency,
  onClose,
  onCatchUp,
}: CatchUpModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [depositDate, setDepositDate] = useState(toLocalISODate())
  const [notes, setNotes] = useState('Catch-up deposit')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setSelectedIds(missedContributions.map((c) => c.id))
      setDepositDate(toLocalISODate())
    }
  }, [open, missedContributions])

  const selectedTotalMinor = useMemo(() => {
    const idSet = new Set(selectedIds)
    return sumMinorUnits(
      missedContributions
        .filter((c) => idSet.has(c.id))
        .map((c) => c.expectedAmountMinor)
    )
  }, [missedContributions, selectedIds])

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleConfirm = async () => {
    if (selectedIds.length === 0) return
    setBusy(true)
    try {
      await onCatchUp(selectedIds, depositDate, notes)
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Missed Contribution Recovery"
      subtitle={`Catch up missed periods for ${challengeName}. Duplicates are automatically skipped.`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--ink-muted)]">
            {selectedIds.length} of {missedContributions.length} selected
          </span>
          <button
            type="button"
            onClick={() =>
              setSelectedIds(
                selectedIds.length === missedContributions.length
                  ? []
                  : missedContributions.map((c) => c.id)
              )
            }
            className="font-semibold text-[var(--emerald)] hover:underline"
          >
            {selectedIds.length === missedContributions.length ? 'Clear all' : 'Select all'}
          </button>
        </div>

        <div className="max-h-60 overflow-y-auto rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]">
          {missedContributions.map((c) => {
            const checked = selectedIds.includes(c.id)
            return (
              <label
                key={c.id}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                  checked ? 'bg-[var(--emerald-soft)]' : 'hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(c.id)}
                    className="accent-emerald-500 h-4 w-4 rounded"
                  />
                  <div>
                    <div className="font-medium text-[var(--ink)]">{c.periodLabel}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Due {formatReadableDate(c.dueDate)}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num font-semibold text-[var(--ink)]">
                  {formatCurrencyFromMinor(c.expectedAmountMinor, currency)}
                </span>
              </label>
            )
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Deposit Date</label>
            <input
              type="date"
              value={depositDate}
              onChange={(e) => setDepositDate(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Note</label>
            <input
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="sw-input"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-4 py-3">
          <span className="text-xs font-medium text-[var(--emerald-ink)]">
            Total Catch-Up Deposit
          </span>
          <span className="text-lg font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(selectedTotalMinor, currency)}
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="sw-btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || selectedIds.length === 0}
            onClick={handleConfirm}
            className="sw-btn-primary"
          >
            <CheckCheck className="h-4 w-4" />
            {busy ? 'Recording...' : `Confirm ${selectedIds.length} Deposits`}
          </button>
        </div>
      </div>
    </Modal>
  )
}
