import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  PiggyBank,
  Plus,
  Receipt,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useFinance } from '@/contexts/FinanceContext'
import { useSavings } from '@/contexts/SavingsContext'
import { formatCurrency, formatCurrencyFromMinor, fromMinorUnits } from '@/lib/currency'
import { addDaysISO, formatReadableDate, getMonthKey } from '@/lib/date-utils'
import { generateFinancialInsights } from '@/lib/finance-engine'

interface ExpenseDashboardViewProps {
  onOpenAddExpense: () => void
  onOpenAddIncome: () => void
  onOpenScanReceipt: () => void
  onOpenTransactions: () => void
  onOpenBudgets: () => void
  onOpenSavings: () => void
}

type ChartWindow = 'daily' | 'weekly' | 'monthly' | 'yearly'

const PIE_COLORS = ['#10b981', '#06b6d4', '#f59e0b', '#ec4899', '#8b5cf6', '#3b82f6', '#64748b']

export function ExpenseDashboardView({
  onOpenAddExpense,
  onOpenAddIncome,
  onOpenScanReceipt,
  onOpenTransactions,
  onOpenBudgets,
  onOpenSavings,
}: ExpenseDashboardViewProps) {
  const { userDisplayName } = useAuth()
  const {
    expenses,
    income,
    budgets,
    budgetEvaluations,
    transactions,
    overview,
    preferences,
    loading,
  } = useFinance()
  const { todayISO } = useSavings()

  const [chartWindow, setChartWindow] = useState<ChartWindow>('daily')
  const currency = preferences.defaultCurrency

  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 17) return 'Good afternoon'
    return 'Good evening'
  }, [])

  const firstName = userDisplayName ? userDisplayName.split(/[\s@]/)[0] : 'there'

  // Time-series data for Expenditure & Income vs Expenditure
  const seriesData = useMemo(() => {
    if (chartWindow === 'daily') {
      const days: string[] = []
      for (let i = 13; i >= 0; i--) {
        days.push(addDaysISO(todayISO, -i))
      }
      return days.map((d) => {
        const exp = expenses
          .filter((e) => e.expenseDate === d)
          .reduce((s, e) => s + e.amountMinor, 0)
        const inc = income
          .filter((i) => i.incomeDate === d)
          .reduce((s, i) => s + i.amountMinor, 0)
        return {
          label: d.slice(5),
          Expense: fromMinorUnits(exp),
          Income: fromMinorUnits(inc),
        }
      })
    }

    if (chartWindow === 'weekly') {
      const buckets: Array<{ label: string; Expense: number; Income: number }> = []
      for (let w = 7; w >= 0; w--) {
        const end = addDaysISO(todayISO, -w * 7)
        const start = addDaysISO(end, -6)
        const exp = expenses
          .filter((e) => e.expenseDate >= start && e.expenseDate <= end)
          .reduce((s, e) => s + e.amountMinor, 0)
        const inc = income
          .filter((i) => i.incomeDate >= start && i.incomeDate <= end)
          .reduce((s, i) => s + i.amountMinor, 0)
        buckets.push({
          label: start.slice(5),
          Expense: fromMinorUnits(exp),
          Income: fromMinorUnits(inc),
        })
      }
      return buckets
    }

    if (chartWindow === 'monthly') {
      const months = new Map<string, { exp: number; inc: number }>()
      for (const e of expenses) {
        const k = getMonthKey(e.expenseDate)
        const curr = months.get(k) ?? { exp: 0, inc: 0 }
        curr.exp += e.amountMinor
        months.set(k, curr)
      }
      for (const i of income) {
        const k = getMonthKey(i.incomeDate)
        const curr = months.get(k) ?? { exp: 0, inc: 0 }
        curr.inc += i.amountMinor
        months.set(k, curr)
      }
      if (months.size === 0) {
        months.set(getMonthKey(todayISO), { exp: 0, inc: 0 })
      }
      return Array.from(months.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([k, v]) => ({
          label: k,
          Expense: fromMinorUnits(v.exp),
          Income: fromMinorUnits(v.inc),
        }))
    }

    // Yearly
    const years = new Map<string, { exp: number; inc: number }>()
    for (const e of expenses) {
      const y = e.expenseDate.slice(0, 4)
      const curr = years.get(y) ?? { exp: 0, inc: 0 }
      curr.exp += e.amountMinor
      years.set(y, curr)
    }
    for (const i of income) {
      const y = i.incomeDate.slice(0, 4)
      const curr = years.get(y) ?? { exp: 0, inc: 0 }
      curr.inc += i.amountMinor
      years.set(y, curr)
    }
    if (years.size === 0) {
      years.set(todayISO.slice(0, 4), { exp: 0, inc: 0 })
    }
    return Array.from(years.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([y, v]) => ({
        label: y,
        Expense: fromMinorUnits(v.exp),
        Income: fromMinorUnits(v.inc),
      }))
  }, [chartWindow, expenses, income, todayISO])

  // Category pie data (current month)
  const categoryPieData = useMemo(() => {
    const mk = getMonthKey(todayISO)
    const totals = new Map<string, number>()
    for (const e of expenses) {
      if (getMonthKey(e.expenseDate) !== mk) continue
      totals.set(e.categoryName, (totals.get(e.categoryName) ?? 0) + e.amountMinor)
    }
    return Array.from(totals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name, val]) => ({ name, value: fromMinorUnits(val) }))
  }, [expenses, todayISO])

  const insights = useMemo(
    () =>
      generateFinancialInsights({
        expenses,
        income,
        budgets,
        todayISO,
        currency,
      }),
    [expenses, income, budgets, todayISO, currency]
  )

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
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
    <div className="space-y-6 animate-fade-in">
      {/* Top Greeting & Quick Actions Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b1528] text-slate-100 p-5 sm:p-7 shadow-xl">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              SpendWise — Every Rupee, Under Control
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-white">
              {greeting}, {firstName}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-emerald-400" />
              {formatReadableDate(todayISO)} · Real-time expense, budget &amp; cash-flow overview
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenScanReceipt}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-950 transition-colors"
            >
              <Receipt className="h-4 w-4" />
              Upload Receipt
            </button>
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-900/80 hover:border-emerald-400 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
            >
              <Plus className="h-4 w-4 text-emerald-400" />
              Quick Add Expense
            </button>
            <button
              type="button"
              onClick={onOpenAddIncome}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/50 hover:bg-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-200 transition-colors"
            >
              <ArrowUpRight className="h-4 w-4 text-emerald-400" />
              Add Income
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl"
        />
      </section>

      {/* 6 Financial Overview Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="sw-card p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Total Income This Month</span>
            <ArrowUpRight className="h-4 w-4 text-[var(--emerald)]" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono-num text-[var(--emerald)]">
            {formatCurrencyFromMinor(overview.monthIncomeMinor, currency)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-muted)]">Recorded monthly inflows</div>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Total Expenses This Month</span>
            <ArrowDownRight className="h-4 w-4 text-[var(--danger)]" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(overview.monthExpenseMinor, currency)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
            Excludes savings transfers
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Remaining Monthly Budget</span>
            <TrendingDown className="h-4 w-4 text-[var(--info)]" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {overview.totalBudgetMinor > 0
              ? formatCurrencyFromMinor(overview.remainingBudgetMinor, currency)
              : 'Not Set'}
          </div>
          <button
            type="button"
            onClick={onOpenBudgets}
            className="mt-1 text-[11px] font-semibold text-[var(--emerald)] hover:underline"
          >
            {overview.totalBudgetMinor > 0
              ? `Of ${formatCurrencyFromMinor(overview.totalBudgetMinor, currency)} budget →`
              : 'Configure monthly budget →'}
          </button>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Current Balance</span>
            <Wallet className="h-4 w-4 text-[var(--emerald)]" />
          </div>
          <div
            className={`mt-2.5 text-2xl font-bold font-mono-num ${
              overview.currentBalanceMinor >= 0 ? 'text-[var(--ink)]' : 'text-[var(--danger)]'
            }`}
          >
            {formatCurrencyFromMinor(overview.currentBalanceMinor, currency)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
            Net recorded income minus expenses
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Today&apos;s Expenditure</span>
            <TrendingUp className="h-4 w-4 text-[var(--warning)]" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(overview.todayExpenseMinor, currency)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
            Spent on {formatReadableDate(todayISO)}
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Savings This Month</span>
            <PiggyBank className="h-4 w-4 text-[var(--emerald)]" />
          </div>
          <div className="mt-2.5 text-2xl font-bold font-mono-num text-[var(--emerald)]">
            {formatCurrencyFromMinor(overview.savingsThisMonthMinor, currency)}
          </div>
          <button
            type="button"
            onClick={onOpenSavings}
            className="mt-1 text-[11px] font-semibold text-[var(--emerald)] hover:underline"
          >
            Open Savings Hub →
          </button>
        </div>
      </section>

      {/* Timeframe Switcher + Charts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[var(--ink)]">Spending &amp; Cash-Flow Charts</h2>
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1">
            {(['daily', 'weekly', 'monthly', 'yearly'] as ChartWindow[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setChartWindow(w)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  chartWindow === w
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {/* Expenditure Trend */}
          <div className="sw-card p-5 xl:col-span-2">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-[var(--ink)] capitalize">
                {chartWindow} Income vs Expenditure
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Updates automatically whenever you add, scan, or edit transactions.
              </p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={seriesData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="label" stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
                  <YAxis stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border)',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    formatter={(v: number) => formatCurrency(v, currency)}
                  />
                  <Legend />
                  <Bar dataKey="Income" fill="#10b981" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="Expense" fill="#f97316" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category Donut */}
          <div className="sw-card p-5">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-[var(--ink)]">Category Breakdown</h3>
              <p className="text-xs text-[var(--ink-muted)]">This month&apos;s expense share.</p>
            </div>
            {categoryPieData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-[var(--ink-muted)] text-center px-4">
                No expenses recorded this month yet. Add or scan a receipt to view category splits.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryPieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {categoryPieData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Spending Trend Line */}
        <div className="sw-card p-5">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-[var(--ink)] capitalize">
              {chartWindow} Spending Trend
            </h3>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seriesData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="expTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="label" stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
                <YAxis stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
                <Area
                  type="monotone"
                  dataKey="Expense"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#expTrendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Insights + Budget Utilization + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Smart Insights */}
        <div className="sw-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--ink)]">Smart Financial Insights</h3>
          <div className="space-y-2.5">
            {insights.map((ins) => (
              <div
                key={ins.id}
                className={`rounded-xl border p-3 text-xs leading-relaxed ${
                  ins.tone === 'warning'
                    ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--ink)]'
                    : ins.tone === 'positive'
                      ? 'border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--ink)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {ins.text}
              </div>
            ))}
          </div>
        </div>

        {/* Budget Utilization */}
        <div className="sw-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--ink)]">Budget Utilization</h3>
            <button
              type="button"
              onClick={onOpenBudgets}
              className="text-xs font-semibold text-[var(--emerald)] hover:underline"
            >
              Manage
            </button>
          </div>
          {budgetEvaluations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--ink-muted)]">
              No budgets configured yet.
            </div>
          ) : (
            <div className="space-y-3">
              {budgetEvaluations.slice(0, 4).map((ev) => (
                <div key={ev.budget.id} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-[var(--ink)]">{ev.budget.name}</span>
                    <span className="font-mono-num text-[var(--ink-muted)]">
                      {ev.utilizationPct}%
                    </span>
                  </div>
                  <div className="sw-progress-track h-2">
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
              ))}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="sw-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--ink)]">Recent Transactions</h3>
            <button
              type="button"
              onClick={onOpenTransactions}
              className="text-xs font-semibold text-[var(--emerald)] hover:underline"
            >
              View All →
            </button>
          </div>
          {transactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--ink-muted)]">
              No transactions recorded yet. Use Quick Add Expense or Upload Receipt to start.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {transactions.slice(0, 5).map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--ink)] truncate">{t.title}</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {t.categoryName} · {formatReadableDate(t.date)}
                    </div>
                  </div>
                  <span
                    className={`font-mono-num font-semibold shrink-0 ${
                      t.kind === 'income' ? 'text-[var(--emerald)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {t.kind === 'income' ? '+' : '-'}
                    {formatCurrencyFromMinor(t.amountMinor, t.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
