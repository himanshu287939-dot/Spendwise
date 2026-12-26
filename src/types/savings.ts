export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP'

export type ChallengeType = 'daily' | 'weekly' | 'monthly' | 'custom'
export type ChallengeFrequency = 'daily' | 'weekly' | 'monthly'
export type ChallengeStatus = 'active' | 'paused' | 'completed' | 'cancelled'

export type ContributionStatus = 'pending' | 'completed' | 'partial' | 'missed'

export type ReminderType = 'daily' | 'weekly' | 'monthly' | 'missed'
export type ReminderChannel = 'in_app' | 'browser' | 'both'

export interface SavingsChallenge {
  id: string
  userId: string
  name: string
  description: string | null
  challengeType: ChallengeType
  frequency: ChallengeFrequency
  isReverse: boolean
  startingAmountMinor: number // Fixed-precision integer (paise/cents)
  incrementAmountMinor: number // Can be negative for step-down/reverse
  duration: number
  currency: CurrencyCode
  startDate: string // YYYY-MM-DD (local date-safe string)
  endDate: string // YYYY-MM-DD
  plannedTotalMinor: number
  targetAmountMinor: number | null
  actualSavedMinor: number // ONLY confirmed deposits (completed/partial)
  status: ChallengeStatus
  colorAccent: string
  createdAt: string
  updatedAt: string
}

export interface SavingsContribution {
  id: string
  transactionRef: string
  userId: string
  challengeId: string
  periodIndex: number // 1-indexed
  periodLabel: string
  dueDate: string // YYYY-MM-DD
  expectedAmountMinor: number
  actualAmountMinor: number
  depositDate: string | null // YYYY-MM-DD
  status: ContributionStatus
  notes: string | null
  isCatchUp: boolean
  createdAt: string
  updatedAt: string
}

export interface SavingsReminder {
  id: string
  userId: string
  reminderType: ReminderType
  enabled: boolean
  reminderTime: string // HH:mm
  dayOfWeek: number | null // 0 (Sun) - 6 (Sat)
  dayOfMonth: number | null // 1 - 28
  channel: ReminderChannel
  lastNotifiedAt: string | null
  updatedAt: string
}

export interface ChallengeWithContributions {
  challenge: SavingsChallenge
  contributions: SavingsContribution[]
}

export interface CreateChallengeInput {
  name: string
  description?: string
  challengeType: ChallengeType
  frequency: ChallengeFrequency
  isReverse: boolean
  startingAmount: number // major units (e.g. 1 or 1000)
  incrementAmount: number // major units (e.g. 1 or -1)
  duration: number
  currency: CurrencyCode
  startDate: string // YYYY-MM-DD
  endDateOverride?: string // Optional manual end date
  targetAmount?: number | null // Optional major units target
  colorAccent?: string
}

export interface UpdateChallengeInput {
  name?: string
  description?: string | null
  status?: ChallengeStatus
  targetAmount?: number | null
}

export interface RecordContributionInput {
  contributionId: string
  actualAmount: number // major units
  depositDate: string // YYYY-MM-DD
  status: ContributionStatus
  notes?: string | null
  isCatchUp?: boolean
}

export interface ChallengeMetrics {
  actualSavedMinor: number
  plannedTotalMinor: number
  remainingMinor: number
  expectedToDateMinor: number
  completionRate: number // 0 - 100
  completedCount: number
  partialCount: number
  missedCount: number
  pendingCount: number
  totalCount: number
  currentStreak: number
  bestStreak: number
  nextUpcoming: SavingsContribution | null
}

export interface HubSummary {
  totalActualSavedMinor: number
  totalPlannedMinor: number
  totalRemainingMinor: number
  overallCompletionRate: number
  activeChallengesCount: number
  completedChallengesCount: number
  pausedChallengesCount: number
  missedContributionsCount: number
  nextUpcoming: {
    challenge: SavingsChallenge
    contribution: SavingsContribution
  } | null
}

export interface AffordabilityResult {
  monthlyAverageMinor: number
  peakPeriodMinor: number
  peakMonthMinor: number
  disposableBudgetMinor: number
  peakBudgetSharePct: number
  averageBudgetSharePct: number
  rating: 'comfortable' | 'moderate' | 'stretched' | 'tight' | 'unset'
  headline: string
  recommendation: string
  suggestedStartMajor: number
  suggestedIncrementMajor: number
}
