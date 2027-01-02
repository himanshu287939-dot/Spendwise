import type {
  AppNotification,
  BudgetRecord,
  CreateBudgetInput,
  CreateExpenseInput,
  CreateIncomeInput,
  CreateRecurringInput,
  ExpenseRecord,
  FinanceCategory,
  IncomeRecord,
  OcrExtractedTransaction,
  ReceiptAttachmentRecord,
  RecurringRecord,
  UserPreferences,
} from '@/types/finance'
import type { CurrencyCode } from '@/types/savings'
import { fromMinorUnits, toMinorUnits } from './currency'
import { compareISODates, toLocalISODate } from './date-utils'
import {
  advanceRecurringDate,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from './finance-engine'
import { LOCAL_DEMO_USER_ID } from './savings-repository'
import { isSupabaseConfigured, supabase } from './supabase'

const LOCAL_FINANCE_KEY_PREFIX = 'spendwise_finance_v1'

function financeStorageKey(userId: string): string {
  return `${LOCAL_FINANCE_KEY_PREFIX}:${userId}`
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `swf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function useRemote(userId: string): boolean {
  return isSupabaseConfigured && Boolean(supabase) && userId !== LOCAL_DEMO_USER_ID
}

interface LocalFinanceDb {
  categories: FinanceCategory[]
  expenses: ExpenseRecord[]
  income: IncomeRecord[]
  budgets: BudgetRecord[]
  recurring: RecurringRecord[]
  receipts: ReceiptAttachmentRecord[]
  notifications: AppNotification[]
  preferences: UserPreferences
}

function buildDefaultCategories(userId: string): FinanceCategory[] {
  const now = new Date().toISOString()
  return [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c, idx) => ({
      id: `def-exp-${idx}-${c.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      userId,
      name: c.name,
      kind: 'expense' as const,
      icon: c.icon,
      color: c.color,
      isDefault: true,
      createdAt: now,
    })),
    ...DEFAULT_INCOME_CATEGORIES.map((c, idx) => ({
      id: `def-inc-${idx}-${c.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      userId,
      name: c.name,
      kind: 'income' as const,
      icon: c.icon,
      color: c.color,
      isDefault: true,
      createdAt: now,
    })),
  ]
}

function defaultPreferences(userId: string): UserPreferences {
  return {
    userId,
    defaultCurrency: 'INR',
    dateFormat: 'DD MMM YYYY',
    theme: 'dark',
    budgetAlertsEnabled: true,
    budgetThresholdPct: 75,
    recurringAutoPost: true,
    updatedAt: new Date().toISOString(),
  }
}

function readLocalFinanceDb(userId: string): LocalFinanceDb {
  try {
    const raw = window.localStorage.getItem(financeStorageKey(userId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalFinanceDb>
      return {
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : buildDefaultCategories(userId),
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
        income: Array.isArray(parsed.income) ? parsed.income : [],
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
        receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        preferences: parsed.preferences ?? defaultPreferences(userId),
      }
    }
  } catch {
    // Fallback to clean seed
  }
  const initial: LocalFinanceDb = {
    categories: buildDefaultCategories(userId),
    expenses: [],
    income: [],
    budgets: [],
    recurring: [],
    receipts: [],
    notifications: [],
    preferences: defaultPreferences(userId),
  }
  writeLocalFinanceDb(userId, initial)
  return initial
}

function writeLocalFinanceDb(userId: string, db: LocalFinanceDb): void {
  window.localStorage.setItem(financeStorageKey(userId), JSON.stringify(db))
}

// ---------------------------------------------------------------------------
// Row Mappers
// ---------------------------------------------------------------------------
function mapCategoryRow(r: Record<string, unknown>): FinanceCategory {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    kind: r.kind as FinanceCategory['kind'],
    icon: String(r.icon ?? 'Tag'),
    color: String(r.color ?? '#10b981'),
    isDefault: Boolean(r.is_default),
    createdAt: String(r.created_at),
  }
}

function mapExpenseRow(r: Record<string, unknown>): ExpenseRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    categoryId: r.category_id ? String(r.category_id) : null,
    categoryName: String(r.category_name),
    subcategory: r.subcategory ? String(r.subcategory) : null,
    title: String(r.title),
    merchant: String(r.merchant ?? ''),
    amountMinor: toMinorUnits(Number(r.amount)),
    currency: (r.currency as CurrencyCode) ?? 'INR',
    expenseDate: String(r.expense_date),
    expenseTime: r.expense_time ? String(r.expense_time) : null,
    paymentMethod: (r.payment_method as ExpenseRecord['paymentMethod']) ?? 'UPI',
    accountName: String(r.account_name ?? 'Primary Account'),
    notes: r.notes ? String(r.notes) : null,
    tags: Array.isArray(r.tags) ? (r.tags as string[]) : [],
    locationLabel: r.location_label ? String(r.location_label) : null,
    receiptAttachmentId: r.receipt_attachment_id ? String(r.receipt_attachment_id) : null,
    transactionRef: r.transaction_ref ? String(r.transaction_ref) : null,
    source: (r.source as ExpenseRecord['source']) ?? 'manual',
    recurringId: r.recurring_id ? String(r.recurring_id) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }
}

function mapIncomeRow(r: Record<string, unknown>): IncomeRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    categoryId: r.category_id ? String(r.category_id) : null,
    categoryName: String(r.category_name ?? 'Salary'),
    source: String(r.source),
    amountMinor: toMinorUnits(Number(r.amount)),
    currency: (r.currency as CurrencyCode) ?? 'INR',
    incomeDate: String(r.income_date),
    paymentMethod: (r.payment_method as IncomeRecord['paymentMethod']) ?? 'Bank transfer',
    accountName: String(r.account_name ?? 'Primary Account'),
    notes: r.notes ? String(r.notes) : null,
    isRecurring: Boolean(r.is_recurring),
    recurringId: r.recurring_id ? String(r.recurring_id) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }
}

function mapBudgetRow(r: Record<string, unknown>): BudgetRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    categoryId: r.category_id ? String(r.category_id) : null,
    categoryName: r.category_name ? String(r.category_name) : null,
    periodType: (r.period_type as BudgetRecord['periodType']) ?? 'monthly',
    amountMinor: toMinorUnits(Number(r.amount)),
    currency: (r.currency as CurrencyCode) ?? 'INR',
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    alertThresholds: Array.isArray(r.alert_thresholds)
      ? (r.alert_thresholds as number[])
      : [50, 75, 90, 100],
    isActive: Boolean(r.is_active),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }
}

function mapRecurringRow(r: Record<string, unknown>): RecurringRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    kind: (r.kind as RecurringRecord['kind']) ?? 'expense',
    title: String(r.title),
    merchantOrSource: String(r.merchant_or_source ?? ''),
    categoryName: String(r.category_name),
    amountMinor: toMinorUnits(Number(r.amount)),
    currency: (r.currency as CurrencyCode) ?? 'INR',
    paymentMethod: (r.payment_method as RecurringRecord['paymentMethod']) ?? 'UPI',
    frequency: (r.frequency as RecurringRecord['frequency']) ?? 'monthly',
    intervalDays: r.interval_days !== null && r.interval_days !== undefined ? Number(r.interval_days) : null,
    startDate: String(r.start_date),
    nextRunDate: String(r.next_run_date),
    lastRunDate: r.last_run_date ? String(r.last_run_date) : null,
    status: (r.status as RecurringRecord['status']) ?? 'active',
    notes: r.notes ? String(r.notes) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }
}

function mapReceiptRow(r: Record<string, unknown>): ReceiptAttachmentRecord {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    expenseId: r.expense_id ? String(r.expense_id) : null,
    storagePath: String(r.storage_path),
    fileName: String(r.file_name),
    mimeType: String(r.mime_type),
    fileSize: Number(r.file_size),
    ocrStatus: (r.ocr_status as ReceiptAttachmentRecord['ocrStatus']) ?? 'pending',
    ocrProvider: r.ocr_provider ? String(r.ocr_provider) : null,
    extractedJson: Array.isArray(r.extracted_json)
      ? (r.extracted_json as OcrExtractedTransaction[])
      : null,
    confidence: r.confidence !== null && r.confidence !== undefined ? Number(r.confidence) : null,
    createdAt: String(r.created_at),
  }
}

function mapNotificationRow(r: Record<string, unknown>): AppNotification {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    kind: (r.kind as AppNotification['kind']) ?? 'system',
    title: String(r.title),
    message: String(r.message),
    severity: (r.severity as AppNotification['severity']) ?? 'info',
    isRead: Boolean(r.is_read),
    dedupeKey: r.dedupe_key ? String(r.dedupe_key) : null,
    createdAt: String(r.created_at),
  }
}

function mapPreferencesRow(r: Record<string, unknown>): UserPreferences {
  return {
    userId: String(r.user_id),
    defaultCurrency: (r.default_currency as CurrencyCode) ?? 'INR',
    dateFormat: (r.date_format as UserPreferences['dateFormat']) ?? 'DD MMM YYYY',
    theme: (r.theme as UserPreferences['theme']) ?? 'dark',
    budgetAlertsEnabled: Boolean(r.budget_alerts_enabled),
    budgetThresholdPct: Number(r.budget_threshold_pct ?? 75),
    recurringAutoPost: Boolean(r.recurring_auto_post),
    updatedAt: String(r.updated_at),
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export async function fetchCategories(userId: string): Promise<FinanceCategory[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('finance_categories')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .order('name', { ascending: true })

    if (error) throw new Error(error.message)
    const rows = (data ?? []).map((r) => mapCategoryRow(r as Record<string, unknown>))
    if (rows.length > 0) return rows

    // Seed defaults on first login for this user
    const defaults = buildDefaultCategories(userId).map((c) => ({
      user_id: userId,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      is_default: true,
    }))
    const { data: inserted, error: insErr } = await supabase
      .from('finance_categories')
      .upsert(defaults, { onConflict: 'user_id,name,kind' })
      .select('*')
    if (insErr) throw new Error(insErr.message)
    return (inserted ?? []).map((r) => mapCategoryRow(r as Record<string, unknown>))
  }

  return readLocalFinanceDb(userId).categories
}

export async function createCategory(
  userId: string,
  input: { name: string; kind: FinanceCategory['kind']; icon: string; color: string }
): Promise<FinanceCategory> {
  const name = input.name.trim()
  if (!name) throw new Error('Category name is required.')

  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('finance_categories')
      .insert({
        user_id: userId,
        name,
        kind: input.kind,
        icon: input.icon,
        color: input.color,
        is_default: false,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapCategoryRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase() && c.kind === input.kind)) {
    throw new Error(`Category "${name}" already exists.`)
  }
  const created: FinanceCategory = {
    id: makeUuid(),
    userId,
    name,
    kind: input.kind,
    icon: input.icon,
    color: input.color,
    isDefault: false,
    createdAt: new Date().toISOString(),
  }
  db.categories.push(created)
  writeLocalFinanceDb(userId, db)
  return created
}

export async function deleteCategory(userId: string, categoryId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('finance_categories')
      .delete()
      .eq('id', categoryId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalFinanceDb(userId)
  db.categories = db.categories.filter((c) => c.id !== categoryId)
  writeLocalFinanceDb(userId, db)
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
export async function fetchExpenses(userId: string): Promise<ExpenseRecord[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('user_id', userId)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000)

    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapExpenseRow(r as Record<string, unknown>))
  }

  return readLocalFinanceDb(userId).expenses
}

export async function createExpense(
  userId: string,
  input: CreateExpenseInput
): Promise<ExpenseRecord> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Expense amount must be greater than zero.')
  }
  const title = input.title.trim()
  if (!title) throw new Error('Expense title is required.')

  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('expenses')
      .insert({
        user_id: userId,
        category_id: input.categoryId ?? null,
        category_name: input.categoryName,
        subcategory: input.subcategory ?? null,
        title,
        merchant: input.merchant.trim(),
        amount: input.amount,
        currency: input.currency,
        expense_date: input.expenseDate,
        expense_time: input.expenseTime ?? null,
        payment_method: input.paymentMethod,
        account_name: input.accountName ?? 'Primary Account',
        notes: input.notes ?? null,
        tags: input.tags ?? [],
        location_label: input.locationLabel ?? null,
        receipt_attachment_id: input.receiptAttachmentId ?? null,
        transaction_ref: input.transactionRef ?? null,
        source: input.source ?? 'manual',
        recurring_id: input.recurringId ?? null,
      })
      .select('*')
      .single()

    if (error) throw new Error(error.message)
    return mapExpenseRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const now = new Date().toISOString()
  const record: ExpenseRecord = {
    id: makeUuid(),
    userId,
    categoryId: input.categoryId ?? null,
    categoryName: input.categoryName,
    subcategory: input.subcategory ?? null,
    title,
    merchant: input.merchant.trim(),
    amountMinor: toMinorUnits(input.amount),
    currency: input.currency,
    expenseDate: input.expenseDate,
    expenseTime: input.expenseTime ?? null,
    paymentMethod: input.paymentMethod,
    accountName: input.accountName ?? 'Primary Account',
    notes: input.notes ?? null,
    tags: input.tags ?? [],
    locationLabel: input.locationLabel ?? null,
    receiptAttachmentId: input.receiptAttachmentId ?? null,
    transactionRef: input.transactionRef ?? null,
    source: input.source ?? 'manual',
    recurringId: input.recurringId ?? null,
    createdAt: now,
    updatedAt: now,
  }
  db.expenses.unshift(record)
  writeLocalFinanceDb(userId, db)
  return record
}

export async function updateExpense(
  userId: string,
  expenseId: string,
  input: Partial<CreateExpenseInput>
): Promise<ExpenseRecord> {
  if (input.amount !== undefined && (!Number.isFinite(input.amount) || input.amount <= 0)) {
    throw new Error('Expense amount must be greater than zero.')
  }

  if (useRemote(userId) && supabase) {
    const payload: Record<string, unknown> = {}
    if (input.title !== undefined) payload.title = input.title.trim()
    if (input.merchant !== undefined) payload.merchant = input.merchant.trim()
    if (input.amount !== undefined) payload.amount = input.amount
    if (input.currency !== undefined) payload.currency = input.currency
    if (input.expenseDate !== undefined) payload.expense_date = input.expenseDate
    if (input.expenseTime !== undefined) payload.expense_time = input.expenseTime
    if (input.categoryId !== undefined) payload.category_id = input.categoryId
    if (input.categoryName !== undefined) payload.category_name = input.categoryName
    if (input.subcategory !== undefined) payload.subcategory = input.subcategory
    if (input.paymentMethod !== undefined) payload.payment_method = input.paymentMethod
    if (input.accountName !== undefined) payload.account_name = input.accountName
    if (input.notes !== undefined) payload.notes = input.notes
    if (input.tags !== undefined) payload.tags = input.tags
    if (input.locationLabel !== undefined) payload.location_label = input.locationLabel

    const { data, error } = await supabase
      .from('expenses')
      .update(payload)
      .eq('id', expenseId)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapExpenseRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const item = db.expenses.find((e) => e.id === expenseId)
  if (!item) throw new Error('Expense not found.')

  if (input.title !== undefined) item.title = input.title.trim()
  if (input.merchant !== undefined) item.merchant = input.merchant.trim()
  if (input.amount !== undefined) item.amountMinor = toMinorUnits(input.amount)
  if (input.currency !== undefined) item.currency = input.currency
  if (input.expenseDate !== undefined) item.expenseDate = input.expenseDate
  if (input.expenseTime !== undefined) item.expenseTime = input.expenseTime
  if (input.categoryName !== undefined) item.categoryName = input.categoryName
  if (input.subcategory !== undefined) item.subcategory = input.subcategory
  if (input.paymentMethod !== undefined) item.paymentMethod = input.paymentMethod
  if (input.accountName !== undefined) item.accountName = input.accountName
  if (input.notes !== undefined) item.notes = input.notes
  if (input.tags !== undefined) item.tags = input.tags
  if (input.locationLabel !== undefined) item.locationLabel = input.locationLabel
  item.updatedAt = new Date().toISOString()

  writeLocalFinanceDb(userId, db)
  return item
}

export async function deleteExpense(userId: string, expenseId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalFinanceDb(userId)
  db.expenses = db.expenses.filter((e) => e.id !== expenseId)
  writeLocalFinanceDb(userId, db)
}

// ---------------------------------------------------------------------------
// Income
// ---------------------------------------------------------------------------
export async function fetchIncome(userId: string): Promise<IncomeRecord[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('income')
      .select('*')
      .eq('user_id', userId)
      .order('income_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000)

    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapIncomeRow(r as Record<string, unknown>))
  }

  return readLocalFinanceDb(userId).income
}

export async function createIncome(userId: string, input: CreateIncomeInput): Promise<IncomeRecord> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Income amount must be greater than zero.')
  }
  const source = input.source.trim()
  if (!source) throw new Error('Income source is required.')

  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('income')
      .insert({
        user_id: userId,
        category_id: input.categoryId ?? null,
        category_name: input.categoryName,
        source,
        amount: input.amount,
        currency: input.currency,
        income_date: input.incomeDate,
        payment_method: input.paymentMethod,
        account_name: input.accountName ?? 'Primary Account',
        notes: input.notes ?? null,
        is_recurring: Boolean(input.isRecurring),
        recurring_id: input.recurringId ?? null,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapIncomeRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const now = new Date().toISOString()
  const record: IncomeRecord = {
    id: makeUuid(),
    userId,
    categoryId: input.categoryId ?? null,
    categoryName: input.categoryName,
    source,
    amountMinor: toMinorUnits(input.amount),
    currency: input.currency,
    incomeDate: input.incomeDate,
    paymentMethod: input.paymentMethod,
    accountName: input.accountName ?? 'Primary Account',
    notes: input.notes ?? null,
    isRecurring: Boolean(input.isRecurring),
    recurringId: input.recurringId ?? null,
    createdAt: now,
    updatedAt: now,
  }
  db.income.unshift(record)
  writeLocalFinanceDb(userId, db)
  return record
}

export async function updateIncome(
  userId: string,
  incomeId: string,
  input: Partial<CreateIncomeInput>
): Promise<IncomeRecord> {
  if (useRemote(userId) && supabase) {
    const payload: Record<string, unknown> = {}
    if (input.source !== undefined) payload.source = input.source.trim()
    if (input.amount !== undefined) payload.amount = input.amount
    if (input.currency !== undefined) payload.currency = input.currency
    if (input.incomeDate !== undefined) payload.income_date = input.incomeDate
    if (input.categoryName !== undefined) payload.category_name = input.categoryName
    if (input.paymentMethod !== undefined) payload.payment_method = input.paymentMethod
    if (input.accountName !== undefined) payload.account_name = input.accountName
    if (input.notes !== undefined) payload.notes = input.notes

    const { data, error } = await supabase
      .from('income')
      .update(payload)
      .eq('id', incomeId)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapIncomeRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const item = db.income.find((i) => i.id === incomeId)
  if (!item) throw new Error('Income record not found.')

  if (input.source !== undefined) item.source = input.source.trim()
  if (input.amount !== undefined) item.amountMinor = toMinorUnits(input.amount)
  if (input.currency !== undefined) item.currency = input.currency
  if (input.incomeDate !== undefined) item.incomeDate = input.incomeDate
  if (input.categoryName !== undefined) item.categoryName = input.categoryName
  if (input.paymentMethod !== undefined) item.paymentMethod = input.paymentMethod
  if (input.accountName !== undefined) item.accountName = input.accountName
  if (input.notes !== undefined) item.notes = input.notes
  item.updatedAt = new Date().toISOString()

  writeLocalFinanceDb(userId, db)
  return item
}

export async function deleteIncome(userId: string, incomeId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('income')
      .delete()
      .eq('id', incomeId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalFinanceDb(userId)
  db.income = db.income.filter((i) => i.id !== incomeId)
  writeLocalFinanceDb(userId, db)
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------
export async function fetchBudgets(userId: string): Promise<BudgetRecord[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('budgets')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapBudgetRow(r as Record<string, unknown>))
  }
  return readLocalFinanceDb(userId).budgets
}

export async function createBudget(userId: string, input: CreateBudgetInput): Promise<BudgetRecord> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Budget amount must be greater than zero.')
  }

  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('budgets')
      .insert({
        user_id: userId,
        name: input.name.trim(),
        category_id: input.categoryId ?? null,
        category_name: input.categoryName,
        period_type: input.periodType,
        amount: input.amount,
        currency: input.currency,
        start_date: input.startDate,
        end_date: input.endDate,
        alert_thresholds: input.alertThresholds ?? [50, 75, 90, 100],
        is_active: true,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapBudgetRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const now = new Date().toISOString()
  const record: BudgetRecord = {
    id: makeUuid(),
    userId,
    name: input.name.trim(),
    categoryId: input.categoryId ?? null,
    categoryName: input.categoryName,
    periodType: input.periodType,
    amountMinor: toMinorUnits(input.amount),
    currency: input.currency,
    startDate: input.startDate,
    endDate: input.endDate,
    alertThresholds: input.alertThresholds ?? [50, 75, 90, 100],
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }
  db.budgets.unshift(record)
  writeLocalFinanceDb(userId, db)
  return record
}

export async function updateBudget(
  userId: string,
  budgetId: string,
  input: Partial<CreateBudgetInput & { isActive: boolean }>
): Promise<BudgetRecord> {
  if (useRemote(userId) && supabase) {
    const payload: Record<string, unknown> = {}
    if (input.name !== undefined) payload.name = input.name.trim()
    if (input.categoryName !== undefined) payload.category_name = input.categoryName
    if (input.periodType !== undefined) payload.period_type = input.periodType
    if (input.amount !== undefined) payload.amount = input.amount
    if (input.startDate !== undefined) payload.start_date = input.startDate
    if (input.endDate !== undefined) payload.end_date = input.endDate
    if (input.alertThresholds !== undefined) payload.alert_thresholds = input.alertThresholds
    if (input.isActive !== undefined) payload.is_active = input.isActive

    const { data, error } = await supabase
      .from('budgets')
      .update(payload)
      .eq('id', budgetId)
      .eq('user_id', userId)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapBudgetRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const item = db.budgets.find((b) => b.id === budgetId)
  if (!item) throw new Error('Budget not found.')

  if (input.name !== undefined) item.name = input.name.trim()
  if (input.categoryName !== undefined) item.categoryName = input.categoryName
  if (input.periodType !== undefined) item.periodType = input.periodType
  if (input.amount !== undefined) item.amountMinor = toMinorUnits(input.amount)
  if (input.startDate !== undefined) item.startDate = input.startDate
  if (input.endDate !== undefined) item.endDate = input.endDate
  if (input.alertThresholds !== undefined) item.alertThresholds = input.alertThresholds
  if (input.isActive !== undefined) item.isActive = input.isActive
  item.updatedAt = new Date().toISOString()

  writeLocalFinanceDb(userId, db)
  return item
}

export async function deleteBudget(userId: string, budgetId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('budgets')
      .delete()
      .eq('id', budgetId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalFinanceDb(userId)
  db.budgets = db.budgets.filter((b) => b.id !== budgetId)
  writeLocalFinanceDb(userId, db)
}

// ---------------------------------------------------------------------------
// Recurring Transactions
// ---------------------------------------------------------------------------
export async function fetchRecurring(userId: string): Promise<RecurringRecord[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('recurring_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapRecurringRow(r as Record<string, unknown>))
  }
  return readLocalFinanceDb(userId).recurring
}

export async function createRecurring(
  userId: string,
  input: CreateRecurringInput
): Promise<RecurringRecord> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Recurring amount must be greater than zero.')
  }

  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('recurring_transactions')
      .insert({
        user_id: userId,
        kind: input.kind,
        title: input.title.trim(),
        merchant_or_source: input.merchantOrSource.trim(),
        category_name: input.categoryName,
        amount: input.amount,
        currency: input.currency,
        payment_method: input.paymentMethod,
        frequency: input.frequency,
        interval_days: input.intervalDays ?? null,
        start_date: input.startDate,
        next_run_date: input.startDate,
        status: 'active',
        notes: input.notes ?? null,
      })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapRecurringRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const now = new Date().toISOString()
  const record: RecurringRecord = {
    id: makeUuid(),
    userId,
    kind: input.kind,
    title: input.title.trim(),
    merchantOrSource: input.merchantOrSource.trim(),
    categoryName: input.categoryName,
    amountMinor: toMinorUnits(input.amount),
    currency: input.currency,
    paymentMethod: input.paymentMethod,
    frequency: input.frequency,
    intervalDays: input.intervalDays ?? null,
    startDate: input.startDate,
    nextRunDate: input.startDate,
    lastRunDate: null,
    status: 'active',
    notes: input.notes ?? null,
    createdAt: now,
    updatedAt: now,
  }
  db.recurring.unshift(record)
  writeLocalFinanceDb(userId, db)
  return record
}

export async function updateRecurringStatus(
  userId: string,
  recurringId: string,
  status: RecurringRecord['status']
): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('recurring_transactions')
      .update({ status })
      .eq('id', recurringId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalFinanceDb(userId)
  const item = db.recurring.find((r) => r.id === recurringId)
  if (item) {
    item.status = status
    item.updatedAt = new Date().toISOString()
    writeLocalFinanceDb(userId, db)
  }
}

export async function deleteRecurring(userId: string, recurringId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('recurring_transactions')
      .delete()
      .eq('id', recurringId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalFinanceDb(userId)
  db.recurring = db.recurring.filter((r) => r.id !== recurringId)
  writeLocalFinanceDb(userId, db)
}

/**
 * Processes due recurring schedules up to todayISO without duplicating entries.
 */
export async function processDueRecurringTransactions(
  userId: string,
  todayISO: string = toLocalISODate()
): Promise<number> {
  const schedules = await fetchRecurring(userId)
  const activeDue = schedules.filter(
    (s) => s.status === 'active' && compareISODates(s.nextRunDate, todayISO) <= 0
  )
  if (activeDue.length === 0) return 0

  let createdCount = 0

  for (const sched of activeDue) {
    let cursorDate = sched.nextRunDate
    let lastPosted: string | null = sched.lastRunDate
    let safetyCounter = 0

    while (compareISODates(cursorDate, todayISO) <= 0 && safetyCounter < 24) {
      safetyCounter++
      try {
        if (sched.kind === 'expense') {
          await createExpense(userId, {
            title: sched.title,
            merchant: sched.merchantOrSource || sched.title,
            amount: fromMinorUnits(sched.amountMinor),
            currency: sched.currency,
            expenseDate: cursorDate,
            categoryName: sched.categoryName,
            paymentMethod: sched.paymentMethod,
            notes: sched.notes ?? 'Auto-generated from recurring schedule',
            source: 'recurring',
            recurringId: sched.id,
          })
        } else {
          await createIncome(userId, {
            source: sched.merchantOrSource || sched.title,
            amount: fromMinorUnits(sched.amountMinor),
            currency: sched.currency,
            incomeDate: cursorDate,
            categoryName: sched.categoryName,
            paymentMethod: sched.paymentMethod,
            notes: sched.notes ?? 'Auto-generated from recurring income',
            isRecurring: true,
            recurringId: sched.id,
          })
        }
        createdCount++
      } catch {
        // Unique index uq_expenses_recurring_date / uq_income_recurring_date prevents duplicates
      }

      lastPosted = cursorDate
      cursorDate = advanceRecurringDate(cursorDate, sched.frequency, sched.intervalDays)
    }

    if (useRemote(userId) && supabase) {
      await supabase
        .from('recurring_transactions')
        .update({ next_run_date: cursorDate, last_run_date: lastPosted })
        .eq('id', sched.id)
        .eq('user_id', userId)
    } else {
      const db = readLocalFinanceDb(userId)
      const target = db.recurring.find((r) => r.id === sched.id)
      if (target) {
        target.nextRunDate = cursorDate
        target.lastRunDate = lastPosted
        target.updatedAt = new Date().toISOString()
        writeLocalFinanceDb(userId, db)
      }
    }
  }

  return createdCount
}

// ---------------------------------------------------------------------------
// Receipts (Private Supabase Storage + Scan History)
// ---------------------------------------------------------------------------
export async function fetchReceipts(userId: string): Promise<ReceiptAttachmentRecord[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('receipt_attachments')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapReceiptRow(r as Record<string, unknown>))
  }
  return readLocalFinanceDb(userId).receipts
}

export async function uploadReceiptAttachment(
  userId: string,
  file: File,
  ocrStatus: ReceiptAttachmentRecord['ocrStatus'],
  ocrProvider: string | null,
  extractedJson: OcrExtractedTransaction[] | null,
  confidence: number | null
): Promise<ReceiptAttachmentRecord> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const storagePath = `${userId}/${Date.now()}-${safeName}`

  if (useRemote(userId) && supabase) {
    const { error: uploadErr } = await supabase.storage
      .from('receipts')
      .upload(storagePath, file, { contentType: file.type, upsert: false })

    if (uploadErr) throw new Error(`Receipt upload failed: ${uploadErr.message}`)

    const { data, error } = await supabase
      .from('receipt_attachments')
      .insert({
        user_id: userId,
        storage_path: storagePath,
        file_name: file.name,
        mime_type: file.type,
        file_size: file.size,
        ocr_status: ocrStatus,
        ocr_provider: ocrProvider,
        extracted_json: extractedJson,
        confidence,
      })
      .select('*')
      .single()

    if (error) throw new Error(error.message)
    return mapReceiptRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  const record: ReceiptAttachmentRecord = {
    id: makeUuid(),
    userId,
    expenseId: null,
    storagePath,
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
    ocrStatus,
    ocrProvider,
    extractedJson,
    confidence,
    createdAt: new Date().toISOString(),
  }
  db.receipts.unshift(record)
  writeLocalFinanceDb(userId, db)
  return record
}

export async function linkReceiptToExpense(
  userId: string,
  receiptId: string,
  expenseId: string
): Promise<void> {
  if (useRemote(userId) && supabase) {
    await supabase
      .from('receipt_attachments')
      .update({ expense_id: expenseId, ocr_status: 'verified' })
      .eq('id', receiptId)
      .eq('user_id', userId)
    return
  }

  const db = readLocalFinanceDb(userId)
  const rec = db.receipts.find((r) => r.id === receiptId)
  if (rec) {
    rec.expenseId = expenseId
    rec.ocrStatus = 'verified'
    writeLocalFinanceDb(userId, db)
  }
}

export async function getReceiptSignedUrl(
  userId: string,
  storagePath: string
): Promise<string | null> {
  if (!useRemote(userId) || !supabase) return null
  const { data, error } = await supabase.storage
    .from('receipts')
    .createSignedUrl(storagePath, 300) // 5-minute private signed URL
  if (error) return null
  return data.signedUrl
}

export async function deleteReceiptAttachment(
  userId: string,
  receiptId: string,
  storagePath: string
): Promise<void> {
  if (useRemote(userId) && supabase) {
    await supabase.storage.from('receipts').remove([storagePath])
    await supabase
      .from('receipt_attachments')
      .delete()
      .eq('id', receiptId)
      .eq('user_id', userId)
    return
  }

  const db = readLocalFinanceDb(userId)
  db.receipts = db.receipts.filter((r) => r.id !== receiptId)
  writeLocalFinanceDb(userId, db)
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => mapNotificationRow(r as Record<string, unknown>))
  }
  return readLocalFinanceDb(userId).notifications
}

export async function createNotificationIfNew(
  userId: string,
  input: {
    kind: AppNotification['kind']
    title: string
    message: string
    severity: AppNotification['severity']
    dedupeKey: string
  }
): Promise<void> {
  if (useRemote(userId) && supabase) {
    await supabase
      .from('notifications')
      .upsert(
        {
          user_id: userId,
          kind: input.kind,
          title: input.title,
          message: input.message,
          severity: input.severity,
          dedupe_key: input.dedupeKey,
        },
        { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true }
      )
    return
  }

  const db = readLocalFinanceDb(userId)
  if (db.notifications.some((n) => n.dedupeKey === input.dedupeKey)) return
  db.notifications.unshift({
    id: makeUuid(),
    userId,
    kind: input.kind,
    title: input.title,
    message: input.message,
    severity: input.severity,
    isRead: false,
    dedupeKey: input.dedupeKey,
    createdAt: new Date().toISOString(),
  })
  db.notifications = db.notifications.slice(0, 50)
  writeLocalFinanceDb(userId, db)
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
    return
  }

  const db = readLocalFinanceDb(userId)
  for (const n of db.notifications) n.isRead = true
  writeLocalFinanceDb(userId, db)
}

// ---------------------------------------------------------------------------
// User Preferences & Account Data Deletion
// ---------------------------------------------------------------------------
export async function fetchUserPreferences(userId: string): Promise<UserPreferences> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()

    if (error) throw new Error(error.message)
    if (data) return mapPreferencesRow(data as Record<string, unknown>)

    const { data: created } = await supabase
      .from('user_preferences')
      .upsert({ user_id: userId }, { onConflict: 'user_id' })
      .select('*')
      .single()
    if (created) return mapPreferencesRow(created as Record<string, unknown>)
    return defaultPreferences(userId)
  }

  return readLocalFinanceDb(userId).preferences
}

export async function saveUserPreferences(
  userId: string,
  patch: Partial<Omit<UserPreferences, 'userId' | 'updatedAt'>>
): Promise<UserPreferences> {
  if (useRemote(userId) && supabase) {
    const payload: Record<string, unknown> = { user_id: userId }
    if (patch.defaultCurrency !== undefined) payload.default_currency = patch.defaultCurrency
    if (patch.dateFormat !== undefined) payload.date_format = patch.dateFormat
    if (patch.theme !== undefined) payload.theme = patch.theme
    if (patch.budgetAlertsEnabled !== undefined) payload.budget_alerts_enabled = patch.budgetAlertsEnabled
    if (patch.budgetThresholdPct !== undefined) payload.budget_threshold_pct = patch.budgetThresholdPct
    if (patch.recurringAutoPost !== undefined) payload.recurring_auto_post = patch.recurringAutoPost

    const { data, error } = await supabase
      .from('user_preferences')
      .upsert(payload, { onConflict: 'user_id' })
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    return mapPreferencesRow(data as Record<string, unknown>)
  }

  const db = readLocalFinanceDb(userId)
  db.preferences = {
    ...db.preferences,
    ...patch,
    updatedAt: new Date().toISOString(),
  }
  writeLocalFinanceDb(userId, db)
  return db.preferences
}

export async function deleteAllFinanceData(userId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    await Promise.all([
      supabase.from('expenses').delete().eq('user_id', userId),
      supabase.from('income').delete().eq('user_id', userId),
      supabase.from('budgets').delete().eq('user_id', userId),
      supabase.from('recurring_transactions').delete().eq('user_id', userId),
      supabase.from('notifications').delete().eq('user_id', userId),
      supabase.from('receipt_attachments').delete().eq('user_id', userId),
    ])
    return
  }

  window.localStorage.removeItem(financeStorageKey(userId))
}
