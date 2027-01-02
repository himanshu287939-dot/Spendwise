import { useMemo, useState } from 'react'
import {
  Download,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useFinance } from '@/contexts/FinanceContext'
import { formatCurrencyFromMinor, sumMinorUnits } from '@/lib/currency'
import { formatReadableDate, toLocalISODate } from '@/lib/date-utils'
import {
  buildFinanceCsv,
  openPrintableFinanceReport,
  PAYMENT_METHODS,
} from '@/lib/finance-engine'
import { getReceiptSignedUrl } from '@/lib/finance-repository'
import { triggerCsvDownload } from '@/lib/savings-engine'
import type { ExpenseRecord, IncomeRecord, UnifiedTransaction } from '@/types/finance'

interface TransactionsViewProps {
  onOpenAddExpense: () => void
  onOpenAddIncome: () => void
  onOpenScanReceipt: () => void
  onEditExpense: (expense: ExpenseRecord) => void
  onEditIncome: (income: IncomeRecord) => void
}

export function TransactionsView({
  onOpenAddExpense,
  onOpenAddIncome,
  onOpenScanReceipt,
  onEditExpense,
  onEditIncome,
}: TransactionsViewProps) {
  const { userId } = useAuth()
  const {
    transactions,
    categories,
    receipts,
    preferences,
    removeExpense,
    removeIncome,
  } = useFinance()

  const [search, setSearch] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | 'expense' | 'income'>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'lowest'>('newest')
  const [visibleLimit, setVisibleLimit] = useState(50)

  const [deleteTarget, setDeleteTarget] = useState<UnifiedTransaction | null>(null)
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const minMinor = minAmount ? Math.round(Number(minAmount) * 100) : 0

    const list = transactions.filter((t) => {
      if (kindFilter !== 'all' && t.kind !== kindFilter) return false
      if (categoryFilter !== 'all' && t.categoryName !== categoryFilter) return false
      if (methodFilter !== 'all' && t.paymentMethod !== methodFilter) return false
      if (fromDate && t.date < fromDate) return false
      if (toDate && t.date > toDate) return false
      if (minMinor > 0 && t.amountMinor < minMinor) return false
      if (!q) return true
      return (
        t.title.toLowerCase().includes(q) ||
        t.counterparty.toLowerCase().includes(q) ||
        t.categoryName.toLowerCase().includes(q) ||
        (t.notes ?? '').toLowerCase().includes(q) ||
        (t.transactionRef ?? '').toLowerCase().includes(q)
      )
    })

    if (sortBy === 'highest') {
      return [...list].sort((a, b) => b.amountMinor - a.amountMinor)
    }
    if (sortBy === 'lowest') {
      return [...list].sort((a, b) => a.amountMinor - b.amountMinor)
    }
    return list
  }, [transactions, search, kindFilter, categoryFilter, methodFilter, fromDate, toDate, minAmount, sortBy])

  const groupedByDate = useMemo(() => {
    const slice = filtered.slice(0, visibleLimit)
    const map = new Map<string, UnifiedTransaction[]>()
    for (const item of slice) {
      const arr = map.get(item.date) ?? []
      arr.push(item)
      map.set(item.date, arr)
    }
    return Array.from(map.entries())
  }, [filtered, visibleLimit])

  const handleViewReceipt = async (receiptId: string) => {
    const rec = receipts.find((r) => r.id === receiptId)
    if (!rec) return
    const signed = await getReceiptSignedUrl(userId, rec.storagePath)
    if (signed) {
      setReceiptPreviewUrl(signed)
    } else {
      setReceiptPreviewUrl(null)
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">Transaction History</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Search, filter, group by date, inspect receipts, and export CSV or PDF reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpenScanReceipt} className="sw-btn-secondary py-2 text-xs">
            <Receipt className="h-3.5 w-3.5 text-[var(--emerald)]" /> Scan Receipt
          </button>
          <button type="button" onClick={onOpenAddIncome} className="sw-btn-secondary py-2 text-xs">
            <Plus className="h-3.5 w-3.5 text-[var(--emerald)]" /> Income
          </button>
          <button type="button" onClick={onOpenAddExpense} className="sw-btn-primary py-2 text-xs">
            <Plus className="h-3.5 w-3.5" /> Expense
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <section className="sw-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, title, ref, or notes..."
              className="sw-input pl-8 py-2 text-xs"
            />
          </div>

          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'all' | 'expense' | 'income')}
            className="sw-input py-2 text-xs"
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses Only</option>
            <option value="income">Income Only</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="sw-input py-2 text-xs"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="sw-input py-2 text-xs"
          >
            <option value="all">All Payment Methods</option>
            {PAYMENT_METHODS.map((pm) => (
              <option key={pm} value={pm}>
                {pm}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              className="sw-input w-auto py-1.5 text-xs font-mono-num"
            />
            <span className="text-[var(--ink-muted)]">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              className="sw-input w-auto py-1.5 text-xs font-mono-num"
            />
            <input
              type="number"
              min="0"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              placeholder="Min ₹"
              className="sw-input w-24 py-1.5 text-xs font-mono-num"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'highest' | 'lowest')}
              className="sw-input w-auto py-1.5 text-xs"
            >
              <option value="newest">Newest First</option>
              <option value="highest">Highest Amount</option>
              <option value="lowest">Lowest Amount</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const csv = buildFinanceCsv(filtered)
                triggerCsvDownload(csv, `spendwise-transactions-${toLocalISODate()}.csv`)
              }}
              className="sw-btn-secondary py-1.5 px-3 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() =>
                openPrintableFinanceReport({
                  title: 'Transaction History Report',
                  dateRangeLabel:
                    fromDate || toDate
                      ? `${fromDate || 'Start'} to ${toDate || 'Present'}`
                      : 'All Recorded Dates',
                  currency: preferences.defaultCurrency,
                  transactions: filtered,
                })
              }
              className="sw-btn-secondary py-1.5 px-3 text-xs"
            >
              <FileText className="h-3.5 w-3.5" /> PDF Report
            </button>
          </div>
        </div>
      </section>

      {/* Daily Grouped Ledger */}
      {groupedByDate.length === 0 ? (
        <div className="sw-card p-10 text-center text-sm text-[var(--ink-muted)]">
          No matching transactions found.
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([date, dayItems]) => {
            const dayExpense = sumMinorUnits(
              dayItems.filter((i) => i.kind === 'expense').map((i) => i.amountMinor)
            )
            const dayIncome = sumMinorUnits(
              dayItems.filter((i) => i.kind === 'income').map((i) => i.amountMinor)
            )

            return (
              <div key={date} className="sw-card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-subtle)] px-4 py-2.5 border-b border-[var(--border)] text-xs">
                  <span className="font-semibold text-[var(--ink)]">
                    {formatReadableDate(date)}
                  </span>
                  <div className="flex items-center gap-4 font-mono-num">
                    {dayIncome > 0 && (
                      <span className="text-[var(--emerald)]">
                        +{formatCurrencyFromMinor(dayIncome, preferences.defaultCurrency)}
                      </span>
                    )}
                    {dayExpense > 0 && (
                      <span className="text-[var(--ink-secondary)]">
                        -{formatCurrencyFromMinor(dayExpense, preferences.defaultCurrency)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {dayItems.map((t) => (
                    <div
                      key={t.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--bg-subtle)]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--ink)] truncate">
                            {t.title}
                          </span>
                          <span className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                            {t.categoryName}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--ink-muted)] flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>{t.counterparty}</span>
                          <span>{t.paymentMethod}</span>
                          {t.transactionRef && (
                            <span className="font-mono-num">Ref: {t.transactionRef}</span>
                          )}
                          {t.notes && <span className="italic">{t.notes}</span>}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span
                          className={`text-sm font-bold font-mono-num ${
                            t.kind === 'income' ? 'text-[var(--emerald)]' : 'text-[var(--ink)]'
                          }`}
                        >
                          {t.kind === 'income' ? '+' : '-'}
                          {formatCurrencyFromMinor(t.amountMinor, t.currency)}
                        </span>

                        <div className="flex items-center gap-1">
                          {t.receiptAttachmentId && (
                            <button
                              type="button"
                              onClick={() => void handleViewReceipt(t.receiptAttachmentId!)}
                              title="View receipt attachment"
                              className="rounded-lg p-1.5 text-[var(--emerald)] hover:bg-[var(--emerald-soft)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (t.rawExpense) onEditExpense(t.rawExpense)
                              else if (t.rawIncome) onEditIncome(t.rawIncome)
                            }}
                            aria-label="Edit transaction"
                            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(t)}
                            aria-label="Delete transaction"
                            className="rounded-lg p-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}

          {filtered.length > visibleLimit && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + 50)}
                className="sw-btn-secondary text-xs"
              >
                Load more ({filtered.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Transaction?"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-sm text-[var(--ink-secondary)]">
          <p>
            Permanently delete <strong>{deleteTarget?.title}</strong>? All dashboards and budgets
            will recalculate automatically.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="sw-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!deleteTarget) return
                const target = deleteTarget
                setDeleteTarget(null)
                if (target.rawExpense) await removeExpense(target.rawExpense.id)
                else if (target.rawIncome) await removeIncome(target.rawIncome.id)
              }}
              className="rounded-lg bg-red-600 hover:bg-red-500 px-4 py-2 text-sm font-semibold text-white"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>

      {/* Receipt Signed URL Preview Modal */}
      <Modal
        open={receiptPreviewUrl !== null}
        onClose={() => setReceiptPreviewUrl(null)}
        title="Receipt Attachment"
        maxWidthClass="max-w-lg"
      >
        {receiptPreviewUrl && (
          <img
            src={receiptPreviewUrl}
            alt="Attached receipt"
            className="w-full max-h-[70vh] object-contain rounded-xl"
          />
        )}
      </Modal>
    </div>
  )
}
