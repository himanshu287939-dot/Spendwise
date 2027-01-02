import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, MapPin, Upload } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useFinance } from '@/contexts/FinanceContext'
import { fromMinorUnits, toMinorUnits } from '@/lib/currency'
import { toLocalISODate } from '@/lib/date-utils'
import { findPossibleDuplicateExpenses, PAYMENT_METHODS } from '@/lib/finance-engine'
import { uploadReceiptAttachment } from '@/lib/finance-repository'
import type { ExpenseRecord, PaymentMethod } from '@/types/finance'
import type { CurrencyCode } from '@/types/savings'

interface AddExpenseModalProps {
  open: boolean
  editingExpense?: ExpenseRecord | null
  onClose: () => void
}

export function AddExpenseModal({ open, editingExpense, onClose }: AddExpenseModalProps) {
  const { userId } = useAuth()
  const { categories, expenses, preferences, addExpense, editExpense } = useFinance()

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense'),
    [categories]
  )

  const [amount, setAmount] = useState('')
  const [title, setTitle] = useState('')
  const [merchant, setMerchant] = useState('')
  const [expenseDate, setExpenseDate] = useState(toLocalISODate())
  const [expenseTime, setExpenseTime] = useState('')
  const [categoryName, setCategoryName] = useState('Food and dining')
  const [subcategory, setSubcategory] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI')
  const [accountName, setAccountName] = useState('Primary Account')
  const [currency, setCurrency] = useState<CurrencyCode>(preferences.defaultCurrency)
  const [tagsRaw, setTagsRaw] = useState('')
  const [notes, setNotes] = useState('')
  const [locationLabel, setLocationLabel] = useState('')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [ignoreDuplicate, setIgnoreDuplicate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setIgnoreDuplicate(false)
    setReceiptFile(null)

    if (editingExpense) {
      setAmount(String(fromMinorUnits(editingExpense.amountMinor)))
      setTitle(editingExpense.title)
      setMerchant(editingExpense.merchant)
      setExpenseDate(editingExpense.expenseDate)
      setExpenseTime(editingExpense.expenseTime ?? '')
      setCategoryName(editingExpense.categoryName)
      setSubcategory(editingExpense.subcategory ?? '')
      setPaymentMethod(editingExpense.paymentMethod)
      setAccountName(editingExpense.accountName)
      setCurrency(editingExpense.currency)
      setTagsRaw(editingExpense.tags.join(', '))
      setNotes(editingExpense.notes ?? '')
      setLocationLabel(editingExpense.locationLabel ?? '')
    } else {
      setAmount('')
      setTitle('')
      setMerchant('')
      setExpenseDate(toLocalISODate())
      setExpenseTime('')
      setCategoryName(expenseCategories[0]?.name ?? 'Food and dining')
      setSubcategory('')
      setPaymentMethod('UPI')
      setAccountName('Primary Account')
      setCurrency(preferences.defaultCurrency)
      setTagsRaw('')
      setNotes('')
      setLocationLabel('')
    }
  }, [open, editingExpense, expenseCategories, preferences.defaultCurrency])

  const possibleDuplicates = useMemo(() => {
    if (editingExpense) return []
    const numeric = Number(amount)
    if (!Number.isFinite(numeric) || numeric <= 0) return []
    return findPossibleDuplicateExpenses(
      {
        merchant: merchant || title,
        amountMinor: toMinorUnits(numeric),
        expenseDate,
      },
      expenses
    )
  }, [editingExpense, amount, merchant, title, expenseDate, expenses])

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setError('Location is not supported by your browser.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationLabel(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`)
      },
      () => {
        setError('Location permission was denied or unavailable.')
      },
      { timeout: 6000 }
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter an amount greater than 0.')
      return
    }
    if (!title.trim()) {
      setError('Please enter an expense title.')
      return
    }
    if (possibleDuplicates.length > 0 && !ignoreDuplicate) {
      setError('Possible duplicate expense detected below. Tick "Save anyway" if this is a separate transaction.')
      return
    }

    setSaving(true)
    try {
      let receiptAttachmentId: string | null = editingExpense?.receiptAttachmentId ?? null
      if (receiptFile) {
        const uploaded = await uploadReceiptAttachment(
          userId,
          receiptFile,
          'verified',
          'manual-attachment',
          null,
          null
        )
        receiptAttachmentId = uploaded.id
      }

      const matchedCat = expenseCategories.find((c) => c.name === categoryName)
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      const payload = {
        title: title.trim(),
        merchant: merchant.trim() || title.trim(),
        amount: numericAmount,
        currency,
        expenseDate,
        expenseTime: expenseTime || null,
        categoryId: matchedCat?.id ?? null,
        categoryName,
        subcategory: subcategory.trim() || null,
        paymentMethod,
        accountName: accountName.trim() || 'Primary Account',
        notes: notes.trim() || null,
        tags,
        locationLabel: locationLabel.trim() || null,
        receiptAttachmentId,
      }

      if (editingExpense) {
        await editExpense(editingExpense.id, payload)
      } else {
        await addExpense({ ...payload, source: 'manual' })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save expense.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? 'Edit Expense' : 'Add Expense'}
      subtitle="Record an expenditure with category, payment method, and optional receipt."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Expense Title *
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekly groceries, Metro pass, Lunch"
              className="sw-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Merchant / Recipient
            </label>
            <input
              type="text"
              maxLength={120}
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="e.g. Reliance Smart"
              className="sw-input"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Date *</label>
            <input
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Time <span className="text-[var(--ink-muted)]">(optional)</span>
            </label>
            <input
              type="time"
              value={expenseTime}
              onChange={(e) => setExpenseTime(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Category *</label>
            <select
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="sw-input"
            >
              {expenseCategories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Subcategory <span className="text-[var(--ink-muted)]">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={60}
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              placeholder="e.g. Coffee, Petrol"
              className="sw-input"
            />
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Account / Wallet
            </label>
            <input
              type="text"
              maxLength={60}
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Primary Account / HDFC / Cash"
              className="sw-input"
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
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Tags <span className="text-[var(--ink-muted)]">(comma separated)</span>
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="essential, work"
              className="sw-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Location <span className="text-[var(--ink-muted)]">(optional)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="City or store location"
                className="sw-input"
              />
              <button
                type="button"
                onClick={handleRequestLocation}
                title="Use current location (permission-based)"
                className="sw-btn-secondary px-3 shrink-0"
              >
                <MapPin className="h-4 w-4 text-[var(--emerald)]" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Receipt Attachment <span className="text-[var(--ink-muted)]">(optional)</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--ink-secondary)] cursor-pointer hover:border-[var(--emerald)]">
              <Upload className="h-4 w-4 text-[var(--emerald)] shrink-0" />
              <span className="truncate">
                {receiptFile ? receiptFile.name : 'Attach JPEG, PNG, or WEBP'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                className="hidden"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--ink-secondary)]">Notes</label>
          <textarea
            rows={2}
            maxLength={800}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional details about this expense..."
            className="sw-input resize-none"
          />
        </div>

        {possibleDuplicates.length > 0 && (
          <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-[var(--warning)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Possible duplicate detected ({possibleDuplicates[0]?.title} on{' '}
              {possibleDuplicates[0]?.expenseDate})
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-[var(--ink)]">
              <input
                type="checkbox"
                checked={ignoreDuplicate}
                onChange={(e) => setIgnoreDuplicate(e.target.checked)}
                className="accent-emerald-500 h-4 w-4 rounded"
              />
              Save anyway (this is a separate transaction)
            </label>
          </div>
        )}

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
            {saving ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
