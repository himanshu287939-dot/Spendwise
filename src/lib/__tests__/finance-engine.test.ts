import { describe, expect, it } from 'vitest'
import {
  advanceRecurringDate,
  buildFinanceCsv,
  calculateFinanceOverview,
  evaluateBudgets,
  findPossibleDuplicateExpenses,
  generateFinancialInsights,
  toUnifiedTransactions,
} from '../finance-engine'
import type { BudgetRecord, ExpenseRecord, IncomeRecord } from '@/types/finance'

const makeExpense = (overrides: Partial<ExpenseRecord> = {}): ExpenseRecord => ({
  id: 'exp-1',
  userId: 'u-1',
  categoryId: null,
  categoryName: 'Groceries',
  subcategory: null,
  title: 'Reliance Smart',
  merchant: 'Reliance Smart',
  amountMinor: 125000, // ₹1,250
  currency: 'INR',
  expenseDate: '2027-01-02',
  expenseTime: '14:00',
  paymentMethod: 'UPI',
  accountName: 'Primary Account',
  notes: null,
  tags: [],
  locationLabel: null,
  receiptAttachmentId: null,
  transactionRef: 'UTR123456',
  source: 'manual',
  recurringId: null,
  createdAt: '2027-01-02T09:00:00Z',
  updatedAt: '2027-01-02T09:00:00Z',
  ...overrides,
})

const makeIncome = (overrides: Partial<IncomeRecord> = {}): IncomeRecord => ({
  id: 'inc-1',
  userId: 'u-1',
  categoryId: null,
  categoryName: 'Salary',
  source: 'Monthly Salary',
  amountMinor: 6000000, // ₹60,000
  currency: 'INR',
  incomeDate: '2027-01-01',
  paymentMethod: 'Bank transfer',
  accountName: 'Primary Account',
  notes: null,
  isRecurring: true,
  recurringId: null,
  createdAt: '2027-01-01T09:00:00Z',
  updatedAt: '2027-01-01T09:00:00Z',
  ...overrides,
})

describe('Personal Finance Overview & Separation from Savings', () => {
  it('computes income, expenses, balance, remaining budget, and keeps savings distinct', () => {
    const expenses = [
      makeExpense({ id: 'e1', amountMinor: 125000, expenseDate: '2027-01-02' }),
      makeExpense({ id: 'e2', amountMinor: 50000, expenseDate: '2027-01-01' }),
    ]
    const income = [makeIncome({ amountMinor: 6000000, incomeDate: '2027-01-01' })]
    const budgets: BudgetRecord[] = [
      {
        id: 'b1',
        userId: 'u-1',
        name: 'Overall Jan Budget',
        categoryId: null,
        categoryName: null,
        periodType: 'monthly',
        amountMinor: 2000000,
        currency: 'INR',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
        alertThresholds: [50, 75, 90, 100],
        isActive: true,
        createdAt: '',
        updatedAt: '',
      },
    ]

    const overview = calculateFinanceOverview(expenses, income, budgets, 500000, '2027-01-02')
    expect(overview.monthIncomeMinor).toBe(6000000)
    expect(overview.monthExpenseMinor).toBe(175000) // Savings (500000) NOT counted as expense
    expect(overview.todayExpenseMinor).toBe(125000)
    expect(overview.remainingBudgetMinor).toBe(2000000 - 175000)
    expect(overview.currentBalanceMinor).toBe(6000000 - 175000)
    expect(overview.savingsThisMonthMinor).toBe(500000)
  })
})

describe('Budget Evaluation & Smart Thresholds', () => {
  it('triggers 50%, 75%, 90%, and 100% thresholds accurately', () => {
    const budget: BudgetRecord = {
      id: 'b-groc',
      userId: 'u-1',
      name: 'Groceries',
      categoryId: null,
      categoryName: 'Groceries',
      periodType: 'monthly',
      amountMinor: 100000, // ₹1,000
      currency: 'INR',
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      alertThresholds: [50, 75, 90, 100],
      isActive: true,
      createdAt: '',
      updatedAt: '',
    }

    const res75 = evaluateBudgets([budget], [makeExpense({ amountMinor: 76000 })])[0]!
    expect(res75.utilizationPct).toBe(76)
    expect(res75.triggeredThreshold).toBe(75)
    expect(res75.isOverBudget).toBe(false)

    const resOver = evaluateBudgets([budget], [makeExpense({ amountMinor: 105000 })])[0]!
    expect(resOver.triggeredThreshold).toBe(100)
    expect(resOver.isOverBudget).toBe(true)
  })
})

describe('Duplicate Expense Detection', () => {
  it('flags matching transactionRef or similar merchant + amount + date', () => {
    const existing = [makeExpense()]

    // Matching UTR
    expect(
      findPossibleDuplicateExpenses(
        { merchant: 'Different Name', amountMinor: 999, expenseDate: '2027-01-10', transactionRef: 'UTR123456' },
        existing
      )
    ).toHaveLength(1)

    // Similar merchant + same amount + within 2 days
    expect(
      findPossibleDuplicateExpenses(
        { merchant: 'Reliance', amountMinor: 125000, expenseDate: '2027-01-03' },
        existing
      )
    ).toHaveLength(1)

    // Different amount -> not duplicate
    expect(
      findPossibleDuplicateExpenses(
        { merchant: 'Reliance Smart', amountMinor: 45000, expenseDate: '2027-01-02' },
        existing
      )
    ).toHaveLength(0)
  })
})

describe('Recurring Schedule Advancement & Insights', () => {
  it('advances recurring dates across daily, weekly, monthly, yearly, and custom', () => {
    expect(advanceRecurringDate('2027-01-01', 'daily')).toBe('2027-01-02')
    expect(advanceRecurringDate('2027-01-01', 'weekly')).toBe('2027-01-08')
    expect(advanceRecurringDate('2028-01-31', 'monthly')).toBe('2028-02-29')
    expect(advanceRecurringDate('2027-01-01', 'yearly')).toBe('2028-01-01')
    expect(advanceRecurringDate('2027-01-01', 'custom', 15)).toBe('2027-01-16')
  })

  it('generates real month-over-month and overspend insights', () => {
    const expenses = [
      makeExpense({ id: '1', categoryName: 'Transportation', amountMinor: 400000, expenseDate: '2027-02-05' }),
      makeExpense({ id: '2', categoryName: 'Transportation', amountMinor: 150000, expenseDate: '2027-01-05' }),
    ]
    const income = [makeIncome({ amountMinor: 300000, incomeDate: '2027-02-01' })]
    const insights = generateFinancialInsights({
      expenses,
      income,
      budgets: [],
      todayISO: '2027-02-10',
      currency: 'INR',
    })
    expect(insights.some((i) => i.text.includes('higher than your recorded income'))).toBe(true)
    expect(insights.some((i) => i.text.includes('Transportation'))).toBe(true)
  })

  it('exports unified CSV safely', () => {
    const unified = toUnifiedTransactions(
      [makeExpense({ title: '=EVIL()' })],
      [makeIncome()]
    )
    const csv = buildFinanceCsv(unified)
    expect(csv).toContain("'=EVIL()")
    expect(csv).toContain('Monthly Salary')
  })
})
