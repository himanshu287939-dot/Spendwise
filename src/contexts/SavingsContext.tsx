import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type {
  ChallengeWithContributions,
  CreateChallengeInput,
  HubSummary,
  RecordContributionInput,
  SavingsReminder,
  UpdateChallengeInput,
} from '@/types/savings'
import { toLocalISODate } from '@/lib/date-utils'
import { calculateHubSummary } from '@/lib/savings-engine'
import {
  bulkCatchUpContributions,
  clearContributionDeposit,
  createChallenge,
  deleteChallenge,
  fetchAllChallengesWithContributions,
  fetchReminders,
  recordContribution,
  restartChallenge,
  updateChallenge,
  upsertReminder,
} from '@/lib/savings-repository'
import { useAuth } from './AuthContext'

export interface ToastMessage {
  id: string
  kind: 'success' | 'error' | 'info'
  text: string
}

interface SavingsContextValue {
  items: ChallengeWithContributions[]
  reminders: SavingsReminder[]
  summary: HubSummary
  todayISO: string
  loading: boolean
  error: string | null
  toasts: ToastMessage[]
  dismissToast: (id: string) => void
  notify: (text: string, kind?: ToastMessage['kind']) => void
  refresh: () => Promise<void>
  handleCreateChallenge: (input: CreateChallengeInput) => Promise<ChallengeWithContributions>
  handleUpdateChallenge: (challengeId: string, updates: UpdateChallengeInput) => Promise<void>
  handleDeleteChallenge: (challengeId: string) => Promise<void>
  handleRestartChallenge: (challengeId: string) => Promise<void>
  handleRecordContribution: (input: RecordContributionInput) => Promise<void>
  handleClearContribution: (contributionId: string) => Promise<void>
  handleBulkCatchUp: (contributionIds: string[], depositDate: string, notes?: string) => Promise<number>
  handleSaveReminder: (reminder: Omit<SavingsReminder, 'id' | 'userId' | 'updatedAt'>) => Promise<void>
}

const SavingsContext = createContext<SavingsContextValue | null>(null)

export function SavingsProvider({ children }: { children: ReactNode }) {
  const { userId, loading: authLoading } = useAuth()
  const [items, setItems] = useState<ChallengeWithContributions[]>([])
  const [reminders, setReminders] = useState<SavingsReminder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const todayISO = useMemo(() => toLocalISODate(), [])

  const notify = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const refresh = useCallback(async () => {
    if (authLoading) return
    setLoading(true)
    setError(null)
    try {
      const [challengeData, reminderData] = await Promise.all([
        fetchAllChallengesWithContributions(userId),
        fetchReminders(userId),
      ])
      setItems(challengeData)
      setReminders(reminderData)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load savings data.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [userId, authLoading])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const summary = useMemo(() => calculateHubSummary(items, todayISO), [items, todayISO])

  const handleCreateChallenge = useCallback(
    async (input: CreateChallengeInput) => {
      const created = await createChallenge(userId, input)
      await refresh()
      notify(`Created "${created.challenge.name}".`)
      return created
    },
    [userId, refresh, notify]
  )

  const handleUpdateChallenge = useCallback(
    async (challengeId: string, updates: UpdateChallengeInput) => {
      await updateChallenge(userId, challengeId, updates)
      await refresh()
      if (updates.status) {
        notify(`Challenge marked as ${updates.status}.`, 'info')
      } else {
        notify('Challenge updated.')
      }
    },
    [userId, refresh, notify]
  )

  const handleDeleteChallenge = useCallback(
    async (challengeId: string) => {
      await deleteChallenge(userId, challengeId)
      await refresh()
      notify('Challenge deleted.', 'info')
    },
    [userId, refresh, notify]
  )

  const handleRestartChallenge = useCallback(
    async (challengeId: string) => {
      await restartChallenge(userId, challengeId)
      await refresh()
      notify('Challenge restarted. All periods reset to pending.', 'info')
    },
    [userId, refresh, notify]
  )

  const handleRecordContribution = useCallback(
    async (input: RecordContributionInput) => {
      await recordContribution(userId, input)
      await refresh()
      if (input.status === 'completed') {
        notify('Deposit confirmed and added to actual savings.')
      } else if (input.status === 'partial') {
        notify('Partial deposit recorded.')
      } else if (input.status === 'missed') {
        notify('Contribution marked as missed.', 'info')
      } else {
        notify('Contribution reset to pending.', 'info')
      }
    },
    [userId, refresh, notify]
  )

  const handleClearContribution = useCallback(
    async (contributionId: string) => {
      await clearContributionDeposit(userId, contributionId)
      await refresh()
      notify('Deposit entry removed and balance adjusted.', 'info')
    },
    [userId, refresh, notify]
  )

  const handleBulkCatchUp = useCallback(
    async (contributionIds: string[], depositDate: string, notes?: string) => {
      const count = await bulkCatchUpContributions(userId, contributionIds, depositDate, notes)
      await refresh()
      notify(`Recorded ${count} catch-up ${count === 1 ? 'deposit' : 'deposits'}.`)
      return count
    },
    [userId, refresh, notify]
  )

  const handleSaveReminder = useCallback(
    async (reminder: Omit<SavingsReminder, 'id' | 'userId' | 'updatedAt'>) => {
      await upsertReminder(userId, reminder)
      const next = await fetchReminders(userId)
      setReminders(next)
      notify('Reminder settings saved.')
    },
    [userId, notify]
  )

  return (
    <SavingsContext.Provider
      value={{
        items,
        reminders,
        summary,
        todayISO,
        loading,
        error,
        toasts,
        dismissToast,
        notify,
        refresh,
        handleCreateChallenge,
        handleUpdateChallenge,
        handleDeleteChallenge,
        handleRestartChallenge,
        handleRecordContribution,
        handleClearContribution,
        handleBulkCatchUp,
        handleSaveReminder,
      }}
    >
      {children}
    </SavingsContext.Provider>
  )
}

export function useSavings() {
  const ctx = useContext(SavingsContext)
  if (!ctx) throw new Error('useSavings must be used inside SavingsProvider')
  return ctx
}
