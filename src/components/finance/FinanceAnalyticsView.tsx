import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Download, FileText } from 'lucide-react'
import { useFinance } from '@/contexts/FinanceContext'
import { useSavings } from '@/contexts/SavingsContext'
import { formatCurrency, formatCurrencyFromMinor, fromMinorUnits, sumMinorUnits } from '@/lib/currency'
import { addMonthsISO, formatReadableDate, getMonthKey, toLocalISODate } from '@/lib/date-utils'
import {
  buildFinanceCsv,
  generateFinancialInsights,
  openPrintableFinanceReport,
} from '@/lib/finance-engine'
import { triggerCsvDownload } from '@/lib/savings-engine'

export function FinanceAnalyticsView() {
  const {
    expenses,
    income,
    budgets,
    budgetEvaluations,
    recurring,
    transactions,
    overview,
    preferences,
  } = useFinance()
  const { todayISO } = useSavings()

  const currency = preferences.defaultCurrency
  const thisMonthKey = getMonthKey(todayISO)
  const lastMonthKey = getMonthKey(addMonthsISO(`${thisMonthKey}-01`, -1))

  const stats = useMemo(() => {
    const monthExps = expenses.filter((e) => getMonthKey(e.expenseDate) === thisMonthKey)
    const lastMonthExps = expenses.filter((e) => getMonthKey(e.expenseDate) === lastMonthKey)

    const thisMonthTotal = sumMinorUnits(monthExps.map((e) => e.amountMinor))
    const lastMonthTotal = sumMinorUnits(lastMonthExps.map((e) => e.amountMinor))

    const dayOfMonth = Math.max(1, Number(todayISO.slice(8, 10)))
    const avgDailyMinor = Math.round(thisMonthTotal / dayOfMonth)

    const byCat = new Map<string, number>()
    const byDay = new Map<string, number>()
    for (const e of monthExps) {
      byCat.set(e.categoryName, (byCat.get(e.categoryName) ?? 0) + e.amountMinor)
      byDay.set(e.expenseDate, (byDay.get(e.expenseDate) ?? 0) + e.amountMinor)
    }

    const topCat = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0] ?? null
    const topDay = Array.from(byDay.entries()).sort((a, b) => b[1] - a[1])[0] ?? null

    const recurringMonthlyMinor = sumMinorUnits(
      recurring
        .filter((r) => r.status === 'active' && r.kind === 'expense' && r.frequency === 'monthly')
        .map((r) => r.amountMinor)
    )

    return {
      thisMonthTotal,
      lastMonthTotal,
      avgDailyMinor,
      topCat,
      topDay,
      recurringMonthlyMinor,
    }
  }, [expenses, recurring, thisMonthKey, lastMonthKey, todayISO])

  const monthlyComparison = useMemo(() => {
    const keys = new Set<string>()
    for (const e of expenses) keys.add(getMonthKey(e.expenseDate))
    for (const i of income) keys.add(getMonthKey(i.incomeDate))
    if (keys.size === 0) keys.add(thisMonthKey)

    return Array.from(keys)
      .sort()
      .slice(-6)
      .map((mk) => ({
        month: mk,
        Income: fromMinorUnits(
          sumMinorUnits(income.filter((i) => getMonthKey(i.incomeDate) === mk).map((i) => i.amountMinor))
        ),
        Expenses: fromMinorUnits(
          sumMinorUnits(
            expenses.filter((e) => getMonthKey(e.expenseDate) === mk).map((e) => e.amountMinor)
          )
        ),
      }))
  }, [expenses, income, thisMonthKey])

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

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">Financial Analytics</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Real-data spending comparisons, budget performance, and exportable reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerCsvDownload(
                buildFinanceCsv(transactions),
                `spendwise-analytics-${toLocalISODate()}.csv`
              )
            }
            className="sw-btn-secondary py-2 px-3 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              openPrintableFinanceReport({
                title: 'Monthly Financial Analytics Report',
                dateRangeLabel: `Month ${thisMonthKey}`,
                currency,
                transactions,
              })
            }
            className="sw-btn-primary py-2 px-3 text-xs"
          >
            <FileText className="h-3.5 w-3.5" /> Export PDF
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">This Month vs Last Month</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(stats.thisMonthTotal, currency)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            Last month: {formatCurrencyFromMinor(stats.lastMonthTotal, currency)}
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Average Daily Expenditure</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(stats.avgDailyMinor, currency)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">Month-to-date daily average</div>
        </div>

        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Highest Spending Category</div>
          <div className="mt-2 text-xl font-bold text-[var(--ink)] truncate">
            {stats.topCat ? stats.topCat[0] : '—'}
          </div>
          <div className="mt-1 text-xs font-mono-num text-[var(--emerald)]">
            {stats.topCat ? formatCurrencyFromMinor(stats.topCat[1], currency) : 'No expenses yet'}
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Highest Spending Day</div>
          <div className="mt-2 text-xl font-bold text-[var(--ink)]">
            {stats.topDay ? formatReadableDate(stats.topDay[0]) : '—'}
          </div>
          <div className="mt-1 text-xs font-mono-num text-[var(--warning)]">
            {stats.topDay ? formatCurrencyFromMinor(stats.topDay[1], currency) : 'No expenses yet'}
          </div>
        </div>

        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Monthly Recurring Commitments</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(stats.recurringMonthlyMinor, currency)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">Active monthly recurring bills</div>
        </div>

        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Savings Contribution (This Month)</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--emerald)]">
            {formatCurrencyFromMinor(overview.savingsThisMonthMinor, currency)}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">Tracked separately from expenses</div>
        </div>
      </div>

      {/* Income vs Expenses Chart */}
      <section className="sw-card p-5">
        <h2 className="text-base font-semibold text-[var(--ink)] mb-4">
          6-Month Income vs Expenditure Comparison
        </h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyComparison}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
              <XAxis dataKey="month" stroke="var(--chart-axis)" tick={{ fontSize: 12 }} />
              <YAxis stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
              <Legend />
              <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Expenses" fill="#f97316" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Insights & Budget Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="sw-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[var(--ink)]">Data-Driven Insights</h2>
          {insights.map((ins) => (
            <div
              key={ins.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 text-xs sm:text-sm text-[var(--ink-secondary)]"
            >
              {ins.text}
            </div>
          ))}
        </section>

        <section className="sw-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[var(--ink)]">Budget Performance</h2>
          {budgetEvaluations.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No budgets configured yet.</p>
          ) : (
            budgetEvaluations.map((ev) => (
              <div key={ev.budget.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[var(--ink)]">{ev.budget.name}</span>
                  <span className="font-mono-num text-[var(--ink-muted)]">
                    {formatCurrencyFromMinor(ev.spentMinor, ev.budget.currency)} /{' '}
                    {formatCurrencyFromMinor(ev.budget.amountMinor, ev.budget.currency)} (
                    {ev.utilizationPct}%)
                  </span>
                </div>
                <div className="sw-progress-track h-2">
                  <div
                    className="sw-progress-fill"
                    style={{ width: `${Math.min(100, ev.utilizationPct)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  )
}
