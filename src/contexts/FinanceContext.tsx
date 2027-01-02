import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type {
  AppNotification,
  BudgetEvaluation,
  BudgetRecord,
  CreateBudgetInput,
  CreateExpenseInput,
  CreateIncomeInput,
  CreateRecurringInput,
  ExpenseRecord,
  FinanceCategory,
  IncomeRecord,
  ReceiptAttachmentRecord,
  RecurringRecord,
  UnifiedTransaction,
  UserPreferences,
} from '@/types/finance'
import { toLocalISODate } from '@/lib/date-utils'
import {
  calculateFinanceOverview,
  evaluateBudgets,
  toUnifiedTransactions,
} from '@/lib/finance-engine'
import {
  createBudget,
  createCategory,
  createExpense,
  createIncome,
  createNotificationIfNew,
  createRecurring,
  deleteAllFinanceData,
  deleteBudget,
  deleteCategory,
  deleteExpense,
  deleteIncome,
  deleteReceiptAttachment,
  deleteRecurring,
  fetchBudgets,
  fetchCategories,
  fetchExpenses,
  fetchIncome,
  fetchNotifications,
  fetchReceipts,
  fetchRecurring,
  fetchUserPreferences,
  markAllNotificationsRead,
  processDueRecurringTransactions,
  saveUserPreferences,
  updateBudget,
  updateExpense,
  updateIncome,
  updateRecurringStatus,
} from '@/lib/finance-repository'
import { supabase } from '@/lib/supabase'
import { useAuth } from './AuthContext'
import { useSavings } from './SavingsContext'

interface FinanceContextValue {
  categories: FinanceCategory[]
  expenses: ExpenseRecord[]
  income: IncomeRecord[]
  budgets: BudgetRecord[]
  budgetEvaluations: BudgetEvaluation[]
  recurring: RecurringRecord[]
  receipts: ReceiptAttachmentRecord[]
  notifications: AppNotification[]
  preferences: UserPreferences
  transactions: UnifiedTransaction[]
  overview: ReturnType<typeof calculateFinanceOverview>
  loading: boolean
  error: string | null
  refreshFinance: (options?: { silent?: boolean }) => Promise<void>
  addExpense: (input: CreateExpenseInput) => Promise<ExpenseRecord>
  editExpense: (id: string, input: Partial<CreateExpenseInput>) => Promise<void>
  removeExpense: (id: string) => Promise<void>
  addIncome: (input: CreateIncomeInput) => Promise<IncomeRecord>
  editIncome: (id: string, input: Partial<CreateIncomeInput>) => Promise<void>
  removeIncome: (id: string) => Promise<void>
  addCategory: (input: {
    name: string
    kind: FinanceCategory['kind']
    icon: string
    color: string
  }) => Promise<FinanceCategory>
  removeCategory: (id: string) => Promise<void>
  addBudget: (input: CreateBudgetInput) => Promise<BudgetRecord>
  editBudget: (id: string, input: Partial<CreateBudgetInput & { isActive: boolean }>) => Promise<void>
  removeBudget: (id: string) => Promise<void>
  addRecurring: (input: CreateRecurringInput) => Promise<RecurringRecord>
  setRecurringStatus: (id: string, status: RecurringRecord['status']) => Promise<void>
  removeRecurring: (id: string) => Promise<void>
  runDueRecurring: () => Promise<number>
  removeReceipt: (id: string, storagePath: string) => Promise<void>
  markNotificationsRead: () => Promise<void>
  updatePreferences: (
    patch: Partial<Omit<UserPreferences, 'userId' | 'updatedAt'>>
  ) => Promise<void>
  wipeAllFinanceData: () => Promise<void>
}

const FinanceContext = createContext<FinanceContextValue | null>(null)

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { userId, isCloudConnected, loading: authLoading } = useAuth()
  const { items: savingsItems, todayISO, notify } = useSavings()

  const [categories, setCategories] = useState<FinanceCategory[]>([])
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([])
  const [income, setIncome] = useState<IncomeRecord[]>([])
  const [budgets, setBudgets] = useState<BudgetRecord[]>([])
  const [recurring, setRecurring] = useState<RecurringRecord[]>([])
  const [receipts, setReceipts] = useState<ReceiptAttachmentRecord[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [preferences, setPreferences] = useState<UserPreferences>({
    userId,
    defaultCurrency: 'INR',
    dateFormat: 'DD MMM YYYY',
    theme: 'dark',
    budgetAlertsEnabled: true,
    budgetThresholdPct: 75,
    recurringAutoPost: true,
    updatedAt: new Date().toISOString(),
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const activeUserRef = useRef(userId)
  const reqSeqRef = useRef(0)

  useEffect(() => {
    if (activeUserRef.current !== userId) {
      activeUserRef.current = userId
      setCategories([])
      setExpenses([])
      setIncome([])
      setBudgets([])
      setRecurring([])
      setReceipts([])
      setNotifications([])
      setError(null)
      setLoading(true)
    }
  }, [userId])

  const refreshFinance = useCallback(
    async (options?: { silent?: boolean }) => {
      if (authLoading) return
      const seq = ++reqSeqRef.current
      const requestedUser = userId

      if (!options?.silent) setLoading(true)
      setError(null)

      try {
        const [cats, exps, incs, buds, recs, rcpts, notifs, prefs] = await Promise.all([
          fetchCategories(requestedUser),
          fetchExpenses(requestedUser),
          fetchIncome(requestedUser),
          fetchBudgets(requestedUser),
          fetchRecurring(requestedUser),
          fetchReceipts(requestedUser),
          fetchNotifications(requestedUser),
          fetchUserPreferences(requestedUser),
        ])

        if (seq !== reqSeqRef.current || activeUserRef.current !== requestedUser) return

        setCategories(cats)
        setExpenses(exps)
        setIncome(incs)
        setBudgets(buds)
        setRecurring(recs)
        setReceipts(rcpts)
        setNotifications(notifs)
        setPreferences(prefs)
      } catch (err) {
        if (seq !== reqSeqRef.current || activeUserRef.current !== requestedUser) return
        setError(err instanceof Error ? err.message : 'Unable to load personal finance data.')
      } finally {
        if (seq === reqSeqRef.current) setLoading(false)
      }
    },
    [userId, authLoading]
  )

  useEffect(() => {
    void refreshFinance()
  }, [refreshFinance])

  // Auto-post due recurring schedules once per session load if enabled
  useEffect(() => {
    if (loading || authLoading || !preferences.recurringAutoPost) return
    const today = toLocalISODate()
    const hasDue = recurring.some(
      (r) => r.status === 'active' && r.nextRunDate <= today
    )
    if (!hasDue) return
    void processDueRecurringTransactions(userId, today).then((count) => {
      if (count > 0) {
        void refreshFinance({ silent: true })
        notify(`Posted ${count} scheduled recurring transaction(s).`, 'info')
      }
    })
  }, [loading, authLoading, preferences.recurringAutoPost, recurring, userId, refreshFinance, notify])

  // Realtime sync for personal finance tables
  useEffect(() => {
    if (!isCloudConnected || !supabase) return
    let timer: number | null = null
    const schedule = () => {
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        void refreshFinance({ silent: true })
      }, 350)
    }

    const channel = supabase
      .channel(`spendwise-finance-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: `user_id=eq.${userId}` },
        schedule
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'income', filter: `user_id=eq.${userId}` },
        schedule
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'budgets', filter: `user_id=eq.${userId}` },
        schedule
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recurring_transactions',
          filter: `user_id=eq.${userId}`,
        },
        schedule
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        schedule
      )
      .subscribe()

    return () => {
      if (timer) window.clearTimeout(timer)
      void supabase?.removeChannel(channel)
    }
  }, [isCloudConnected, userId, refreshFinance])

  // Confirmed savings deposits in the current month (kept strictly separate from expenses)
  const savingsActualThisMonthMinor = useMemo(() => {
    const monthKey = todayISO.slice(0, 7)
    let total = 0
    for (const { contributions } of savingsItems) {
      for (const c of contributions) {
        if (
          (c.status === 'completed' || c.status === 'partial') &&
          c.depositDate &&
          c.depositDate.startsWith(monthKey)
        ) {
          total += c.actualAmountMinor
        }
      }
    }
    return total
  }, [savingsItems, todayISO])

  const budgetEvaluations = useMemo(
    () => evaluateBudgets(budgets, expenses),
    [budgets, expenses]
  )

  // Generate deduplicated budget threshold notifications (50%, 75%, 90%, 100%)
  useEffect(() => {
    if (!preferences.budgetAlertsEnabled || loading) return
    for (const ev of budgetEvaluations) {
      if (!ev.budget.isActive || ev.triggeredThreshold === null) continue
      if (ev.triggeredThreshold < preferences.budgetThresholdPct && ev.triggeredThreshold < 100) {
        continue
      }
      const dedupeKey = `budget-${ev.budget.id}-${ev.budget.startDate}-${ev.triggeredThreshold}`
      if (notifications.some((n) => n.dedupeKey === dedupeKey)) continue

      const severity =
        ev.triggeredThreshold >= 100
          ? 'danger'
          : ev.triggeredThreshold >= 75
            ? 'warning'
            : 'info'

      void createNotificationIfNew(userId, {
        kind: 'budget_alert',
        title: `${ev.budget.name}: ${ev.triggeredThreshold}% threshold reached`,
        message: `You have used ${ev.utilizationPct}% of your ${ev.budget.name} budget.`,
        severity,
        dedupeKey,
      }).then(() => refreshFinance({ silent: true }))
    }
  }, [
    budgetEvaluations,
    preferences.budgetAlertsEnabled,
    preferences.budgetThresholdPct,
    loading,
    notifications,
    userId,
    refreshFinance,
  ])

  const transactions = useMemo(
    () => toUnifiedTransactions(expenses, income),
    [expenses, income]
  )

  const overview = useMemo(
    () =>
      calculateFinanceOverview(
        expenses,
        income,
        budgets,
        savingsActualThisMonthMinor,
        todayISO
      ),
    [expenses, income, budgets, savingsActualThisMonthMinor, todayISO]
  )

  const addExpense = useCallback(
    async (input: CreateExpenseInput) => {
      const created = await createExpense(userId, input)
      await refreshFinance({ silent: true })
      notify(`Expense "${created.title}" saved.`)
      return created
    },
    [userId, refreshFinance, notify]
  )

  const editExpense = useCallback(
    async (id: string, input: Partial<CreateExpenseInput>) => {
      await updateExpense(userId, id, input)
      await refreshFinance({ silent: true })
      notify('Expense updated.')
    },
    [userId, refreshFinance, notify]
  )

  const removeExpense = useCallback(
    async (id: string) => {
      await deleteExpense(userId, id)
      await refreshFinance({ silent: true })
      notify('Expense deleted.', 'info')
    },
    [userId, refreshFinance, notify]
  )

  const addIncome = useCallback(
    async (input: CreateIncomeInput) => {
      const created = await createIncome(userId, input)
      await refreshFinance({ silent: true })
      notify(`Income "${created.source}" recorded.`)
      return created
    },
    [userId, refreshFinance, notify]
  )

  const editIncome = useCallback(
    async (id: string, input: Partial<CreateIncomeInput>) => {
      await updateIncome(userId, id, input)
      await refreshFinance({ silent: true })
      notify('Income updated.')
    },
    [userId, refreshFinance, notify]
  )

  const removeIncome = useCallback(
    async (id: string) => {
      await deleteIncome(userId, id)
      await refreshFinance({ silent: true })
      notify('Income deleted.', 'info')
    },
    [userId, refreshFinance, notify]
  )

  const addCategory = useCallback(
    async (input: { name: string; kind: FinanceCategory['kind']; icon: string; color: string }) => {
      const created = await createCategory(userId, input)
      await refreshFinance({ silent: true })
      notify(`Category "${created.name}" created.`)
      return created
    },
    [userId, refreshFinance, notify]
  )

  const removeCategory = useCallback(
    async (id: string) => {
      await deleteCategory(userId, id)
      await refreshFinance({ silent: true })
      notify('Category removed.', 'info')
    },
    [userId, refreshFinance, notify]
  )

  const addBudget = useCallback(
    async (input: CreateBudgetInput) => {
      const created = await createBudget(userId, input)
      await refreshFinance({ silent: true })
      notify(`Budget "${created.name}" saved.`)
      return created
    },
    [userId, refreshFinance, notify]
  )

  const editBudget = useCallback(
    async (id: string, input: Partial<CreateBudgetInput & { isActive: boolean }>) => {
      await updateBudget(userId, id, input)
      await refreshFinance({ silent: true })
      notify('Budget updated.')
    },
    [userId, refreshFinance, notify]
  )

  const removeBudget = useCallback(
    async (id: string) => {
      await deleteBudget(userId, id)
      await refreshFinance({ silent: true })
      notify('Budget deleted.', 'info')
    },
    [userId, refreshFinance, notify]
  )

  const addRecurring = useCallback(
    async (input: CreateRecurringInput) => {
      const created = await createRecurring(userId, input)
      await refreshFinance({ silent: true })
      notify(`Recurring schedule "${created.title}" created.`)
      return created
    },
    [userId, refreshFinance, notify]
  )

  const setRecurringStatus = useCallback(
    async (id: string, status: RecurringRecord['status']) => {
      await updateRecurringStatus(userId, id, status)
      await refreshFinance({ silent: true })
      notify(`Recurring schedule ${status}.`, 'info')
    },
    [userId, refreshFinance, notify]
  )

  const removeRecurring = useCallback(
    async (id: string) => {
      await deleteRecurring(userId, id)
      await refreshFinance({ silent: true })
      notify('Recurring schedule deleted.', 'info')
    },
    [userId, refreshFinance, notify]
  )

  const runDueRecurring = useCallback(async () => {
    const count = await processDueRecurringTransactions(userId, todayISO)
    await refreshFinance({ silent: true })
    notify(
      count > 0
        ? `Posted ${count} due recurring transaction(s).`
        : 'All recurring schedules are up to date.',
      count > 0 ? 'success' : 'info'
    )
    return count
  }, [userId, todayISO, refreshFinance, notify])

  const removeReceipt = useCallback(
    async (id: string, storagePath: string) => {
      await deleteReceiptAttachment(userId, id, storagePath)
      await refreshFinance({ silent: true })
      notify('Receipt image deleted.', 'info')
    },
    [userId, refreshFinance, notify]
  )

  const markNotificationsRead = useCallback(async () => {
    await markAllNotificationsRead(userId)
    await refreshFinance({ silent: true })
  }, [userId, refreshFinance])

  const updatePreferences = useCallback(
    async (patch: Partial<Omit<UserPreferences, 'userId' | 'updatedAt'>>) => {
      const updated = await saveUserPreferences(userId, patch)
      setPreferences(updated)
      notify('Preferences saved.')
    },
    [userId, notify]
  )

  const wipeAllFinanceData = useCallback(async () => {
    await deleteAllFinanceData(userId)
    await refreshFinance()
    notify('All expense, income, budget, and receipt records deleted.', 'info')
  }, [userId, refreshFinance, notify])

  return (
    <FinanceContext.Provider
      value={{
        categories,
        expenses,
        income,
        budgets,
        budgetEvaluations,
        recurring,
        receipts,
        notifications,
        preferences,
        transactions,
        overview,
        loading,
        error,
        refreshFinance,
        addExpense,
        editExpense,
        removeExpense,
        addIncome,
        editIncome,
        removeIncome,
        addCategory,
        removeCategory,
        addBudget,
        editBudget,
        removeBudget,
        addRecurring,
        setRecurringStatus,
        removeRecurring,
        runDueRecurring,
        removeReceipt,
        markNotificationsRead,
        updatePreferences,
        wipeAllFinanceData,
      }}
    >
      {children}
    </FinanceContext.Provider>
  )
}

export function useFinance() {
  const ctx = useContext(FinanceContext)
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider')
  return ctx
}
