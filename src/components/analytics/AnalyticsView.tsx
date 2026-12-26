import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts'
import { Download, Search } from 'lucide-react'
import { useSavings } from '@/contexts/SavingsContext'
import { ContributionStatusBadge } from '@/components/ui/StatusBadge'
import {
  buildContributionsCsv,
  calculateChallengeMetrics,
  getEffectiveStatus,
  triggerCsvDownload,
} from '@/lib/savings-engine'
import {
  calculatePercentage,
  formatCurrency,
  formatCurrencyFromMinor,
  fromMinorUnits,
} from '@/lib/currency'
import { addDaysISO, compareISODates, getMonthKey } from '@/lib/date-utils'
import type { CurrencyCode, SavingsContribution } from '@/types/savings'

type DatePreset = 'all' | '2027' | 'month' | '30d' | '90d' | 'custom'

export function AnalyticsView() {
  const { items, todayISO } = useSavings()
  const [datePreset, setDatePreset] = useState<DatePreset>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | SavingsContribution['status']>('all')
  const [search, setSearch] = useState('')

  const { fromDate, toDate } = useMemo(() => {
    if (datePreset === '2027') return { fromDate: '2027-01-01', toDate: '2027-12-31' }
    if (datePreset === 'month') {
      const ym = todayISO.slice(0, 7)
      return { fromDate: `${ym}-01`, toDate: `${ym}-31` }
    }
    if (datePreset === '30d') return { fromDate: addDaysISO(todayISO, -30), toDate: todayISO }
    if (datePreset === '90d') return { fromDate: addDaysISO(todayISO, -90), toDate: todayISO }
    if (datePreset === 'custom') return { fromDate: customFrom, toDate: customTo }
    return { fromDate: '', toDate: '' }
  }, [datePreset, customFrom, customTo, todayISO])

  const allEntries = useMemo(() => {
    const list: {
      challengeId: string
      challengeName: string
      frequency: 'daily' | 'weekly' | 'monthly'
      currency: CurrencyCode
      contribution: SavingsContribution
      effectiveStatus: SavingsContribution['status']
    }[] = []

    for (const { challenge, contributions } of items) {
      for (const c of contributions) {
        const refDate = c.depositDate ?? c.dueDate
        if (fromDate && compareISODates(refDate, fromDate) < 0) continue
        if (toDate && compareISODates(refDate, toDate) > 0) continue
        list.push({
          challengeId: challenge.id,
          challengeName: challenge.name,
          frequency: challenge.frequency,
          currency: challenge.currency,
          contribution: c,
          effectiveStatus: getEffectiveStatus(c, todayISO),
        })
      }
    }
    return list
  }, [items, fromDate, toDate, todayISO])

  const kpis = useMemo(() => {
    let actualMinor = 0
    let plannedMinor = 0
    let completed = 0
    let missed = 0

    for (const row of allEntries) {
      plannedMinor += row.contribution.expectedAmountMinor
      if (row.contribution.status === 'completed' || row.contribution.status === 'partial') {
        actualMinor += row.contribution.actualAmountMinor
      }
      if (row.effectiveStatus === 'completed') completed++
      if (row.effectiveStatus === 'missed') missed++
    }

    return {
      actualMinor,
      plannedMinor,
      remainingMinor: Math.max(0, plannedMinor - actualMinor),
      completionRate: calculatePercentage(actualMinor, plannedMinor),
      completed,
      missed,
    }
  }, [allEntries])

  // Cumulative Monthly Growth Series (Planned vs Actual)
  const growthSeries = useMemo(() => {
    const buckets = new Map<string, { planned: number; actual: number }>()
    for (const row of allEntries) {
      const mk = getMonthKey(row.contribution.dueDate)
      const prev = buckets.get(mk) ?? { planned: 0, actual: 0 }
      prev.planned += row.contribution.expectedAmountMinor
      if (row.contribution.status === 'completed' || row.contribution.status === 'partial') {
        prev.actual += row.contribution.actualAmountMinor
      }
      buckets.set(mk, prev)
    }

    let cumPlanned = 0
    let cumActual = 0
    return Array.from(buckets.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([month, val]) => {
        cumPlanned += val.planned
        cumActual += val.actual
        return {
          month,
          planned: fromMinorUnits(cumPlanned),
          actual: fromMinorUnits(cumActual),
        }
      })
  }, [allEntries])

  // Frequency Breakdown (Daily / Weekly / Monthly)
  const frequencySeries = useMemo(() => {
    const groups: Record<'daily' | 'weekly' | 'monthly', { planned: number; actual: number }> = {
      daily: { planned: 0, actual: 0 },
      weekly: { planned: 0, actual: 0 },
      monthly: { planned: 0, actual: 0 },
    }
    for (const row of allEntries) {
      groups[row.frequency].planned += row.contribution.expectedAmountMinor
      if (row.contribution.status === 'completed' || row.contribution.status === 'partial') {
        groups[row.frequency].actual += row.contribution.actualAmountMinor
      }
    }
    return [
      {
        label: 'Daily',
        Planned: fromMinorUnits(groups.daily.planned),
        Actual: fromMinorUnits(groups.daily.actual),
      },
      {
        label: 'Weekly',
        Planned: fromMinorUnits(groups.weekly.planned),
        Actual: fromMinorUnits(groups.weekly.actual),
      },
      {
        label: 'Monthly',
        Planned: fromMinorUnits(groups.monthly.planned),
        Actual: fromMinorUnits(groups.monthly.actual),
      },
    ]
  }, [allEntries])

  const filteredTableRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allEntries.filter((row) => {
      if (statusFilter !== 'all' && row.effectiveStatus !== statusFilter) return false
      if (!q) return true
      return (
        row.challengeName.toLowerCase().includes(q) ||
        row.contribution.transactionRef.toLowerCase().includes(q) ||
        row.contribution.periodLabel.toLowerCase().includes(q) ||
        (row.contribution.notes ?? '').toLowerCase().includes(q)
      )
    })
  }, [allEntries, statusFilter, search])

  const handleDownloadCsv = () => {
    const csv = buildContributionsCsv(
      filteredTableRows.map((r) => ({
        challengeName: r.challengeName,
        currency: r.currency,
        contribution: r.contribution,
        todayISO,
      }))
    )
    triggerCsvDownload(csv, `spendwise-savings-report-${todayISO}.csv`)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Date Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">Analytics & Reports</h1>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Track planned vs confirmed savings across daily, weekly, and monthly challenges.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {(['all', '2027', 'month', '30d', '90d', 'custom'] as DatePreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDatePreset(preset)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                datePreset === preset
                  ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border border-[var(--emerald-border)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--ink-muted)] border border-[var(--border)] hover:text-[var(--ink)]'
              }`}
            >
              {preset === 'all' && 'All Time'}
              {preset === '2027' && '2027'}
              {preset === 'month' && 'This Month'}
              {preset === '30d' && 'Last 30d'}
              {preset === '90d' && 'Last 90d'}
              {preset === 'custom' && 'Custom'}
            </button>
          ))}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="sw-btn-primary py-1.5 px-3 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {datePreset === 'custom' && (
        <div className="sw-card p-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs">
            <label className="text-[var(--ink-muted)]">From</label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="sw-input w-auto py-1.5 text-xs font-mono-num"
            />
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-[var(--ink-muted)]">To</label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="sw-input w-auto py-1.5 text-xs font-mono-num"
            />
          </div>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Total Actual Savings</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--emerald)]">
            {formatCurrencyFromMinor(kpis.actualMinor, 'INR')}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
            {kpis.completed} completed deposits
          </div>
        </div>
        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Total Planned Savings</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(kpis.plannedMinor, 'INR')}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-muted)]">
            Across {allEntries.length} scheduled periods
          </div>
        </div>
        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Remaining Contributions</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {formatCurrencyFromMinor(kpis.remainingMinor, 'INR')}
          </div>
          <div className="mt-1 text-[11px] text-[var(--danger)]">{kpis.missed} missed periods</div>
        </div>
        <div className="sw-card p-5">
          <div className="text-xs text-[var(--ink-muted)]">Completion Rate</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[var(--ink)]">
            {kpis.completionRate}%
          </div>
          <div className="mt-2 sw-progress-track h-2">
            <div className="sw-progress-fill" style={{ width: `${kpis.completionRate}%` }} />
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Growth Area Chart */}
        <div className="sw-card p-5 xl:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[var(--ink)]">Savings Growth Trajectory</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Cumulative planned schedule vs actual confirmed deposits over time.
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growthSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="month" stroke="var(--chart-axis)" tick={{ fontSize: 11 }} />
                <YAxis
                  stroke="var(--chart-axis)"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border)',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: 'var(--ink)',
                  }}
                  formatter={(value: number, name: string) => [
                    formatCurrency(value, 'INR'),
                    name === 'actual' ? 'Actual Saved' : 'Planned Cumulative',
                  ]}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="planned"
                  name="Planned"
                  stroke="var(--chart-planned)"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  fill="transparent"
                />
                <Area
                  type="monotone"
                  dataKey="actual"
                  name="Actual Saved"
                  stroke="var(--chart-actual)"
                  strokeWidth={2.5}
                  fill="url(#actualGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily / Weekly / Monthly Breakdown */}
        <div className="sw-card p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[var(--ink)]">Breakdown by Method</h2>
            <p className="text-xs text-[var(--ink-muted)]">Daily vs Weekly vs Monthly totals.</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={frequencySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="label" stroke="var(--chart-axis)" tick={{ fontSize: 12 }} />
                <YAxis
                  stroke="var(--chart-axis)"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border)',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: 'var(--ink)',
                  }}
                  formatter={(value: number) => formatCurrency(value, 'INR')}
                />
                <Legend />
                <Bar dataKey="Planned" fill="var(--chart-planned)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Actual" fill="var(--chart-actual)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Challenge-wise Progress */}
      <section className="sw-card p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--ink)]">Challenge-wise Progress</h2>
        <div className="space-y-4">
          {items.map(({ challenge, contributions }) => {
            const m = calculateChallengeMetrics(challenge, contributions, todayISO)
            const targetMinor = challenge.targetAmountMinor ?? m.plannedTotalMinor
            return (
              <div key={challenge.id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-[var(--ink)]">{challenge.name}</span>
                  <span className="font-mono-num text-xs text-[var(--ink-secondary)]">
                    <strong className="text-[var(--emerald)]">
                      {formatCurrencyFromMinor(m.actualSavedMinor, challenge.currency)}
                    </strong>{' '}
                    / {formatCurrencyFromMinor(targetMinor, challenge.currency)} ({m.completionRate}%)
                  </span>
                </div>
                <div className="sw-progress-track h-2">
                  <div className="sw-progress-fill" style={{ width: `${m.completionRate}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Searchable Contribution History */}
      <section className="sw-card overflow-hidden">
        <div className="p-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">Contribution History</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              {filteredTableRows.length} matching records
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search challenge or ref..."
                className="sw-input pl-8 py-1.5 text-xs w-52"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | SavingsContribution['status'])
              }
              className="sw-input w-auto py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="partial">Partial</option>
              <option value="missed">Missed</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-left text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                <th className="px-4 py-2.5">Transaction ID</th>
                <th className="px-4 py-2.5">Challenge</th>
                <th className="px-4 py-2.5">Period</th>
                <th className="px-4 py-2.5">Due</th>
                <th className="px-4 py-2.5">Expected</th>
                <th className="px-4 py-2.5">Actual</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filteredTableRows.slice(0, 150).map((r) => (
                <tr key={r.contribution.id} className="hover:bg-[var(--bg-subtle)]">
                  <td className="px-4 py-2 font-mono-num text-xs text-[var(--ink-muted)]">
                    {r.contribution.transactionRef}
                  </td>
                  <td className="px-4 py-2 font-medium text-[var(--ink)]">{r.challengeName}</td>
                  <td className="px-4 py-2 text-[var(--ink-secondary)]">
                    {r.contribution.periodLabel}
                  </td>
                  <td className="px-4 py-2 font-mono-num text-xs text-[var(--ink-muted)]">
                    {r.contribution.dueDate}
                  </td>
                  <td className="px-4 py-2 font-mono-num text-[var(--ink)]">
                    {formatCurrencyFromMinor(r.contribution.expectedAmountMinor, r.currency)}
                  </td>
                  <td className="px-4 py-2 font-mono-num font-semibold text-[var(--emerald)]">
                    {r.contribution.actualAmountMinor > 0
                      ? formatCurrencyFromMinor(r.contribution.actualAmountMinor, r.currency)
                      : '—'}
                  </td>
                  <td className="px-4 py-2">
                    <ContributionStatusBadge status={r.effectiveStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredTableRows.length > 150 && (
          <div className="px-4 py-2.5 text-xs text-[var(--ink-muted)] border-t border-[var(--border)]">
            Showing first 150 of {filteredTableRows.length} entries. Download CSV for the complete
            ledger.
          </div>
        )}
      </section>
    </div>
  )
}
