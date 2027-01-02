import type { CurrencyCode } from './savings'

export type PaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Debit card'
  | 'Credit card'
  | 'Bank transfer'
  | 'Wallet'
  | 'Other'

export type CategoryKind = 'expense' | 'income'

export interface FinanceCategory {
  id: string
  userId: string
  name: string
  kind: CategoryKind
  icon: string
  color: string
  isDefault: boolean
  createdAt: string
}

export interface ExpenseRecord {
  id: string
  userId: string
  categoryId: string | null
  categoryName: string
  subcategory: string | null
  title: string
  merchant: string
  amountMinor: number
  currency: CurrencyCode
  expenseDate: string // YYYY-MM-DD
  expenseTime: string | null
  paymentMethod: PaymentMethod
  accountName: string
  notes: string | null
  tags: string[]
  locationLabel: string | null
  receiptAttachmentId: string | null
  transactionRef: string | null
  source: 'manual' | 'receipt_scan' | 'recurring'
  recurringId: string | null
  createdAt: string
  updatedAt: string
}

export interface IncomeRecord {
  id: string
  userId: string
  categoryId: string | null
  categoryName: string
  source: string
  amountMinor: number
  currency: CurrencyCode
  incomeDate: string // YYYY-MM-DD
  paymentMethod: PaymentMethod
  accountName: string
  notes: string | null
  isRecurring: boolean
  recurringId: string | null
  createdAt: string
  updatedAt: string
}

export type BudgetPeriodType = 'monthly' | 'weekly' | 'custom'

export interface BudgetRecord {
  id: string
  userId: string
  name: string
  categoryId: string | null
  categoryName: string | null // null => overall budget
  periodType: BudgetPeriodType
  amountMinor: number
  currency: CurrencyCode
  startDate: string
  endDate: string
  alertThresholds: number[]
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'
export type RecurringStatus = 'active' | 'paused' | 'cancelled'

export interface RecurringRecord {
  id: string
  userId: string
  kind: 'expense' | 'income'
  title: string
  merchantOrSource: string
  categoryName: string
  amountMinor: number
  currency: CurrencyCode
  paymentMethod: PaymentMethod
  frequency: RecurringFrequency
  intervalDays: number | null
  startDate: string
  nextRunDate: string
  lastRunDate: string | null
  status: RecurringStatus
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface ReceiptAttachmentRecord {
  id: string
  userId: string
  expenseId: string | null
  storagePath: string
  fileName: string
  mimeType: string
  fileSize: number
  ocrStatus: 'pending' | 'extracted' | 'verified' | 'failed'
  ocrProvider: string | null
  extractedJson: OcrExtractedTransaction[] | null
  confidence: number | null
  previewUrl?: string | null
  createdAt: string
}

export interface OcrExtractedLineItem {
  name: string
  quantity?: number
  price?: number
}

export interface OcrExtractedTransaction {
  title: string
  merchant: string
  amount: number | null
  currency: CurrencyCode
  date: string | null
  time: string | null
  category: string
  paymentMethod: PaymentMethod | null
  taxAmount: number | null
  referenceId: string | null
  notes: string | null
  items: OcrExtractedLineItem[]
  confidence: number
  uncertainFields: string[]
}

export interface AppNotification {
  id: string
  userId: string
  kind: 'budget_alert' | 'recurring' | 'savings' | 'system'
  title: string
  message: string
  severity: 'info' | 'warning' | 'danger'
  isRead: boolean
  dedupeKey: string | null
  createdAt: string
}

export interface UserPreferences {
  userId: string
  defaultCurrency: CurrencyCode
  dateFormat: 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY'
  theme: 'dark' | 'light'
  budgetAlertsEnabled: boolean
  budgetThresholdPct: number
  recurringAutoPost: boolean
  updatedAt: string
}

export interface CreateExpenseInput {
  title: string
  merchant: string
  amount: number
  currency: CurrencyCode
  expenseDate: string
  expenseTime?: string | null
  categoryId?: string | null
  categoryName: string
  subcategory?: string | null
  paymentMethod: PaymentMethod
  accountName?: string
  notes?: string | null
  tags?: string[]
  locationLabel?: string | null
  receiptAttachmentId?: string | null
  transactionRef?: string | null
  source?: 'manual' | 'receipt_scan' | 'recurring'
  recurringId?: string | null
}

export interface CreateIncomeInput {
  source: string
  amount: number
  currency: CurrencyCode
  incomeDate: string
  categoryId?: string | null
  categoryName: string
  paymentMethod: PaymentMethod
  accountName?: string
  notes?: string | null
  isRecurring?: boolean
  recurringId?: string | null
}

export interface CreateBudgetInput {
  name: string
  categoryId?: string | null
  categoryName: string | null
  periodType: BudgetPeriodType
  amount: number
  currency: CurrencyCode
  startDate: string
  endDate: string
  alertThresholds?: number[]
}

export interface CreateRecurringInput {
  kind: 'expense' | 'income'
  title: string
  merchantOrSource: string
  categoryName: string
  amount: number
  currency: CurrencyCode
  paymentMethod: PaymentMethod
  frequency: RecurringFrequency
  intervalDays?: number | null
  startDate: string
  notes?: string | null
}

export interface BudgetEvaluation {
  budget: BudgetRecord
  spentMinor: number
  remainingMinor: number
  utilizationPct: number
  triggeredThreshold: number | null
  isOverBudget: boolean
}

export interface UnifiedTransaction {
  id: string
  kind: 'expense' | 'income'
  title: string
  counterparty: string
  categoryName: string
  amountMinor: number
  currency: CurrencyCode
  date: string
  time: string | null
  paymentMethod: PaymentMethod
  accountName: string
  notes: string | null
  tags: string[]
  receiptAttachmentId: string | null
  transactionRef: string | null
  source: string
  rawExpense?: ExpenseRecord
  rawIncome?: IncomeRecord
}
