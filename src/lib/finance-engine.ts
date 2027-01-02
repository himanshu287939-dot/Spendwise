import type {
  BudgetEvaluation,
  BudgetRecord,
  ExpenseRecord,
  IncomeRecord,
  PaymentMethod,
  RecurringFrequency,
  UnifiedTransaction,
} from '@/types/finance'
import type { CurrencyCode } from '@/types/savings'
import {
  calculatePercentage,
  formatCurrencyFromMinor,
  fromMinorUnits,
  sumMinorUnits,
} from './currency'
import {
  addDaysISO,
  addMonthsISO,
  addWeeksISO,
  compareISODates,
  diffDaysISO,
  formatReadableDate,
  getMonthKey,
} from './date-utils'
import { escapeCsvCell } from './savings-engine'

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'UPI',
  'Debit card',
  'Credit card',
  'Cash',
  'Bank transfer',
  'Wallet',
  'Other',
] as const

export const DEFAULT_EXPENSE_CATEGORIES: ReadonlyArray<{
  name: string
  icon: string
  color: string
}> = [
  { name: 'Food and dining', icon: 'Utensils', color: '#f97316' },
  { name: 'Groceries', icon: 'ShoppingBasket', color: '#10b981' },
  { name: 'Transportation', icon: 'Car', color: '#06b6d4' },
  { name: 'Fuel', icon: 'Fuel', color: '#eab308' },
  { name: 'Shopping', icon: 'ShoppingBag', color: '#ec4899' },
  { name: 'Entertainment', icon: 'Film', color: '#8b5cf6' },
  { name: 'Education', icon: 'GraduationCap', color: '#3b82f6' },
  { name: 'Healthcare', icon: 'HeartPulse', color: '#ef4444' },
  { name: 'Bills and utilities', icon: 'Zap', color: '#f59e0b' },
  { name: 'Rent', icon: 'Home', color: '#6366f1' },
  { name: 'Travel', icon: 'Plane', color: '#14b8a6' },
  { name: 'Personal care', icon: 'Sparkles', color: '#d946ef' },
  { name: 'Subscriptions', icon: 'Repeat', color: '#0ea5e9' },
  { name: 'Family', icon: 'Users', color: '#84cc16' },
  { name: 'Gifts', icon: 'Gift', color: '#f43f5e' },
  { name: 'Other', icon: 'Tag', color: '#64748b' },
]

export const DEFAULT_INCOME_CATEGORIES: ReadonlyArray<{
  name: string
  icon: string
  color: string
}> = [
  { name: 'Salary', icon: 'Briefcase', color: '#10b981' },
  { name: 'Freelance income', icon: 'Laptop', color: '#06b6d4' },
  { name: 'Business income', icon: 'Building2', color: '#3b82f6' },
  { name: 'Pocket money', icon: 'Wallet', color: '#f59e0b' },
  { name: 'Gifts', icon: 'Gift', color: '#ec4899' },
  { name: 'Refunds', icon: 'RotateCcw', color: '#8b5cf6' },
  { name: 'Other income', icon: 'PlusCircle', color: '#64748b' },
]

export function toUnifiedTransactions(
  expenses: readonly ExpenseRecord[],
  income: readonly IncomeRecord[]
): UnifiedTransaction[] {
  const expRows: UnifiedTransaction[] = expenses.map((e) => ({
    id: `exp-${e.id}`,
    kind: 'expense',
    title: e.title,
    counterparty: e.merchant || e.title,
    categoryName: e.categoryName,
    amountMinor: e.amountMinor,
    currency: e.currency,
    date: e.expenseDate,
    time: e.expenseTime,
    paymentMethod: e.paymentMethod,
    accountName: e.accountName,
    notes: e.notes,
    tags: e.tags,
    receiptAttachmentId: e.receiptAttachmentId,
    transactionRef: e.transactionRef,
    source: e.source,
    rawExpense: e,
  }))

  const incRows: UnifiedTransaction[] = income.map((i) => ({
    id: `inc-${i.id}`,
    kind: 'income',
    title: i.source,
    counterparty: i.source,
    categoryName: i.categoryName,
    amountMinor: i.amountMinor,
    currency: i.currency,
    date: i.incomeDate,
    time: null,
    paymentMethod: i.paymentMethod,
    accountName: i.accountName,
    notes: i.notes,
    tags: i.isRecurring ? ['recurring'] : [],
    receiptAttachmentId: null,
    transactionRef: null,
    source: i.isRecurring ? 'recurring' : 'manual',
    rawIncome: i,
  }))

  return [...expRows, ...incRows].sort((a, b) => {
    const cmp = compareISODates(b.date, a.date)
    if (cmp !== 0) return cmp
    const aTime = a.time ?? '00:00'
    const bTime = b.time ?? '00:00'
    return bTime.localeCompare(aTime)
  })
}

export function calculateFinanceOverview(
  expenses: readonly ExpenseRecord[],
  income: readonly IncomeRecord[],
  budgets: readonly BudgetRecord[],
  savingsActualThisMonthMinor: number,
  todayISO: string
) {
  const currentMonthKey = getMonthKey(todayISO)

  const monthIncomeMinor = sumMinorUnits(
    income.filter((i) => getMonthKey(i.incomeDate) === currentMonthKey).map((i) => i.amountMinor)
  )
  const monthExpenseMinor = sumMinorUnits(
    expenses
      .filter((e) => getMonthKey(e.expenseDate) === currentMonthKey)
      .map((e) => e.amountMinor)
  )
  const todayExpenseMinor = sumMinorUnits(
    expenses.filter((e) => e.expenseDate === todayISO).map((e) => e.amountMinor)
  )

  const totalIncomeAllTimeMinor = sumMinorUnits(income.map((i) => i.amountMinor))
  const totalExpensesAllTimeMinor = sumMinorUnits(expenses.map((e) => e.amountMinor))
  const currentBalanceMinor = totalIncomeAllTimeMinor - totalExpensesAllTimeMinor

  // Overall active budget for current date, or sum of category budgets if no overall budget exists
  const activeBudgetsToday = budgets.filter(
    (b) =>
      b.isActive &&
      compareISODates(todayISO, b.startDate) >= 0 &&
      compareISODates(todayISO, b.endDate) <= 0
  )
  const overallBudget = activeBudgetsToday.find((b) => b.categoryName === null)
  const totalBudgetMinor = overallBudget
    ? overallBudget.amountMinor
    : sumMinorUnits(activeBudgetsToday.map((b) => b.amountMinor))

  const remainingBudgetMinor = Math.max(0, totalBudgetMinor - monthExpenseMinor)

  return {
    monthIncomeMinor,
    monthExpenseMinor,
    todayExpenseMinor,
    totalBudgetMinor,
    remainingBudgetMinor,
    currentBalanceMinor,
    savingsThisMonthMinor: savingsActualThisMonthMinor,
  }
}

export function evaluateBudgets(
  budgets: readonly BudgetRecord[],
  expenses: readonly ExpenseRecord[]
): BudgetEvaluation[] {
  return budgets.map((budget) => {
    const matchingExpenses = expenses.filter((e) => {
      if (compareISODates(e.expenseDate, budget.startDate) < 0) return false
      if (compareISODates(e.expenseDate, budget.endDate) > 0) return false
      if (budget.categoryName && e.categoryName.toLowerCase() !== budget.categoryName.toLowerCase()) {
        return false
      }
      return true
    })

    const spentMinor = sumMinorUnits(matchingExpenses.map((e) => e.amountMinor))
    const remainingMinor = Math.max(0, budget.amountMinor - spentMinor)
    const rawPct = budget.amountMinor > 0 ? Math.round((spentMinor / budget.amountMinor) * 1000) / 10 : 0
    const sortedThresholds = [...budget.alertThresholds].sort((a, b) => b - a)
    const triggeredThreshold = sortedThresholds.find((t) => rawPct >= t) ?? null

    return {
      budget,
      spentMinor,
      remainingMinor,
      utilizationPct: rawPct,
      triggeredThreshold,
      isOverBudget: spentMinor > budget.amountMinor,
    }
  })
}

export function findPossibleDuplicateExpenses(
  candidate: {
    merchant: string
    amountMinor: number
    expenseDate: string
    transactionRef?: string | null
  },
  existingExpenses: readonly ExpenseRecord[]
): ExpenseRecord[] {
  const normMerchant = candidate.merchant.trim().toLowerCase()
  const normRef = candidate.transactionRef?.trim().toLowerCase() ?? ''

  return existingExpenses.filter((e) => {
    if (normRef && e.transactionRef && e.transactionRef.trim().toLowerCase() === normRef) {
      return true
    }

    const sameAmount = Math.abs(e.amountMinor - candidate.amountMinor) <= 100 // within ₹1
    if (!sameAmount) return false

    const dayDiff = Math.abs(diffDaysISO(e.expenseDate, candidate.expenseDate))
    if (dayDiff > 2) return false

    const existingMerchant = e.merchant.trim().toLowerCase()
    if (!normMerchant || !existingMerchant) return dayDiff === 0
    return (
      existingMerchant === normMerchant ||
      existingMerchant.includes(normMerchant) ||
      normMerchant.includes(existingMerchant)
    )
  })
}

export function advanceRecurringDate(
  dateISO: string,
  frequency: RecurringFrequency,
  intervalDays?: number | null
): string {
  if (frequency === 'daily') return addDaysISO(dateISO, 1)
  if (frequency === 'weekly') return addWeeksISO(dateISO, 1)
  if (frequency === 'monthly') return addMonthsISO(dateISO, 1)
  if (frequency === 'yearly') return addMonthsISO(dateISO, 12)
  return addDaysISO(dateISO, Math.max(1, intervalDays ?? 30))
}

export function generateFinancialInsights(params: {
  expenses: readonly ExpenseRecord[]
  income: readonly IncomeRecord[]
  budgets: readonly BudgetRecord[]
  todayISO: string
  currency: CurrencyCode
}): Array<{ id: string; tone: 'info' | 'warning' | 'positive'; text: string }> {
  const { expenses, income, budgets, todayISO, currency } = params
  const insights: Array<{ id: string; tone: 'info' | 'warning' | 'positive'; text: string }> = []

  const thisMonth = getMonthKey(todayISO)
  const prevMonth = getMonthKey(addMonthsISO(`${thisMonth}-01`, -1))

  const thisMonthExpenses = expenses.filter((e) => getMonthKey(e.expenseDate) === thisMonth)
  const prevMonthExpenses = expenses.filter((e) => getMonthKey(e.expenseDate) === prevMonth)

  const thisMonthTotal = sumMinorUnits(thisMonthExpenses.map((e) => e.amountMinor))
  const thisMonthIncome = sumMinorUnits(
    income.filter((i) => getMonthKey(i.incomeDate) === thisMonth).map((i) => i.amountMinor)
  )

  if (thisMonthTotal > 0 && thisMonthIncome > 0 && thisMonthTotal > thisMonthIncome) {
    insights.push({
      id: 'overspend-income',
      tone: 'warning',
      text: `Your recorded expenses (${formatCurrencyFromMinor(thisMonthTotal, currency)}) are higher than your recorded income (${formatCurrencyFromMinor(thisMonthIncome, currency)}) this month.`,
    })
  } else if (thisMonthIncome > 0 && thisMonthTotal > 0) {
    const rate = calculatePercentage(thisMonthIncome - thisMonthTotal, thisMonthIncome)
    insights.push({
      id: 'positive-cashflow',
      tone: 'positive',
      text: `You have retained ${rate}% of your recorded income this month (${formatCurrencyFromMinor(thisMonthIncome - thisMonthTotal, currency)} net positive).`,
    })
  }

  // Category month-over-month comparison
  const thisByCat = new Map<string, number>()
  const prevByCat = new Map<string, number>()
  for (const e of thisMonthExpenses) {
    thisByCat.set(e.categoryName, (thisByCat.get(e.categoryName) ?? 0) + e.amountMinor)
  }
  for (const e of prevMonthExpenses) {
    prevByCat.set(e.categoryName, (prevByCat.get(e.categoryName) ?? 0) + e.amountMinor)
  }

  let topSurge: { cat: string; diffMinor: number } | null = null
  for (const [cat, curr] of thisByCat.entries()) {
    const prev = prevByCat.get(cat) ?? 0
    if (prev > 0 && curr > prev) {
      const diff = curr - prev
      if (!topSurge || diff > topSurge.diffMinor) {
        topSurge = { cat, diffMinor: diff }
      }
    }
  }
  if (topSurge) {
    insights.push({
      id: `surge-${topSurge.cat}`,
      tone: 'info',
      text: `You spent ${formatCurrencyFromMinor(topSurge.diffMinor, currency)} more on ${topSurge.cat} this month compared with last month.`,
    })
  }

  // Approaching budgets
  const evals = evaluateBudgets(
    budgets.filter((b) => b.isActive),
    expenses
  )
  for (const ev of evals) {
    if (ev.utilizationPct >= 75) {
      const label = ev.budget.categoryName ?? ev.budget.name
      insights.push({
        id: `budget-${ev.budget.id}`,
        tone: 'warning',
        text: ev.isOverBudget
          ? `Your ${label} budget has exceeded 100% (${ev.utilizationPct}% used).`
          : `Your ${label} expenses are approaching your budget (${ev.utilizationPct}% used).`,
      })
    }
  }

  if (insights.length === 0) {
    insights.push({
      id: 'empty-insight',
      tone: 'info',
      text: 'Record expenses, income, or budgets to unlock personalized spending insights.',
    })
  }

  return insights.slice(0, 5)
}

export function buildFinanceCsv(transactions: readonly UnifiedTransaction[]): string {
  const headers = [
    'Date',
    'Type',
    'Title',
    'Merchant / Source',
    'Category',
    'Payment Method',
    'Account',
    'Currency',
    'Amount',
    'Reference',
    'Notes',
  ]
  const lines = [headers.map(escapeCsvCell).join(',')]

  for (const t of transactions) {
    lines.push(
      [
        t.date,
        t.kind.toUpperCase(),
        t.title,
        t.counterparty,
        t.categoryName,
        t.paymentMethod,
        t.accountName,
        t.currency,
        fromMinorUnits(t.amountMinor).toFixed(2),
        t.transactionRef ?? '',
        t.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    )
  }

  return lines.join('\r\n')
}

export function openPrintableFinanceReport(params: {
  title: string
  dateRangeLabel: string
  currency: CurrencyCode
  transactions: readonly UnifiedTransaction[]
}): void {
  const totalIncome = sumMinorUnits(
    params.transactions.filter((t) => t.kind === 'income').map((t) => t.amountMinor)
  )
  const totalExpense = sumMinorUnits(
    params.transactions.filter((t) => t.kind === 'expense').map((t) => t.amountMinor)
  )

  const categoryTotals = new Map<string, number>()
  for (const t of params.transactions) {
    if (t.kind === 'expense') {
      categoryTotals.set(t.categoryName, (categoryTotals.get(t.categoryName) ?? 0) + t.amountMinor)
    }
  }

  const categoryRows = Array.from(categoryTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(
      ([cat, amt]) =>
        `<tr><td>${cat.replace(/</g, '&lt;')}</td><td style="text-align:right">${formatCurrencyFromMinor(amt, params.currency)}</td></tr>`
    )
    .join('')

  const txRows = params.transactions
    .slice(0, 500)
    .map(
      (t) =>
        `<tr>
          <td>${formatReadableDate(t.date)}</td>
          <td>${t.kind === 'income' ? 'Income' : 'Expense'}</td>
          <td>${t.title.replace(/</g, '&lt;')}</td>
          <td>${t.categoryName.replace(/</g, '&lt;')}</td>
          <td>${t.paymentMethod}</td>
          <td style="text-align:right;color:${t.kind === 'income' ? '#059669' : '#dc2626'}">${
            t.kind === 'income' ? '+' : '-'
          }${formatCurrencyFromMinor(t.amountMinor, t.currency)}</td>
        </tr>`
    )
    .join('')

  const win = window.open('', '_blank', 'width=960,height=780')
  if (!win) return

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>SpendWise — ${params.title}</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; color: #0f172a; margin: 32px; }
    h1 { margin: 0; font-size: 22px; }
    .brand { color: #059669; font-weight: 800; letter-spacing: 0.04em; font-size: 13px; text-transform: uppercase; }
    .meta { color: #64748b; font-size: 12px; margin-top: 4px; }
    .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 20px 0; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; }
    .card label { font-size: 11px; color: #64748b; display: block; }
    .card strong { font-size: 18px; margin-top: 4px; display: block; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
    h2 { font-size: 15px; margin-top: 24px; }
    @media print { body { margin: 14px; } }
  </style>
</head>
<body>
  <div class="brand">SpendWise — Every Rupee, Under Control</div>
  <h1>${params.title.replace(/</g, '&lt;')}</h1>
  <div class="meta">Period: ${params.dateRangeLabel} · Generated ${new Date().toLocaleString()}</div>

  <div class="cards">
    <div class="card"><label>Total Income</label><strong style="color:#059669">${formatCurrencyFromMinor(totalIncome, params.currency)}</strong></div>
    <div class="card"><label>Total Expenditure</label><strong style="color:#dc2626">${formatCurrencyFromMinor(totalExpense, params.currency)}</strong></div>
    <div class="card"><label>Net Cash Flow</label><strong>${formatCurrencyFromMinor(totalIncome - totalExpense, params.currency)}</strong></div>
  </div>

  <h2>Category Breakdown (Expenses)</h2>
  <table>
    <thead><tr><th>Category</th><th style="text-align:right">Total</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="2">No expenses in selected range</td></tr>'}</tbody>
  </table>

  <h2>Transaction Details (${params.transactions.length})</h2>
  <table>
    <thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Category</th><th>Method</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>${txRows || '<tr><td colspan="6">No transactions in selected range</td></tr>'}</tbody>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`)
  win.document.close()
}
