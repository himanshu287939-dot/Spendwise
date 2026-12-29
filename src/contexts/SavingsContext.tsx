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
  getLocalDataSummary,
  importLocalDataToCloud,
  recordContribution,
  restartChallenge,
  updateChallenge,
  upsertReminder,
  type LocalDataSummary,
  type MigrationReport,
} from '@/lib/savings-repository'
import { supabase } from '@/lib/supabase'
import { useAuth } from './AuthContext'

export type SyncStatus = 'local' | 'connecting' | 'syncing' | 'synced' | 'offline' | 'error'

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
  syncStatus: SyncStatus
  lastSyncedAt: string | null
  realtimeConnected: boolean
  localDataSummary: LocalDataSummary
  toasts: ToastMessage[]
  dismissToast: (id: string) => void
  notify: (text: string, kind?: ToastMessage['kind']) => void
  refresh: (options?: { silent?: boolean }) => Promise<void>
  handleImportLocalToCloud: () => Promise<MigrationReport>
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
  const { userId, isCloudConnected, loading: authLoading } = useAuth()
  const [items, setItems] = useState<ChallengeWithContributions[]>([])
  const [reminders, setReminders] = useState<SavingsReminder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(isCloudConnected ? 'connecting' : 'local')
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [realtimeConnected, setRealtimeConnected] = useState(false)
  const [localDataSummary, setLocalDataSummary] = useState<LocalDataSummary>(() =>
    getLocalDataSummary()
  )
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const activeUserIdRef = useRef(userId)
  const requestSeqRef = useRef(0)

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

  // Clear previous user's in-memory data immediately when account changes (prevents data flash/leak)
  useEffect(() => {
    if (activeUserIdRef.current !== userId) {
      activeUserIdRef.current = userId
      setItems([])
      setReminders([])
      setLastSyncedAt(null)
      setError(null)
      setLoading(true)
      setSyncStatus(isCloudConnected ? 'connecting' : 'local')
    }
    setLocalDataSummary(getLocalDataSummary())
  }, [userId, isCloudConnected])

  const refresh = useCallback(
    async (options?: { silent?: boolean }) => {
      if (authLoading) return
      const reqId = ++requestSeqRef.current
      const requestedUserId = userId

      if (isCloudConnected && typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline')
        setLoading(false)
        setError('You are offline. Changes cannot sync to Supabase until reconnected.')
        return
      }

      if (!options?.silent) {
        setLoading(true)
      }
      setError(null)
      setSyncStatus(isCloudConnected ? 'syncing' : 'local')

      try {
        const [challengeData, reminderData] = await Promise.all([
          fetchAllChallengesWithContributions(requestedUserId),
          fetchReminders(requestedUserId),
        ])

        // Drop stale out-of-order responses so older fetches never overwrite newer cloud state
        if (reqId !== requestSeqRef.current || activeUserIdRef.current !== requestedUserId) {
          return
        }

        setItems(challengeData)
        setReminders(reminderData)
        setLocalDataSummary(getLocalDataSummary())
        if (isCloudConnected) {
          setSyncStatus('synced')
          setLastSyncedAt(new Date().toISOString())
        } else {
          setSyncStatus('local')
        }
      } catch (err) {
        if (reqId !== requestSeqRef.current || activeUserIdRef.current !== requestedUserId) {
          return
        }
        const message = err instanceof Error ? err.message : 'Unable to load savings data.'
        setError(message)
        if (isCloudConnected) {
          setSyncStatus(
            typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error'
          )
        }
      } finally {
        if (reqId === requestSeqRef.current) {
          setLoading(false)
        }
      }
    },
    [userId, authLoading, isCloudConnected]
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Online / Offline & Window Focus / Visibility automatic resync
  useEffect(() => {
    if (!isCloudConnected) return

    const onOnline = () => {
      void refresh({ silent: true })
    }
    const onOffline = () => {
      setSyncStatus('offline')
      setRealtimeConnected(false)
    }
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void refresh({ silent: true })
      }
    }

    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [isCloudConnected, refresh])

  // Supabase Realtime subscription for instant cross-device sync (laptop <-> phone)
  useEffect(() => {
    if (!isCloudConnected || !supabase) {
      setRealtimeConnected(false)
      return
    }

    let debounceTimer: number | null = null
    const scheduleSilentSync = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer)
      debounceTimer = window.setTimeout(() => {
        void refresh({ silent: true })
      }, 300)
    }

    const channel = supabase
      .channel(`spendwise-sync-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'savings_challenges',
          filter: `user_id=eq.${userId}`,
        },
        scheduleSilentSync
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'savings_contributions',
          filter: `user_id=eq.${userId}`,
        },
        scheduleSilentSync
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'savings_reminders',
          filter: `user_id=eq.${userId}`,
        },
        scheduleSilentSync
      )
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED')
      })

    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer)
      void supabase?.removeChannel(channel)
      setRealtimeConnected(false)
    }
  }, [isCloudConnected, userId, refresh])

  const summary = useMemo(() => calculateHubSummary(items, todayISO), [items, todayISO])

  const runMutation = useCallback(
    async <T,>(action: () => Promise<T>, successToast?: string, toastKind: ToastMessage['kind'] = 'success'): Promise<T> => {
      if (isCloudConnected) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setSyncStatus('offline')
          const offlineErr = new Error('You are offline. Reconnect to save changes to Supabase.')
          notify(offlineErr.message, 'error')
          throw offlineErr
        }
        setSyncStatus('syncing')
      }

      try {
        const result = await action()
        await refresh({ silent: true })
        if (successToast) notify(successToast, toastKind)
        return result
      } catch (err) {
        if (isCloudConnected) setSyncStatus('error')
        const msg = err instanceof Error ? err.message : 'Could not save change.'
        notify(msg, 'error')
        throw err
      }
    },
    [isCloudConnected, refresh, notify]
  )

  const handleImportLocalToCloud = useCallback(async () => {
    return runMutation(
      () => importLocalDataToCloud(userId),
      'Local savings data imported to your cloud account!'
    )
  }, [runMutation, userId])

  const handleCreateChallenge = useCallback(
    async (input: CreateChallengeInput) => {
      const created = await runMutation(() => createChallenge(userId, input))
      notify(`Created "${created.challenge.name}".`)
      return created
    },
    [runMutation, userId, notify]
  )

  const handleUpdateChallenge = useCallback(
    async (challengeId: string, updates: UpdateChallengeInput) => {
      await runMutation(
        () => updateChallenge(userId, challengeId, updates),
        updates.status ? `Challenge marked as ${updates.status}.` : 'Challenge updated.',
        updates.status ? 'info' : 'success'
      )
    },
    [runMutation, userId]
  )

  const handleDeleteChallenge = useCallback(
    async (challengeId: string) => {
      await runMutation(() => deleteChallenge(userId, challengeId), 'Challenge deleted.', 'info')
    },
    [runMutation, userId]
  )

  const handleRestartChallenge = useCallback(
    async (challengeId: string) => {
      await runMutation(
        () => restartChallenge(userId, challengeId),
        'Challenge restarted. All periods reset to pending.',
        'info'
      )
    },
    [runMutation, userId]
  )

  const handleRecordContribution = useCallback(
    async (input: RecordContributionInput) => {
      const toastText =
        input.status === 'completed'
          ? 'Deposit confirmed and added to actual savings.'
          : input.status === 'partial'
            ? 'Partial deposit recorded.'
            : input.status === 'missed'
              ? 'Contribution marked as missed.'
              : 'Contribution reset to pending.'
      await runMutation(
        () => recordContribution(userId, input),
        toastText,
        input.status === 'completed' || input.status === 'partial' ? 'success' : 'info'
      )
    },
    [runMutation, userId]
  )

  const handleClearContribution = useCallback(
    async (contributionId: string) => {
      await runMutation(
        () => clearContributionDeposit(userId, contributionId),
        'Deposit entry removed and balance adjusted.',
        'info'
      )
    },
    [runMutation, userId]
  )

  const handleBulkCatchUp = useCallback(
    async (contributionIds: string[], depositDate: string, notes?: string) => {
      const count = await runMutation(() =>
        bulkCatchUpContributions(userId, contributionIds, depositDate, notes)
      )
      notify(`Recorded ${count} catch-up ${count === 1 ? 'deposit' : 'deposits'}.`)
      return count
    },
    [runMutation, userId, notify]
  )

  const handleSaveReminder = useCallback(
    async (reminder: Omit<SavingsReminder, 'id' | 'userId' | 'updatedAt'>) => {
      await runMutation(
        () => upsertReminder(userId, reminder),
        'Reminder settings saved.'
      )
    },
    [runMutation, userId]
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
        syncStatus,
        lastSyncedAt,
        realtimeConnected,
        localDataSummary,
        toasts,
        dismissToast,
        notify,
        refresh,
        handleImportLocalToCloud,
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
