import type {
  ChallengeWithContributions,
  CreateChallengeInput,
  CurrencyCode,
  RecordContributionInput,
  ReminderType,
  SavingsChallenge,
  SavingsContribution,
  SavingsReminder,
  UpdateChallengeInput,
} from '@/types/savings'
import { fromMinorUnits, generateTransactionRef, sumMinorUnits, toMinorUnits } from './currency'
import { getDefaultChallengeStartDate, toLocalISODate } from './date-utils'
import {
  buildChallengeAndContributions,
  CHALLENGE_PRESETS,
  recordContributionSchema,
} from './savings-engine'
import { isSupabaseConfigured, supabase } from './supabase'

const LOCAL_STORAGE_KEY_PREFIX = 'spendwise_savings_hub_v1'
export const LOCAL_DEMO_USER_ID = 'local-spendwise-user'

function storageKey(userId: string): string {
  return `${LOCAL_STORAGE_KEY_PREFIX}:${userId}`
}

interface LocalDatabase {
  challenges: SavingsChallenge[]
  contributions: SavingsContribution[]
  reminders: SavingsReminder[]
  initialized: boolean
}

function defaultReminders(userId: string): SavingsReminder[] {
  const now = new Date().toISOString()
  return [
    {
      id: `${userId}-rem-daily`,
      userId,
      reminderType: 'daily',
      enabled: true,
      reminderTime: '09:00',
      dayOfWeek: null,
      dayOfMonth: null,
      channel: 'in_app',
      lastNotifiedAt: null,
      updatedAt: now,
    },
    {
      id: `${userId}-rem-weekly`,
      userId,
      reminderType: 'weekly',
      enabled: true,
      reminderTime: '10:00',
      dayOfWeek: 0, // Sunday
      dayOfMonth: null,
      channel: 'in_app',
      lastNotifiedAt: null,
      updatedAt: now,
    },
    {
      id: `${userId}-rem-monthly`,
      userId,
      reminderType: 'monthly',
      enabled: true,
      reminderTime: '09:30',
      dayOfWeek: null,
      dayOfMonth: 1,
      channel: 'in_app',
      lastNotifiedAt: null,
      updatedAt: now,
    },
    {
      id: `${userId}-rem-missed`,
      userId,
      reminderType: 'missed',
      enabled: true,
      reminderTime: '18:00',
      dayOfWeek: null,
      dayOfMonth: null,
      channel: 'in_app',
      lastNotifiedAt: null,
      updatedAt: now,
    },
  ]
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `sw-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Seeds the three flagship default challenges for first-time local exploration
 * with ZERO fabricated deposits (actual saved starts strictly at ₹0 until user logs deposits).
 */
function buildInitialLocalDb(userId: string): LocalDatabase {
  const startDate = getDefaultChallengeStartDate()
  const presetsToSeed = [CHALLENGE_PRESETS[0], CHALLENGE_PRESETS[1], CHALLENGE_PRESETS[3]]

  const challenges: SavingsChallenge[] = []
  const contributions: SavingsContribution[] = []

  for (const preset of presetsToSeed) {
    const built = buildChallengeAndContributions(
      {
        name: preset.name,
        description: preset.description,
        challengeType: preset.challengeType,
        frequency: preset.frequency,
        isReverse: preset.isReverse,
        startingAmount: preset.startingAmount,
        incrementAmount: preset.incrementAmount,
        duration: preset.duration,
        currency: 'INR',
        startDate,
        colorAccent: preset.colorAccent,
      },
      userId,
      makeUuid()
    )
    challenges.push(built.challenge)
    contributions.push(...built.contributions)
  }

  return {
    challenges,
    contributions,
    reminders: defaultReminders(userId),
    initialized: true,
  }
}

function readLocalDb(userId: string): LocalDatabase {
  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDatabase
      if (parsed && Array.isArray(parsed.challenges) && Array.isArray(parsed.contributions)) {
        return {
          ...parsed,
          reminders:
            Array.isArray(parsed.reminders) && parsed.reminders.length > 0
              ? parsed.reminders
              : defaultReminders(userId),
        }
      }
    }
  } catch {
    // Corrupted storage falls back to clean seed
  }
  const seeded = buildInitialLocalDb(userId)
  writeLocalDb(userId, seeded)
  return seeded
}

function writeLocalDb(userId: string, db: LocalDatabase): void {
  window.localStorage.setItem(storageKey(userId), JSON.stringify(db))
}

function recalcLocalChallenge(db: LocalDatabase, challengeId: string): void {
  const challenge = db.challenges.find((c) => c.id === challengeId)
  if (!challenge) return
  const related = db.contributions.filter((c) => c.challengeId === challengeId)
  const confirmed = related.filter((c) => c.status === 'completed' || c.status === 'partial')
  challenge.actualSavedMinor = sumMinorUnits(confirmed.map((c) => c.actualAmountMinor))
  const allCompleted = related.length > 0 && related.every((c) => c.status === 'completed')
  if (allCompleted && (challenge.status === 'active' || challenge.status === 'paused')) {
    challenge.status = 'completed'
  } else if (!allCompleted && challenge.status === 'completed') {
    challenge.status = 'active'
  }
  challenge.updatedAt = new Date().toISOString()
}

// ---------------------------------------------------------------------------
// Supabase Row Mappers
// ---------------------------------------------------------------------------
interface ChallengeRow {
  id: string
  user_id: string
  name: string
  description: string | null
  challenge_type: SavingsChallenge['challengeType']
  frequency: SavingsChallenge['frequency']
  is_reverse: boolean
  starting_amount: number | string
  increment_amount: number | string
  duration: number
  currency: CurrencyCode
  start_date: string
  end_date: string
  planned_total: number | string
  target_amount: number | string | null
  actual_saved: number | string
  status: SavingsChallenge['status']
  color_accent: string | null
  created_at: string
  updated_at: string
}

interface ContributionRow {
  id: string
  transaction_ref: string
  user_id: string
  challenge_id: string
  period_index: number
  period_label: string
  due_date: string
  expected_amount: number | string
  actual_amount: number | string
  deposit_date: string | null
  status: SavingsContribution['status']
  notes: string | null
  is_catch_up: boolean
  created_at: string
  updated_at: string
}

interface ReminderRow {
  id: string
  user_id: string
  reminder_type: ReminderType
  enabled: boolean
  reminder_time: string
  day_of_week: number | null
  day_of_month: number | null
  channel: SavingsReminder['channel']
  last_notified_at: string | null
  updated_at: string
}

function mapChallengeRow(r: ChallengeRow): SavingsChallenge {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    description: r.description,
    challengeType: r.challenge_type,
    frequency: r.frequency,
    isReverse: r.is_reverse,
    startingAmountMinor: toMinorUnits(Number(r.starting_amount)),
    incrementAmountMinor: toMinorUnits(Number(r.increment_amount)),
    duration: r.duration,
    currency: r.currency,
    startDate: r.start_date,
    endDate: r.end_date,
    plannedTotalMinor: toMinorUnits(Number(r.planned_total)),
    targetAmountMinor: r.target_amount !== null ? toMinorUnits(Number(r.target_amount)) : null,
    actualSavedMinor: toMinorUnits(Number(r.actual_saved)),
    status: r.status,
    colorAccent: r.color_accent ?? 'emerald',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

function mapContributionRow(r: ContributionRow): SavingsContribution {
  return {
    id: r.id,
    transactionRef: r.transaction_ref,
    userId: r.user_id,
    challengeId: r.challenge_id,
    periodIndex: r.period_index,
    periodLabel: r.period_label,
    dueDate: r.due_date,
    expectedAmountMinor: toMinorUnits(Number(r.expected_amount)),
    actualAmountMinor: toMinorUnits(Number(r.actual_amount)),
    depositDate: r.deposit_date,
    status: r.status,
    notes: r.notes,
    isCatchUp: r.is_catch_up,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

function mapReminderRow(r: ReminderRow): SavingsReminder {
  return {
    id: r.id,
    userId: r.user_id,
    reminderType: r.reminder_type,
    enabled: r.enabled,
    reminderTime: r.reminder_time,
    dayOfWeek: r.day_of_week,
    dayOfMonth: r.day_of_month,
    channel: r.channel,
    lastNotifiedAt: r.last_notified_at,
    updatedAt: r.updated_at,
  }
}

function useRemote(userId: string): boolean {
  return isSupabaseConfigured && Boolean(supabase) && userId !== LOCAL_DEMO_USER_ID
}

// ---------------------------------------------------------------------------
// Public Repository Operations
// ---------------------------------------------------------------------------
export async function fetchAllChallengesWithContributions(
  userId: string
): Promise<ChallengeWithContributions[]> {
  if (useRemote(userId) && supabase) {
    const { data: challengeRows, error: chErr } = await supabase
      .from('savings_challenges')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (chErr) throw new Error(chErr.message)
    const challenges = (challengeRows as ChallengeRow[]).map(mapChallengeRow)
    if (challenges.length === 0) return []

    const ids = challenges.map((c) => c.id)
    const contributions: SavingsContribution[] = []

    // Batch fetch in chunks of 1000 rows to avoid Supabase default row caps on 365-day challenges
    for (const challengeId of ids) {
      let from = 0
      const pageSize = 1000
      while (true) {
        const { data: rows, error: cErr } = await supabase
          .from('savings_contributions')
          .select('*')
          .eq('challenge_id', challengeId)
          .eq('user_id', userId)
          .order('period_index', { ascending: true })
          .range(from, from + pageSize - 1)

        if (cErr) throw new Error(cErr.message)
        const typed = (rows as ContributionRow[]).map(mapContributionRow)
        contributions.push(...typed)
        if (typed.length < pageSize) break
        from += pageSize
      }
    }

    const byChallenge = new Map<string, SavingsContribution[]>()
    for (const c of contributions) {
      const list = byChallenge.get(c.challengeId) ?? []
      list.push(c)
      byChallenge.set(c.challengeId, list)
    }

    return challenges.map((challenge) => ({
      challenge,
      contributions: byChallenge.get(challenge.id) ?? [],
    }))
  }

  const db = readLocalDb(userId)
  return db.challenges
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((challenge) => ({
      challenge,
      contributions: db.contributions
        .filter((c) => c.challengeId === challenge.id)
        .sort((a, b) => a.periodIndex - b.periodIndex),
    }))
}

export async function createChallenge(
  userId: string,
  input: CreateChallengeInput
): Promise<ChallengeWithContributions> {
  const challengeId = makeUuid()
  const { challenge, contributions } = buildChallengeAndContributions(input, userId, challengeId)

  if (useRemote(userId) && supabase) {
    const { data: insertedChallenge, error: chErr } = await supabase
      .from('savings_challenges')
      .insert({
        id: challenge.id,
        user_id: userId,
        name: challenge.name,
        description: challenge.description,
        challenge_type: challenge.challengeType,
        frequency: challenge.frequency,
        is_reverse: challenge.isReverse,
        starting_amount: fromMinorUnits(challenge.startingAmountMinor),
        increment_amount: fromMinorUnits(challenge.incrementAmountMinor),
        duration: challenge.duration,
        currency: challenge.currency,
        start_date: challenge.startDate,
        end_date: challenge.endDate,
        planned_total: fromMinorUnits(challenge.plannedTotalMinor),
        target_amount:
          challenge.targetAmountMinor !== null
            ? fromMinorUnits(challenge.targetAmountMinor)
            : null,
        actual_saved: 0,
        status: 'active',
        color_accent: challenge.colorAccent,
      })
      .select('*')
      .single()

    if (chErr) throw new Error(chErr.message)

    // Insert contribution schedule in chunks of 250
    const insertedContributions: SavingsContribution[] = []
    for (let i = 0; i < contributions.length; i += 250) {
      const chunk = contributions.slice(i, i + 250).map((c) => ({
        transaction_ref: c.transactionRef,
        user_id: userId,
        challenge_id: challenge.id,
        period_index: c.periodIndex,
        period_label: c.periodLabel,
        due_date: c.dueDate,
        expected_amount: fromMinorUnits(c.expectedAmountMinor),
        actual_amount: 0,
        deposit_date: null,
        status: 'pending',
        notes: null,
        is_catch_up: false,
      }))

      const { data: rows, error: cErr } = await supabase
        .from('savings_contributions')
        .insert(chunk)
        .select('*')

      if (cErr) {
        // Roll back challenge on schedule failure
        await supabase.from('savings_challenges').delete().eq('id', challenge.id).eq('user_id', userId)
        throw new Error(cErr.message)
      }
      insertedContributions.push(...(rows as ContributionRow[]).map(mapContributionRow))
    }

    return {
      challenge: mapChallengeRow(insertedChallenge as ChallengeRow),
      contributions: insertedContributions.sort((a, b) => a.periodIndex - b.periodIndex),
    }
  }

  const db = readLocalDb(userId)
  // Guard against accidental duplicate submission with identical name + startDate
  const duplicate = db.challenges.some(
    (c) =>
      c.status !== 'cancelled' &&
      c.name.trim().toLowerCase() === challenge.name.trim().toLowerCase() &&
      c.startDate === challenge.startDate
  )
  if (duplicate) {
    throw new Error(
      `A challenge named "${challenge.name}" starting on ${challenge.startDate} already exists.`
    )
  }

  db.challenges.unshift(challenge)
  db.contributions.push(...contributions)
  writeLocalDb(userId, db)
  return { challenge, contributions }
}

export async function updateChallenge(
  userId: string,
  challengeId: string,
  updates: UpdateChallengeInput
): Promise<SavingsChallenge> {
  if (useRemote(userId) && supabase) {
    const payload: Record<string, unknown> = {}
    if (updates.name !== undefined) payload.name = updates.name.trim()
    if (updates.description !== undefined) payload.description = updates.description
    if (updates.status !== undefined) payload.status = updates.status
    if (updates.targetAmount !== undefined) {
      payload.target_amount = updates.targetAmount
    }

    const { data, error } = await supabase
      .from('savings_challenges')
      .update(payload)
      .eq('id', challengeId)
      .eq('user_id', userId)
      .select('*')
      .single()

    if (error) throw new Error(error.message)
    return mapChallengeRow(data as ChallengeRow)
  }

  const db = readLocalDb(userId)
  const challenge = db.challenges.find((c) => c.id === challengeId)
  if (!challenge) throw new Error('Challenge not found.')

  if (updates.name !== undefined) challenge.name = updates.name.trim()
  if (updates.description !== undefined) challenge.description = updates.description
  if (updates.status !== undefined) challenge.status = updates.status
  if (updates.targetAmount !== undefined) {
    challenge.targetAmountMinor =
      updates.targetAmount !== null ? toMinorUnits(updates.targetAmount) : null
  }
  challenge.updatedAt = new Date().toISOString()
  writeLocalDb(userId, db)
  return challenge
}

export async function deleteChallenge(userId: string, challengeId: string): Promise<void> {
  if (useRemote(userId) && supabase) {
    const { error } = await supabase
      .from('savings_challenges')
      .delete()
      .eq('id', challengeId)
      .eq('user_id', userId)
    if (error) throw new Error(error.message)
    return
  }

  const db = readLocalDb(userId)
  db.challenges = db.challenges.filter((c) => c.id !== challengeId)
  db.contributions = db.contributions.filter((c) => c.challengeId !== challengeId)
  writeLocalDb(userId, db)
}

export async function restartChallenge(
  userId: string,
  challengeId: string
): Promise<SavingsChallenge> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase.rpc('restart_savings_challenge', {
      p_challenge_id: challengeId,
    })
    if (error) throw new Error(error.message)
    return mapChallengeRow(data as ChallengeRow)
  }

  const db = readLocalDb(userId)
  const challenge = db.challenges.find((c) => c.id === challengeId)
  if (!challenge) throw new Error('Challenge not found.')

  const now = new Date().toISOString()
  for (const c of db.contributions) {
    if (c.challengeId === challengeId) {
      c.actualAmountMinor = 0
      c.depositDate = null
      c.status = 'pending'
      c.notes = null
      c.isCatchUp = false
      c.transactionRef = generateTransactionRef(c.dueDate)
      c.updatedAt = now
    }
  }
  challenge.actualSavedMinor = 0
  challenge.status = 'active'
  challenge.updatedAt = now
  writeLocalDb(userId, db)
  return challenge
}

export async function recordContribution(
  userId: string,
  input: RecordContributionInput
): Promise<SavingsContribution> {
  const parsed = recordContributionSchema.parse(input)
  const isConfirmed = parsed.status === 'completed' || parsed.status === 'partial'

  if (isConfirmed && parsed.actualAmount <= 0) {
    throw new Error('Confirmed deposits must be greater than zero.')
  }

  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase.rpc('record_savings_contribution', {
      p_contribution_id: parsed.contributionId,
      p_actual_amount: isConfirmed ? parsed.actualAmount : 0,
      p_deposit_date: isConfirmed ? parsed.depositDate : null,
      p_status: parsed.status,
      p_notes: parsed.notes ?? null,
      p_is_catch_up: parsed.isCatchUp ?? false,
    })
    if (error) throw new Error(error.message)
    return mapContributionRow(data as ContributionRow)
  }

  const db = readLocalDb(userId)
  const entry = db.contributions.find((c) => c.id === parsed.contributionId)
  if (!entry) throw new Error('Contribution entry not found.')

  entry.actualAmountMinor = isConfirmed ? toMinorUnits(parsed.actualAmount) : 0
  entry.depositDate = isConfirmed ? parsed.depositDate : null
  entry.status = parsed.status
  entry.notes = parsed.notes ?? null
  entry.isCatchUp = Boolean(parsed.isCatchUp)
  entry.updatedAt = new Date().toISOString()

  recalcLocalChallenge(db, entry.challengeId)
  writeLocalDb(userId, db)
  return entry
}

export async function clearContributionDeposit(
  userId: string,
  contributionId: string
): Promise<SavingsContribution> {
  return recordContribution(userId, {
    contributionId,
    actualAmount: 0,
    depositDate: toLocalISODate(),
    status: 'pending',
    notes: null,
    isCatchUp: false,
  })
}

export async function bulkCatchUpContributions(
  userId: string,
  contributionIds: string[],
  depositDate: string,
  notes?: string
): Promise<number> {
  const uniqueIds = Array.from(new Set(contributionIds))
  if (uniqueIds.length === 0) return 0

  if (useRemote(userId) && supabase) {
    const { data: rows, error } = await supabase
      .from('savings_contributions')
      .select('*')
      .in('id', uniqueIds)
      .eq('user_id', userId)

    if (error) throw new Error(error.message)
    let updatedCount = 0
    for (const row of rows as ContributionRow[]) {
      // Prevent duplicate completion
      if (row.status === 'completed') continue
      await recordContribution(userId, {
        contributionId: row.id,
        actualAmount: Number(row.expected_amount),
        depositDate,
        status: 'completed',
        notes: notes?.trim() || 'Catch-up deposit',
        isCatchUp: true,
      })
      updatedCount++
    }
    return updatedCount
  }

  const db = readLocalDb(userId)
  const affectedChallenges = new Set<string>()
  let updatedCount = 0
  const now = new Date().toISOString()

  for (const id of uniqueIds) {
    const entry = db.contributions.find((c) => c.id === id)
    if (!entry || entry.status === 'completed') continue
    entry.actualAmountMinor = entry.expectedAmountMinor
    entry.depositDate = depositDate
    entry.status = 'completed'
    entry.notes = notes?.trim() || 'Catch-up deposit'
    entry.isCatchUp = true
    entry.updatedAt = now
    affectedChallenges.add(entry.challengeId)
    updatedCount++
  }

  for (const chId of affectedChallenges) {
    recalcLocalChallenge(db, chId)
  }

  writeLocalDb(userId, db)
  return updatedCount
}

export async function fetchReminders(userId: string): Promise<SavingsReminder[]> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('savings_reminders')
      .select('*')
      .eq('user_id', userId)

    if (error) throw new Error(error.message)
    const existing = (data as ReminderRow[]).map(mapReminderRow)
    if (existing.length === 4) return existing

    // Ensure all 4 reminder rows exist
    const existingTypes = new Set(existing.map((r) => r.reminderType))
    const defaults = defaultReminders(userId).filter((r) => !existingTypes.has(r.reminderType))
    if (defaults.length > 0) {
      await supabase.from('savings_reminders').upsert(
        defaults.map((r) => ({
          user_id: userId,
          reminder_type: r.reminderType,
          enabled: r.enabled,
          reminder_time: r.reminderTime,
          day_of_week: r.dayOfWeek,
          day_of_month: r.dayOfMonth,
          channel: r.channel,
        })),
        { onConflict: 'user_id,reminder_type' }
      )
      const { data: refreshed } = await supabase
        .from('savings_reminders')
        .select('*')
        .eq('user_id', userId)
      return ((refreshed as ReminderRow[] | null) ?? []).map(mapReminderRow)
    }
    return existing
  }

  return readLocalDb(userId).reminders
}

export async function upsertReminder(
  userId: string,
  reminder: Omit<SavingsReminder, 'id' | 'userId' | 'updatedAt'>
): Promise<SavingsReminder> {
  if (useRemote(userId) && supabase) {
    const { data, error } = await supabase
      .from('savings_reminders')
      .upsert(
        {
          user_id: userId,
          reminder_type: reminder.reminderType,
          enabled: reminder.enabled,
          reminder_time: reminder.reminderTime,
          day_of_week: reminder.dayOfWeek,
          day_of_month: reminder.dayOfMonth,
          channel: reminder.channel,
          last_notified_at: reminder.lastNotifiedAt,
        },
        { onConflict: 'user_id,reminder_type' }
      )
      .select('*')
      .single()

    if (error) throw new Error(error.message)
    return mapReminderRow(data as ReminderRow)
  }

  const db = readLocalDb(userId)
  const idx = db.reminders.findIndex((r) => r.reminderType === reminder.reminderType)
  const updated: SavingsReminder = {
    id: idx >= 0 ? db.reminders[idx]!.id : `${userId}-rem-${reminder.reminderType}`,
    userId,
    reminderType: reminder.reminderType,
    enabled: reminder.enabled,
    reminderTime: reminder.reminderTime,
    dayOfWeek: reminder.dayOfWeek,
    dayOfMonth: reminder.dayOfMonth,
    channel: reminder.channel,
    lastNotifiedAt: reminder.lastNotifiedAt,
    updatedAt: new Date().toISOString(),
  }
  if (idx >= 0) {
    db.reminders[idx] = updated
  } else {
    db.reminders.push(updated)
  }
  writeLocalDb(userId, db)
  return updated
}

// ---------------------------------------------------------------------------
// User Profile Sync & Safe Consent-Gated Local -> Cloud Migration
// ---------------------------------------------------------------------------
export interface LocalDataSummary {
  challengeCount: number
  confirmedDepositsCount: number
  totalActualSavedMinor: number
}

export function getLocalDataSummary(): LocalDataSummary {
  try {
    const raw = window.localStorage.getItem(storageKey(LOCAL_DEMO_USER_ID))
    if (!raw) {
      return { challengeCount: 0, confirmedDepositsCount: 0, totalActualSavedMinor: 0 }
    }
    const db = JSON.parse(raw) as LocalDatabase
    if (!db || !Array.isArray(db.challenges) || !Array.isArray(db.contributions)) {
      return { challengeCount: 0, confirmedDepositsCount: 0, totalActualSavedMinor: 0 }
    }
    const confirmed = db.contributions.filter(
      (c) => (c.status === 'completed' || c.status === 'partial') && c.actualAmountMinor > 0
    )
    return {
      challengeCount: db.challenges.length,
      confirmedDepositsCount: confirmed.length,
      totalActualSavedMinor: sumMinorUnits(confirmed.map((c) => c.actualAmountMinor)),
    }
  } catch {
    return { challengeCount: 0, confirmedDepositsCount: 0, totalActualSavedMinor: 0 }
  }
}

export async function upsertUserProfile(user: {
  id: string
  email?: string
  phone?: string
  user_metadata?: Record<string, unknown>
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return
  try {
    const meta = user.user_metadata ?? {}
    const fullName =
      typeof meta.full_name === 'string'
        ? meta.full_name
        : typeof meta.name === 'string'
          ? meta.name
          : null
    const avatarUrl =
      typeof meta.avatar_url === 'string'
        ? meta.avatar_url
        : typeof meta.picture === 'string'
          ? meta.picture
          : null

    const { error } = await supabase.from('user_profiles').upsert(
      {
        id: user.id,
        email: user.email ?? null,
        phone: user.phone ?? null,
        full_name: fullName,
        avatar_url: avatarUrl,
      },
      { onConflict: 'id' }
    )
    // Ignore missing table gracefully if migration 002 has not been executed yet
    if (error && !error.message.includes('user_profiles') && error.code !== '42P01') {
      console.warn('Profile sync warning:', error.message)
    }
  } catch {
    // Non-blocking profile sync
  }
}

export interface MigrationReport {
  challengesImported: number
  challengesSkipped: number
  depositsImported: number
}

/**
 * Safely copies local-mode challenges and confirmed deposits into the signed-in
 * user's Supabase account. Skips duplicates by (name, startDate) and NEVER
 * deletes local storage data automatically.
 */
export async function importLocalDataToCloud(cloudUserId: string): Promise<MigrationReport> {
  if (!useRemote(cloudUserId) || !supabase) {
    throw new Error('Sign in with a cloud account before importing local data.')
  }

  const raw = window.localStorage.getItem(storageKey(LOCAL_DEMO_USER_ID))
  if (!raw) {
    return { challengesImported: 0, challengesSkipped: 0, depositsImported: 0 }
  }
  const localDb = JSON.parse(raw) as LocalDatabase
  if (!localDb || !Array.isArray(localDb.challenges)) {
    return { challengesImported: 0, challengesSkipped: 0, depositsImported: 0 }
  }

  const existingCloud = await fetchAllChallengesWithContributions(cloudUserId)
  const existingKeys = new Set(
    existingCloud.map((item) => `${item.challenge.name.trim().toLowerCase()}|${item.challenge.startDate}`)
  )

  let challengesImported = 0
  let challengesSkipped = 0
  let depositsImported = 0

  for (const localChallenge of localDb.challenges) {
    const key = `${localChallenge.name.trim().toLowerCase()}|${localChallenge.startDate}`
    if (existingKeys.has(key)) {
      challengesSkipped++
      continue
    }

    const created = await createChallenge(cloudUserId, {
      name: localChallenge.name,
      description: localChallenge.description ?? undefined,
      challengeType: localChallenge.challengeType,
      frequency: localChallenge.frequency,
      isReverse: localChallenge.isReverse,
      startingAmount: fromMinorUnits(localChallenge.startingAmountMinor),
      incrementAmount: fromMinorUnits(localChallenge.incrementAmountMinor),
      duration: localChallenge.duration,
      currency: localChallenge.currency,
      startDate: localChallenge.startDate,
      endDateOverride: localChallenge.endDate,
      targetAmount:
        localChallenge.targetAmountMinor !== null
          ? fromMinorUnits(localChallenge.targetAmountMinor)
          : null,
      colorAccent: localChallenge.colorAccent,
    })
    challengesImported++

    if (localChallenge.status !== 'active' && localChallenge.status !== 'completed') {
      await updateChallenge(cloudUserId, created.challenge.id, { status: localChallenge.status })
    }

    const localDeposits = (localDb.contributions ?? []).filter(
      (c) =>
        c.challengeId === localChallenge.id &&
        (c.status === 'completed' || c.status === 'partial' || c.status === 'missed')
    )

    const byPeriod = new Map<number, SavingsContribution>()
    for (const c of created.contributions) {
      byPeriod.set(c.periodIndex, c)
    }

    for (const localDep of localDeposits) {
      const target = byPeriod.get(localDep.periodIndex)
      if (!target) continue
      await recordContribution(cloudUserId, {
        contributionId: target.id,
        actualAmount: fromMinorUnits(localDep.actualAmountMinor),
        depositDate: localDep.depositDate ?? localDep.dueDate,
        status: localDep.status,
        notes: localDep.notes,
        isCatchUp: localDep.isCatchUp,
      })
      if (localDep.status === 'completed' || localDep.status === 'partial') {
        depositsImported++
      }
    }
  }

  return { challengesImported, challengesSkipped, depositsImported }
}
