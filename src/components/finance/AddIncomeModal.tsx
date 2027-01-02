import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Modal } from '@/components/ui/Modal'
import { useFinance } from '@/contexts/FinanceContext'
import { fromMinorUnits } from '@/lib/currency'
import { toLocalISODate } from '@/lib/date-utils'
import { PAYMENT_METHODS } from '@/lib/finance-engine'
import type { IncomeRecord, PaymentMethod } from '@/types/finance'
import type { CurrencyCode } from '@/types/savings'

interface AddIncomeModalProps {
  open: boolean
  editingIncome?: IncomeRecord | null
  onClose: () => void
}

export function AddIncomeModal({ open, editingIncome, onClose }: AddIncomeModalProps) {
  const { categories, preferences, addIncome, editIncome } = useFinance()
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.kind === 'income'),
    [categories]
  )

  const [amount, setAmount] = useState('')
  const [source, setSource] = useState('')
  const [incomeDate, setIncomeDate] = useState(toLocalISODate())
  const [categoryName, setCategoryName] = useState('Salary')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Bank transfer')
  const [accountName, setAccountName] = useState('Primary Account')
  const [currency, setCurrency] = useState<CurrencyCode>(preferences.defaultCurrency)
  const [isRecurring, setIsRecurring] = useState(false)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (editingIncome) {
      setAmount(String(fromMinorUnits(editingIncome.amountMinor)))
      setSource(editingIncome.source)
      setIncomeDate(editingIncome.incomeDate)
      setCategoryName(editingIncome.categoryName)
      setPaymentMethod(editingIncome.paymentMethod)
      setAccountName(editingIncome.accountName)
      setCurrency(editingIncome.currency)
      setIsRecurring(editingIncome.isRecurring)
      setNotes(editingIncome.notes ?? '')
    } else {
      setAmount('')
      setSource('')
      setIncomeDate(toLocalISODate())
      setCategoryName(incomeCategories[0]?.name ?? 'Salary')
      setPaymentMethod('Bank transfer')
      setAccountName('Primary Account')
      setCurrency(preferences.defaultCurrency)
      setIsRecurring(false)
      setNotes('')
    }
  }, [open, editingIncome, incomeCategories, preferences.defaultCurrency])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Income amount must be greater than zero.')
      return
    }
    if (!source.trim()) {
      setError('Please enter an income source.')
      return
    }

    setSaving(true)
    try {
      const cat = incomeCategories.find((c) => c.name === categoryName)
      const payload = {
        source: source.trim(),
        amount: numeric,
        currency,
        incomeDate,
        categoryId: cat?.id ?? null,
        categoryName,
        paymentMethod,
        accountName: accountName.trim() || 'Primary Account',
        isRecurring,
        notes: notes.trim() || null,
      }
      if (editingIncome) {
        await editIncome(editingIncome.id, payload)
      } else {
        await addIncome(payload)
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save income.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingIncome ? 'Edit Income' : 'Record Income'}
      subtitle="Track salary, freelance, business, refunds, or other income separately from expenses."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Amount *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="sw-input font-mono-num text-base font-semibold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="sw-input"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Income Source *
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="e.g. Monthly Salary, Client Project"
              className="sw-input"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Date *</label>
            <input
              type="date"
              required
              value={incomeDate}
              onChange={(e) => setIncomeDate(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Category</label>
            <select
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="sw-input"
            >
              {incomeCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="sw-input"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isRecurring}
            onChange={(e) => setIsRecurring(e.target.checked)}
            className="accent-emerald-500 h-4 w-4 rounded"
          />
          Mark as recurring income source
        </label>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--ink-secondary)]">Notes</label>
          <textarea
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes..."
            className="sw-input resize-none"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <button type="button" onClick={onClose} className="sw-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="sw-btn-primary">
            {saving ? 'Saving...' : editingIncome ? 'Update Income' : 'Save Income'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
