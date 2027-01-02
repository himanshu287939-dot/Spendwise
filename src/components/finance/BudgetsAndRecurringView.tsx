import { useMemo, useState, type FormEvent } from 'react'
import { Pause, Play, Plus, RefreshCw, Trash2, AlertTriangle } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useFinance } from '@/contexts/FinanceContext'
import { useSavings } from '@/contexts/SavingsContext'
import { formatCurrencyFromMinor } from '@/lib/currency'
import { addDaysISO, addMonthsISO, formatReadableDate, getMonthKey } from '@/lib/date-utils'
import { PAYMENT_METHODS } from '@/lib/finance-engine'
import type { BudgetPeriodType, PaymentMethod, RecurringFrequency } from '@/types/finance'

export function BudgetsAndRecurringView() {
  const {
    categories,
    budgetEvaluations,
    recurring,
    preferences,
    addBudget,
    removeBudget,
    addRecurring,
    setRecurringStatus,
    removeRecurring,
    runDueRecurring,
  } = useFinance()
  const { todayISO } = useSavings()

  const currency = preferences.defaultCurrency
  const [subTab, setSubTab] = useState<'budgets' | 'recurring'>('budgets')

  // Budget Modal State
  const [budgetModalOpen, setBudgetModalOpen] = useState(false)
  const [bName, setBName] = useState('')
  const [bCategory, setBCategory] = useState<string>('OVERALL')
  const [bPeriod, setBPeriod] = useState<BudgetPeriodType>('monthly')
  const [bAmount, setBAmount] = useState('')
  const [bStart, setBStart] = useState(`${getMonthKey(todayISO)}-01`)
  const [bEnd, setBEnd] = useState(addDaysISO(addMonthsISO(`${getMonthKey(todayISO)}-01`, 1), -1))

  // Recurring Modal State
  const [recModalOpen, setRecModalOpen] = useState(false)
  const [rKind, setRKind] = useState<'expense' | 'income'>('expense')
  const [rTitle, setRTitle] = useState('')
  const [rCounterparty, setRCounterparty] = useState('')
  const [rCategory, setRCategory] = useState('Bills and utilities')
  const [rAmount, setRAmount] = useState('')
  const [rMethod, setRMethod] = useState<PaymentMethod>('UPI')
  const [rFrequency, setRFrequency] = useState<RecurringFrequency>('monthly')
  const [rIntervalDays, setRIntervalDays] = useState('30')
  const [rStartDate, setRStartDate] = useState(todayISO)

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense'),
    [categories]
  )
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.kind === 'income'),
    [categories]
  )

  const handleCreateBudget = async (e: FormEvent) => {
    e.preventDefault()
    const amt = Number(bAmount)
    if (!Number.isFinite(amt) || amt <= 0) return
    await addBudget({
      name: bName.trim() || (bCategory === 'OVERALL' ? 'Monthly Overall Budget' : `${bCategory} Budget`),
      categoryName: bCategory === 'OVERALL' ? null : bCategory,
      periodType: bPeriod,
      amount: amt,
      currency,
      startDate: bStart,
      endDate: bEnd,
      alertThresholds: [50, 75, 90, 100],
    })
    setBudgetModalOpen(false)
    setBName('')
    setBAmount('')
  }

  const handleCreateRecurring = async (e: FormEvent) => {
    e.preventDefault()
    const amt = Number(rAmount)
    if (!Number.isFinite(amt) || amt <= 0) return
    await addRecurring({
      kind: rKind,
      title: rTitle.trim(),
      merchantOrSource: rCounterparty.trim() || rTitle.trim(),
      categoryName: rCategory,
      amount: amt,
      currency,
      paymentMethod: rMethod,
      frequency: rFrequency,
      intervalDays: rFrequency === 'custom' ? Math.max(1, Number(rIntervalDays) || 30) : null,
      startDate: rStartDate,
    })
    setRecModalOpen(false)
    setRTitle('')
    setRCounterparty('')
    setRAmount('')
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">Budgets &amp; Recurring</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Set spending limits with 50/75/90/100% smart alerts and automate recurring bills or income.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setBudgetModalOpen(true)}
            className="sw-btn-primary py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> New Budget
          </button>
          <button
            type="button"
            onClick={() => setRecModalOpen(true)}
            className="sw-btn-secondary py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--emerald)]" /> Recurring Rule
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1">
        <button
          type="button"
          onClick={() => setSubTab('budgets')}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'budgets'
              ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
              : 'text-[var(--ink-muted)]'
          }`}
        >
          Budgets ({budgetEvaluations.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('recurring')}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            subTab === 'recurring'
              ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
              : 'text-[var(--ink-muted)]'
          }`}
        >
          Recurring Schedules ({recurring.length})
        </button>
      </div>

      {subTab === 'budgets' ? (
        budgetEvaluations.length === 0 ? (
          <div className="sw-card p-10 text-center space-y-3">
            <p className="text-sm text-[var(--ink-muted)]">
              No budgets set yet. Create an overall monthly budget or category-specific limits.
            </p>
            <button
              type="button"
              onClick={() => setBudgetModalOpen(true)}
              className="sw-btn-primary text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Create First Budget
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {budgetEvaluations.map((ev) => (
              <div key={ev.budget.id} className="sw-card p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[var(--ink)]">{ev.budget.name}</h3>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {ev.budget.categoryName ?? 'Overall Spending'} ·{' '}
                      <span className="capitalize">{ev.budget.periodType}</span> ·{' '}
                      {formatReadableDate(ev.budget.startDate)} →{' '}
                      {formatReadableDate(ev.budget.endDate)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeBudget(ev.budget.id)}
                    aria-label="Delete budget"
                    className="rounded-lg p-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-mono-num text-[var(--ink)] font-semibold">
                      {formatCurrencyFromMinor(ev.spentMinor, ev.budget.currency)} spent
                    </span>
                    <span className="font-mono-num text-[var(--ink-muted)]">
                      {ev.utilizationPct}% of{' '}
                      {formatCurrencyFromMinor(ev.budget.amountMinor, ev.budget.currency)}
                    </span>
                  </div>
                  <div className="sw-progress-track h-2.5">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, ev.utilizationPct)}%`,
                        backgroundColor:
                          ev.utilizationPct >= 100
                            ? 'var(--danger)'
                            : ev.utilizationPct >= 75
                              ? 'var(--warning)'
                              : 'var(--emerald)',
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-muted)]">
                    Remaining:{' '}
                    <strong className="font-mono-num text-[var(--ink)]">
                      {formatCurrencyFromMinor(ev.remainingMinor, ev.budget.currency)}
                    </strong>
                  </span>
                  {ev.triggeredThreshold !== null && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        ev.triggeredThreshold >= 100
                          ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {ev.triggeredThreshold}% Alert
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void runDueRecurring()}
              className="sw-btn-secondary py-1.5 px-3 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[var(--emerald)]" /> Check &amp; Post Due Schedules
            </button>
          </div>

          {recurring.length === 0 ? (
            <div className="sw-card p-10 text-center text-sm text-[var(--ink-muted)]">
              No recurring schedules configured yet. Add rent, subscriptions, internet bills, or salary.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recurring.map((r) => (
                <div key={r.id} className="sw-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-[var(--ink)]">{r.title}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            r.kind === 'income'
                              ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                              : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {r.kind}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                        {r.categoryName} · <span className="capitalize">{r.frequency}</span> · Next:{' '}
                        {formatReadableDate(r.nextRunDate)}
                      </p>
                    </div>
                    <span className="text-base font-bold font-mono-num text-[var(--ink)]">
                      {formatCurrencyFromMinor(r.amountMinor, r.currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs">
                    <span className="capitalize text-[var(--ink-muted)]">Status: {r.status}</span>
                    <div className="flex items-center gap-1.5">
                      {r.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => void setRecurringStatus(r.id, 'paused')}
                          className="sw-btn-secondary py-1 px-2.5 text-xs"
                        >
                          <Pause className="h-3 w-3" /> Pause
                        </button>
                      ) : r.status === 'paused' ? (
                        <button
                          type="button"
                          onClick={() => void setRecurringStatus(r.id, 'active')}
                          className="sw-btn-primary py-1 px-2.5 text-xs"
                        >
                          <Play className="h-3 w-3" /> Resume
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void removeRecurring(r.id)}
                        className="rounded-lg p-1.5 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Budget Modal */}
      <Modal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        title="Create Budget"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateBudget} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Budget Scope</label>
            <select
              value={bCategory}
              onChange={(e) => setBCategory(e.target.value)}
              className="sw-input"
            >
              <option value="OVERALL">Overall Budget (All Categories)</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">Period</label>
              <select
                value={bPeriod}
                onChange={(e) => {
                  const p = e.target.value as BudgetPeriodType
                  setBPeriod(p)
                  if (p === 'weekly') {
                    setBStart(todayISO)
                    setBEnd(addDaysISO(todayISO, 6))
                  } else if (p === 'monthly') {
                    const s = `${getMonthKey(todayISO)}-01`
                    setBStart(s)
                    setBEnd(addDaysISO(addMonthsISO(s, 1), -1))
                  }
                }}
                className="sw-input"
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">
                Limit ({currency})
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={bAmount}
                onChange={(e) => setBAmount(e.target.value)}
                className="sw-input font-mono-num"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Budget Name</label>
            <input
              type="text"
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="e.g. Monthly Groceries Limit"
              className="sw-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">Start Date</label>
              <input
                type="date"
                required
                value={bStart}
                onChange={(e) => setBStart(e.target.value)}
                className="sw-input font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">End Date</label>
              <input
                type="date"
                required
                value={bEnd}
                onChange={(e) => setBEnd(e.target.value)}
                className="sw-input font-mono-num"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBudgetModalOpen(false)}
              className="sw-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="sw-btn-primary">
              Save Budget
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Recurring Modal */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title="Schedule Recurring Transaction"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateRecurring} className="space-y-3.5">
          <div className="grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-1">
            {(['expense', 'income'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setRKind(k)
                  setRCategory(k === 'expense' ? 'Bills and utilities' : 'Salary')
                }}
                className={`rounded-md py-1.5 text-xs font-semibold capitalize ${
                  rKind === k ? 'bg-[var(--bg-elevated)] text-[var(--ink)]' : 'text-[var(--ink-muted)]'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Title *</label>
            <input
              type="text"
              required
              value={rTitle}
              onChange={(e) => setRTitle(e.target.value)}
              placeholder="e.g. House Rent, Broadband, Monthly Salary"
              className="sw-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={rAmount}
                onChange={(e) => setRAmount(e.target.value)}
                className="sw-input font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">Category</label>
              <select
                value={rCategory}
                onChange={(e) => setRCategory(e.target.value)}
                className="sw-input"
              >
                {(rKind === 'expense' ? expenseCategories : incomeCategories).map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">Frequency</label>
              <select
                value={rFrequency}
                onChange={(e) => setRFrequency(e.target.value as RecurringFrequency)}
                className="sw-input"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="custom">Custom Days</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">Start Date</label>
              <input
                type="date"
                required
                value={rStartDate}
                onChange={(e) => setRStartDate(e.target.value)}
                className="sw-input font-mono-num"
              />
            </div>
          </div>

          {rFrequency === 'custom' && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">
                Repeat Every (Days)
              </label>
              <input
                type="number"
                min="1"
                value={rIntervalDays}
                onChange={(e) => setRIntervalDays(e.target.value)}
                className="sw-input font-mono-num"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Payment Method
            </label>
            <select
              value={rMethod}
              onChange={(e) => setRMethod(e.target.value as PaymentMethod)}
              className="sw-input"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRecModalOpen(false)}
              className="sw-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="sw-btn-primary">
              Save Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
