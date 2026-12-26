import { z } from 'zod'
import type {
  AffordabilityResult,
  ChallengeFrequency,
  ChallengeMetrics,
  ChallengeType,
  ChallengeWithContributions,
  CreateChallengeInput,
  CurrencyCode,
  HubSummary,
  SavingsChallenge,
  SavingsContribution,
} from '@/types/savings'
import {
  calculatePercentage,
  fromMinorUnits,
  generateTransactionRef,
  sumMinorUnits,
  toMinorUnits,
} from './currency'
import {
  addDaysISO,
  addMonthsISO,
  addWeeksISO,
  compareISODates,
  getMonthKey,
  getMonthName,
  parseISODate,
  toLocalISODate,
} from './date-utils'

export interface ChallengePreset {
  id: 'daily_365' | 'weekly_52' | 'weekly_52_reverse' | 'monthly_12'
  name: string
  shortTitle: string
  tagline: string
  challengeType: ChallengeType
  frequency: ChallengeFrequency
  isReverse: boolean
  startingAmount: number
  incrementAmount: number
  duration: number
  expectedTotal: number
  colorAccent: string
  description: string
}

export const CHALLENGE_PRESETS: readonly ChallengePreset[] = [
  {
    id: 'daily_365',
    name: '365-Day Increasing Savings Challenge',
    shortTitle: 'Daily Challenge',
    tagline: '365 days · Increasing ₹1 per day',
    challengeType: 'daily',
    frequency: 'daily',
    isReverse: false,
    startingAmount: 1,
    incrementAmount: 1,
    duration: 365,
    expectedTotal: 66795,
    colorAccent: 'emerald',
    description: 'Save ₹1 on Day 1, ₹2 on Day 2, building steadily to ₹365 on Day 365.',
  },
  {
    id: 'weekly_52',
    name: '52-Week Increasing Savings Challenge',
    shortTitle: 'Weekly Challenge',
    tagline: '52 weeks · Increasing ₹1 per week',
    challengeType: 'weekly',
    frequency: 'weekly',
    isReverse: false,
    startingAmount: 1,
    incrementAmount: 1,
    duration: 52,
    expectedTotal: 1378,
    colorAccent: 'teal',
    description: 'Start light at ₹1 in Week 1 and add ₹1 each week until Week 52 (₹52).',
  },
  {
    id: 'weekly_52_reverse',
    name: '52-Week Reverse Savings Challenge',
    shortTitle: 'Reverse Weekly',
    tagline: '52 weeks · Stepping down ₹52 → ₹1',
    challengeType: 'weekly',
    frequency: 'weekly',
    isReverse: true,
    startingAmount: 52,
    incrementAmount: -1,
    duration: 52,
    expectedTotal: 1378,
    colorAccent: 'cyan',
    description: 'Front-load savings at ₹52 in Week 1 and ease down by ₹1 each week to ₹1.',
  },
  {
    id: 'monthly_12',
    name: '12-Month Savings Ladder',
    shortTitle: 'Monthly Challenge',
    tagline: '12 months · Increasing ₹1,000 per month',
    challengeType: 'monthly',
    frequency: 'monthly',
    isReverse: false,
    startingAmount: 1000,
    incrementAmount: 1000,
    duration: 12,
    expectedTotal: 78000,
    colorAccent: 'amber',
    description: 'Save ₹1,000 in January, ₹2,000 in February, scaling up to ₹12,000 in December.',
  },
] as const

export const COMBINED_DEFAULT_PLANNED_MAJOR = 66795 + 1378 + 78000 // ₹1,46,173

export const createChallengeSchema = z.object({
  name: z.string().trim().min(2, 'Challenge name must be at least 2 characters').max(120),
  description: z.string().trim().max(400).optional(),
  challengeType: z.enum(['daily', 'weekly', 'monthly', 'custom']),
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  isReverse: z.boolean(),
  startingAmount: z.number().finite().min(0, 'Starting amount cannot be negative').max(10_000_000),
  incrementAmount: z.number().finite().min(-1_000_000).max(1_000_000),
  duration: z.number().int().min(1, 'Duration must be at least 1').max(1826, 'Max duration is 1,826 periods'),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']),
  startDate: z.string().refine((val) => {
    try {
      parseISODate(val)
      return true
    } catch {
      return false
    }
  }, 'Enter a valid start date (YYYY-MM-DD)'),
  endDateOverride: z.string().optional(),
  targetAmount: z.number().finite().positive('Target must be greater than 0').nullable().optional(),
  colorAccent: z.string().optional(),
})

export const recordContributionSchema = z.object({
  contributionId: z.string().min(1),
  actualAmount: z.number().finite().min(0, 'Amount cannot be negative').max(100_000_000),
  depositDate: z.string().refine((val) => {
    try {
      parseISODate(val)
      return true
    } catch {
      return false
    }
  }, 'Enter a valid deposit date'),
  status: z.enum(['pending', 'completed', 'partial', 'missed']),
  notes: z.string().max(500).nullable().optional(),
  isCatchUp: z.boolean().optional(),
})

export function computeDueDate(
  startDate: string,
  frequency: ChallengeFrequency,
  periodIndex1Based: number
): string {
  const offset = periodIndex1Based - 1
  if (frequency === 'daily') return addDaysISO(startDate, offset)
  if (frequency === 'weekly') return addWeeksISO(startDate, offset)
  return addMonthsISO(startDate, offset)
}

export function computeEndDate(
  startDate: string,
  frequency: ChallengeFrequency,
  duration: number
): string {
  if (duration <= 1) return startDate
  return computeDueDate(startDate, frequency, duration)
}

export function computePeriodLabel(
  frequency: ChallengeFrequency,
  periodIndex1Based: number,
  dueDate: string
): string {
  if (frequency === 'daily') return `Day ${periodIndex1Based}`
  if (frequency === 'weekly') return `Week ${periodIndex1Based}`
  return `${getMonthName(dueDate, true)} (M${periodIndex1Based})`
}

export interface GeneratedScheduleItem {
  periodIndex: number
  periodLabel: string
  dueDate: string
  expectedAmountMinor: number
}

/**
 * Generates an exact minor-unit schedule for any arithmetic savings progression.
 * Negative values are clamped to 0 so reverse challenges never generate negative deposits.
 */
export function generateSchedule(params: {
  startDate: string
  frequency: ChallengeFrequency
  duration: number
  startingAmountMajor: number
  incrementAmountMajor: number
}): {
  items: GeneratedScheduleItem[]
  plannedTotalMinor: number
  peakAmountMinor: number
  endDate: string
} {
  const startMinor = toMinorUnits(params.startingAmountMajor)
  const incMinor = toMinorUnits(params.incrementAmountMajor)
  const items: GeneratedScheduleItem[] = []
  let peakAmountMinor = 0

  for (let i = 1; i <= params.duration; i++) {
    const rawExpected = startMinor + (i - 1) * incMinor
    const expectedAmountMinor = Math.max(0, rawExpected)
    const dueDate = computeDueDate(params.startDate, params.frequency, i)
    if (expectedAmountMinor > peakAmountMinor) peakAmountMinor = expectedAmountMinor

    items.push({
      periodIndex: i,
      periodLabel: computePeriodLabel(params.frequency, i, dueDate),
      dueDate,
      expectedAmountMinor,
    })
  }

  const plannedTotalMinor = sumMinorUnits(items.map((item) => item.expectedAmountMinor))
  const endDate = items[items.length - 1]?.dueDate ?? params.startDate

  return { items, plannedTotalMinor, peakAmountMinor, endDate }
}

export function buildChallengeAndContributions(
  input: CreateChallengeInput,
  userId: string,
  challengeId: string
): { challenge: SavingsChallenge; contributions: SavingsContribution[] } {
  const parsed = createChallengeSchema.parse(input)
  const schedule = generateSchedule({
    startDate: parsed.startDate,
    frequency: parsed.frequency,
    duration: parsed.duration,
    startingAmountMajor: parsed.startingAmount,
    incrementAmountMajor: parsed.incrementAmount,
  })

  const finalEndDate =
    parsed.endDateOverride && compareISODates(parsed.endDateOverride, parsed.startDate) >= 0
      ? parsed.endDateOverride
      : schedule.endDate

  const now = new Date().toISOString()

  const challenge: SavingsChallenge = {
    id: challengeId,
    userId,
    name: parsed.name,
    description: parsed.description || null,
    challengeType: parsed.challengeType,
    frequency: parsed.frequency,
    isReverse: parsed.isReverse,
    startingAmountMinor: toMinorUnits(parsed.startingAmount),
    incrementAmountMinor: toMinorUnits(parsed.incrementAmount),
    duration: parsed.duration,
    currency: parsed.currency,
    startDate: parsed.startDate,
    endDate: finalEndDate,
    plannedTotalMinor: schedule.plannedTotalMinor,
    targetAmountMinor: parsed.targetAmount ? toMinorUnits(parsed.targetAmount) : null,
    actualSavedMinor: 0,
    status: 'active',
    colorAccent: parsed.colorAccent ?? 'emerald',
    createdAt: now,
    updatedAt: now,
  }

  const contributions: SavingsContribution[] = schedule.items.map((item) => ({
    id: `${challengeId}-p${item.periodIndex}`,
    transactionRef: generateTransactionRef(item.dueDate),
    userId,
    challengeId,
    periodIndex: item.periodIndex,
    periodLabel: item.periodLabel,
    dueDate: item.dueDate,
    expectedAmountMinor: item.expectedAmountMinor,
    actualAmountMinor: 0,
    depositDate: null,
    status: 'pending',
    notes: null,
    isCatchUp: false,
    createdAt: now,
    updatedAt: now,
  }))

  return { challenge, contributions }
}

/**
 * Returns the effective status of a contribution relative to today.
 * Pending past-due periods surface as 'missed' without fabricating deposits.
 */
export function getEffectiveStatus(
  contribution: SavingsContribution,
  todayISO: string = toLocalISODate()
): SavingsContribution['status'] {
  if (contribution.status === 'completed' || contribution.status === 'partial') {
    return contribution.status
  }
  if (contribution.status === 'missed') {
    return 'missed'
  }
  return compareISODates(contribution.dueDate, todayISO) < 0 ? 'missed' : 'pending'
}

/**
 * Calculates strictly truthful savings metrics.
 * Only confirmed deposits ('completed' or 'partial') count toward actualSavedMinor.
 */
export function calculateChallengeMetrics(
  challenge: SavingsChallenge,
  contributions: readonly SavingsContribution[],
  todayISO: string = toLocalISODate()
): ChallengeMetrics {
  const sorted = [...contributions].sort((a, b) => a.periodIndex - b.periodIndex)

  let actualSavedMinor = 0
  let expectedToDateMinor = 0
  let completedCount = 0
  let partialCount = 0
  let missedCount = 0
  let pendingCount = 0
  let bestStreak = 0
  let runningStreak = 0
  let nextUpcoming: SavingsContribution | null = null

  for (const item of sorted) {
    const isDueOrPast = compareISODates(item.dueDate, todayISO) <= 0
    if (isDueOrPast) {
      expectedToDateMinor += item.expectedAmountMinor
    }

    if (item.status === 'completed' || item.status === 'partial') {
      // ONLY confirmed deposits increase actual savings
      actualSavedMinor += Math.max(0, item.actualAmountMinor)
    }

    const eff = getEffectiveStatus(item, todayISO)
    if (eff === 'completed') {
      completedCount++
      runningStreak++
      if (runningStreak > bestStreak) bestStreak = runningStreak
    } else if (eff === 'partial') {
      partialCount++
      runningStreak++
      if (runningStreak > bestStreak) bestStreak = runningStreak
    } else if (eff === 'missed') {
      missedCount++
      runningStreak = 0
    } else {
      pendingCount++
      if (!nextUpcoming && compareISODates(item.dueDate, todayISO) >= 0) {
        nextUpcoming = item
      }
    }
  }

  // If all future items are done or missed, check for any earliest uncompleted
  if (!nextUpcoming) {
    nextUpcoming =
      sorted.find((item) => item.status === 'pending' || item.status === 'missed') ?? null
  }

  // Current streak counts backwards from the latest due/completed period
  let currentStreak = 0
  const dueOrCompleted = sorted.filter(
    (item) =>
      compareISODates(item.dueDate, todayISO) <= 0 ||
      item.status === 'completed' ||
      item.status === 'partial'
  )
  for (let i = dueOrCompleted.length - 1; i >= 0; i--) {
    const item = dueOrCompleted[i]
    if (!item) continue
    if (item.status === 'completed' || item.status === 'partial') {
      currentStreak++
    } else if (compareISODates(item.dueDate, todayISO) === 0 && item.status === 'pending') {
      // Don't break streak just because today's deposit hasn't been logged yet
      continue
    } else {
      break
    }
  }

  const plannedTotalMinor =
    sorted.length > 0
      ? sumMinorUnits(sorted.map((item) => item.expectedAmountMinor))
      : challenge.plannedTotalMinor

  const targetMinor = challenge.targetAmountMinor ?? plannedTotalMinor
  const remainingMinor = Math.max(0, targetMinor - actualSavedMinor)
  const completionRate = calculatePercentage(actualSavedMinor, targetMinor)

  return {
    actualSavedMinor,
    plannedTotalMinor,
    remainingMinor,
    expectedToDateMinor,
    completionRate,
    completedCount,
    partialCount,
    missedCount,
    pendingCount,
    totalCount: sorted.length,
    currentStreak,
    bestStreak,
    nextUpcoming,
  }
}

export function calculateHubSummary(
  items: readonly ChallengeWithContributions[],
  todayISO: string = toLocalISODate()
): HubSummary {
  let totalActualSavedMinor = 0
  let totalPlannedMinor = 0
  let activeChallengesCount = 0
  let completedChallengesCount = 0
  let pausedChallengesCount = 0
  let missedContributionsCount = 0
  let nextUpcoming: HubSummary['nextUpcoming'] = null

  for (const { challenge, contributions } of items) {
    const metrics = calculateChallengeMetrics(challenge, contributions, todayISO)

    // Cancelled challenges do NOT contribute to active planned targets,
    // but actual confirmed deposits already saved remain tracked truthfully.
    totalActualSavedMinor += metrics.actualSavedMinor
    if (challenge.status !== 'cancelled') {
      totalPlannedMinor += challenge.targetAmountMinor ?? metrics.plannedTotalMinor
    }

    if (challenge.status === 'active') {
      activeChallengesCount++
      missedContributionsCount += metrics.missedCount
      if (metrics.nextUpcoming) {
        if (
          !nextUpcoming ||
          compareISODates(metrics.nextUpcoming.dueDate, nextUpcoming.contribution.dueDate) < 0
        ) {
          nextUpcoming = { challenge, contribution: metrics.nextUpcoming }
        }
      }
    } else if (challenge.status === 'completed') {
      completedChallengesCount++
    } else if (challenge.status === 'paused') {
      pausedChallengesCount++
    }
  }

  return {
    totalActualSavedMinor,
    totalPlannedMinor,
    totalRemainingMinor: Math.max(0, totalPlannedMinor - totalActualSavedMinor),
    overallCompletionRate: calculatePercentage(totalActualSavedMinor, totalPlannedMinor),
    activeChallengesCount,
    completedChallengesCount,
    pausedChallengesCount,
    missedContributionsCount,
    nextUpcoming,
  }
}

/**
 * Smart Affordability Check:
 * Evaluates peak month and average monthly contribution against user's available budget.
 */
export function evaluateAffordability(params: {
  startDate: string
  frequency: ChallengeFrequency
  duration: number
  startingAmountMajor: number
  incrementAmountMajor: number
  monthlyIncomeMajor?: number
  monthlyExpensesMajor?: number
  disposableBudgetMajor?: number
}): AffordabilityResult {
  const schedule = generateSchedule(params)
  const monthlyTotals = new Map<string, number>()

  for (const item of schedule.items) {
    const key = getMonthKey(item.dueDate)
    monthlyTotals.set(key, (monthlyTotals.get(key) ?? 0) + item.expectedAmountMinor)
  }

  const monthValues = Array.from(monthlyTotals.values())
  const peakMonthMinor = monthValues.length > 0 ? Math.max(...monthValues) : 0
  const monthlyAverageMinor =
    monthValues.length > 0 ? Math.round(sumMinorUnits(monthValues) / monthValues.length) : 0

  const derivedDisposableMajor =
    params.disposableBudgetMajor !== undefined && params.disposableBudgetMajor > 0
      ? params.disposableBudgetMajor
      : Math.max(0, (params.monthlyIncomeMajor ?? 0) - (params.monthlyExpensesMajor ?? 0))

  const disposableBudgetMinor = toMinorUnits(derivedDisposableMajor)

  if (disposableBudgetMinor <= 0) {
    return {
      monthlyAverageMinor,
      peakPeriodMinor: schedule.peakAmountMinor,
      peakMonthMinor,
      disposableBudgetMinor: 0,
      peakBudgetSharePct: 0,
      averageBudgetSharePct: 0,
      rating: 'unset',
      headline: 'Enter your available monthly savings budget',
      recommendation:
        'Add your monthly income & expenses (or direct disposable budget) to see whether the peak month stays comfortable.',
      suggestedStartMajor: params.startingAmountMajor,
      suggestedIncrementMajor: params.incrementAmountMajor,
    }
  }

  const peakBudgetSharePct = Math.round((peakMonthMinor / disposableBudgetMinor) * 1000) / 10
  const averageBudgetSharePct = Math.round((monthlyAverageMinor / disposableBudgetMinor) * 1000) / 10

  // Target <= 35% of disposable budget during peak month for a comfortable recommendation
  const safeTargetPeakMinor = disposableBudgetMinor * 0.35
  const scaleFactor =
    peakMonthMinor > safeTargetPeakMinor && peakMonthMinor > 0
      ? safeTargetPeakMinor / peakMonthMinor
      : 1

  const suggestedStartMajor = Math.max(
    1,
    Math.floor(params.startingAmountMajor * scaleFactor)
  )
  const suggestedIncrementMajor =
    params.incrementAmountMajor === 0
      ? 0
      : params.incrementAmountMajor > 0
        ? Math.max(0.5, Math.floor(params.incrementAmountMajor * scaleFactor * 2) / 2)
        : -Math.max(0.5, Math.floor(Math.abs(params.incrementAmountMajor) * scaleFactor * 2) / 2)

  if (peakBudgetSharePct <= 35) {
    return {
      monthlyAverageMinor,
      peakPeriodMinor: schedule.peakAmountMinor,
      peakMonthMinor,
      disposableBudgetMinor,
      peakBudgetSharePct,
      averageBudgetSharePct,
      rating: 'comfortable',
      headline: 'Comfortable fit for your budget',
      recommendation:
        'Even in the toughest month, this challenge uses a healthy share of your spare monthly cash flow.',
      suggestedStartMajor: params.startingAmountMajor,
      suggestedIncrementMajor: params.incrementAmountMajor,
    }
  }

  if (peakBudgetSharePct <= 60) {
    return {
      monthlyAverageMinor,
      peakPeriodMinor: schedule.peakAmountMinor,
      peakMonthMinor,
      disposableBudgetMinor,
      peakBudgetSharePct,
      averageBudgetSharePct,
      rating: 'moderate',
      headline: 'Manageable with planned buffers',
      recommendation:
        'Your peak month takes a noticeable chunk of disposable cash. Keep an eye on seasonal bills during the final stretch.',
      suggestedStartMajor,
      suggestedIncrementMajor,
    }
  }

  if (peakBudgetSharePct <= 90) {
    return {
      monthlyAverageMinor,
      peakPeriodMinor: schedule.peakAmountMinor,
      peakMonthMinor,
      disposableBudgetMinor,
      peakBudgetSharePct,
      averageBudgetSharePct,
      rating: 'stretched',
      headline: 'May feel stretched in the peak month',
      recommendation:
        'Consider lowering your increment slightly or trying the Reverse Weekly option so heavy deposits happen earlier.',
      suggestedStartMajor,
      suggestedIncrementMajor,
    }
  }

  return {
    monthlyAverageMinor,
    peakPeriodMinor: schedule.peakAmountMinor,
    peakMonthMinor,
    disposableBudgetMinor,
    peakBudgetSharePct,
    averageBudgetSharePct,
    rating: 'tight',
    headline: 'Peak month exceeds your comfortable budget',
    recommendation:
      'Saving consistently beats burning out. Use the suggested step-down below to stay within 35% of your disposable budget.',
    suggestedStartMajor,
    suggestedIncrementMajor,
  }
}

/**
 * Escapes CSV fields safely (RFC 4180 + neutralizes spreadsheet formula injection).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replaceAll('"', '""')}"`
  }
  return formulaSafe
}

export function buildContributionsCsv(
  rows: readonly {
    challengeName: string
    currency: CurrencyCode
    contribution: SavingsContribution
    todayISO?: string
  }[]
): string {
  const headers = [
    'Transaction ID',
    'Challenge',
    'Period',
    'Due Date',
    'Deposit Date',
    'Currency',
    'Expected Amount',
    'Actual Deposited',
    'Status',
    'Catch-Up',
    'Notes',
  ]

  const lines = [headers.map(escapeCsvCell).join(',')]

  for (const row of rows) {
    const c = row.contribution
    const effective = getEffectiveStatus(c, row.todayISO)
    lines.push(
      [
        c.transactionRef,
        row.challengeName,
        c.periodLabel,
        c.dueDate,
        c.depositDate ?? '',
        row.currency,
        fromMinorUnits(c.expectedAmountMinor).toFixed(2),
        fromMinorUnits(c.actualAmountMinor).toFixed(2),
        effective,
        c.isCatchUp ? 'Yes' : 'No',
        c.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    )
  }

  return lines.join('\r\n')
}

export function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
