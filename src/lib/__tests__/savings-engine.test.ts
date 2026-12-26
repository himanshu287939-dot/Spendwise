import { describe, expect, it } from 'vitest'
import {
  buildChallengeAndContributions,
  buildContributionsCsv,
  calculateChallengeMetrics,
  calculateHubSummary,
  COMBINED_DEFAULT_PLANNED_MAJOR,
  escapeCsvCell,
  evaluateAffordability,
  generateSchedule,
} from '../savings-engine'
import {
  addDaysISO,
  addMonthsISO,
  diffDaysISO,
  isLeapYear,
  parseISODate,
} from '../date-utils'
import { formatCurrencyFromMinor, fromMinorUnits, toMinorUnits } from '../currency'

describe('Default Challenge Mathematical Accuracy', () => {
  it('computes 365-Day Increasing Savings Challenge = ₹66,795', () => {
    const res = generateSchedule({
      startDate: '2027-01-01',
      frequency: 'daily',
      duration: 365,
      startingAmountMajor: 1,
      incrementAmountMajor: 1,
    })
    expect(res.items).toHaveLength(365)
    expect(res.items[0]?.expectedAmountMinor).toBe(100)
    expect(res.items[364]?.expectedAmountMinor).toBe(36500)
    expect(fromMinorUnits(res.plannedTotalMinor)).toBe(66795)
    expect(res.endDate).toBe('2027-12-31')
  })

  it('computes 52-Week Increasing Savings Challenge = ₹1,378', () => {
    const res = generateSchedule({
      startDate: '2027-01-01',
      frequency: 'weekly',
      duration: 52,
      startingAmountMajor: 1,
      incrementAmountMajor: 1,
    })
    expect(res.items).toHaveLength(52)
    expect(fromMinorUnits(res.plannedTotalMinor)).toBe(1378)
    expect(res.items[0]?.expectedAmountMinor).toBe(100)
    expect(res.items[51]?.expectedAmountMinor).toBe(5200)
  })

  it('computes 52-Week Reverse Challenge (₹52 → ₹1) = ₹1,378', () => {
    const res = generateSchedule({
      startDate: '2027-01-01',
      frequency: 'weekly',
      duration: 52,
      startingAmountMajor: 52,
      incrementAmountMajor: -1,
    })
    expect(res.items).toHaveLength(52)
    expect(res.items[0]?.expectedAmountMinor).toBe(5200)
    expect(res.items[51]?.expectedAmountMinor).toBe(100)
    expect(fromMinorUnits(res.plannedTotalMinor)).toBe(1378)
  })

  it('computes 12-Month Savings Ladder (₹1,000 → ₹12,000) = ₹78,000', () => {
    const res = generateSchedule({
      startDate: '2027-01-01',
      frequency: 'monthly',
      duration: 12,
      startingAmountMajor: 1000,
      incrementAmountMajor: 1000,
    })
    expect(res.items).toHaveLength(12)
    expect(res.items[0]?.expectedAmountMinor).toBe(100000)
    expect(res.items[11]?.expectedAmountMinor).toBe(1200000)
    expect(fromMinorUnits(res.plannedTotalMinor)).toBe(78000)
  })

  it('matches combined default planned savings of ₹1,46,173', () => {
    expect(COMBINED_DEFAULT_PLANNED_MAJOR).toBe(146173)
    expect(formatCurrencyFromMinor(toMinorUnits(COMBINED_DEFAULT_PLANNED_MAJOR), 'INR')).toBe(
      '₹1,46,173'
    )
  })

  it('never generates negative deposits in reverse/step-down schedules', () => {
    const res = generateSchedule({
      startDate: '2027-01-01',
      frequency: 'daily',
      duration: 10,
      startingAmountMajor: 5,
      incrementAmountMajor: -2,
    })
    expect(res.items.every((item) => item.expectedAmountMinor >= 0)).toBe(true)
    expect(res.items[0]?.expectedAmountMinor).toBe(500)
    expect(res.items[3]?.expectedAmountMinor).toBe(0)
  })
})

describe('Date Calculations, Leap Years & Timezone Safety', () => {
  it('detects leap years accurately', () => {
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2027)).toBe(false)
    expect(isLeapYear(2028)).toBe(true)
    expect(isLeapYear(1900)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
  })

  it('clamps monthly dates cleanly in leap and non-leap years', () => {
    expect(addMonthsISO('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsISO('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonthsISO('2028-01-31', 2)).toBe('2028-03-31')
  })

  it('handles 365 days spanning leap day 2028-02-29', () => {
    const end = addDaysISO('2028-01-01', 364)
    expect(end).toBe('2028-12-30')
    expect(diffDaysISO('2028-01-01', '2028-12-31')).toBe(365)
  })

  it('rejects invalid calendar dates like 2027-02-29', () => {
    expect(() => parseISODate('2027-02-29')).toThrow()
    expect(() => parseISODate('2028-02-29')).not.toThrow()
  })
})

describe('Truthful Savings Accounting & Metrics', () => {
  it('never counts planned or missed contributions as actual savings', () => {
    const { challenge, contributions } = buildChallengeAndContributions(
      {
        name: 'Test Daily',
        challengeType: 'daily',
        frequency: 'daily',
        isReverse: false,
        startingAmount: 100,
        incrementAmount: 100,
        duration: 5,
        currency: 'INR',
        startDate: '2027-01-01',
      },
      'user-1',
      'ch-1'
    )

    // Initially actual saved MUST be zero even though planned is 1500
    const initial = calculateChallengeMetrics(challenge, contributions, '2027-01-03')
    expect(initial.actualSavedMinor).toBe(0)
    expect(initial.plannedTotalMinor).toBe(150000)
    expect(initial.remainingMinor).toBe(150000)
    expect(initial.missedCount).toBe(2) // Jan 1 & Jan 2 past due
    expect(initial.pendingCount).toBe(3) // Jan 3, 4, 5

    // Confirm Day 1 completed (₹100) and Day 2 partial (₹75 instead of ₹200)
    contributions[0]!.status = 'completed'
    contributions[0]!.actualAmountMinor = 10000
    contributions[0]!.depositDate = '2027-01-01'

    contributions[1]!.status = 'partial'
    contributions[1]!.actualAmountMinor = 7500
    contributions[1]!.depositDate = '2027-01-02'

    const updated = calculateChallengeMetrics(challenge, contributions, '2027-01-03')
    expect(updated.actualSavedMinor).toBe(17500) // ₹175 ONLY
    expect(updated.remainingMinor).toBe(132500)
    expect(updated.completedCount).toBe(1)
    expect(updated.partialCount).toBe(1)
    expect(updated.missedCount).toBe(0)
    expect(updated.currentStreak).toBe(2)
    expect(updated.bestStreak).toBe(2)
  })

  it('excludes cancelled challenges from planned hub totals while keeping actual deposits', () => {
    const active = buildChallengeAndContributions(
      {
        name: 'Active',
        challengeType: 'monthly',
        frequency: 'monthly',
        isReverse: false,
        startingAmount: 1000,
        incrementAmount: 0,
        duration: 2,
        currency: 'INR',
        startDate: '2027-01-01',
      },
      'u1',
      'a1'
    )
    const cancelled = buildChallengeAndContributions(
      {
        name: 'Cancelled',
        challengeType: 'monthly',
        frequency: 'monthly',
        isReverse: false,
        startingAmount: 5000,
        incrementAmount: 0,
        duration: 2,
        currency: 'INR',
        startDate: '2027-01-01',
      },
      'u1',
      'c1'
    )
    cancelled.challenge.status = 'cancelled'
    cancelled.contributions[0]!.status = 'completed'
    cancelled.contributions[0]!.actualAmountMinor = 500000
    cancelled.contributions[0]!.depositDate = '2027-01-01'

    const summary = calculateHubSummary([active, cancelled], '2027-01-01')
    expect(summary.totalPlannedMinor).toBe(200000) // Only active planned target
    expect(summary.totalActualSavedMinor).toBe(500000) // Truthful actual confirmed deposit kept
    expect(summary.activeChallengesCount).toBe(1)
  })
})

describe('Smart Affordability Check', () => {
  it('rates a comfortable challenge accurately', () => {
    const res = evaluateAffordability({
      startDate: '2027-01-01',
      frequency: 'weekly',
      duration: 52,
      startingAmountMajor: 1,
      incrementAmountMajor: 1,
      monthlyIncomeMajor: 60000,
      monthlyExpensesMajor: 35000,
    })
    expect(res.rating).toBe('comfortable')
    expect(res.peakBudgetSharePct).toBeLessThan(35)
  })

  it('flags a tight challenge and suggests comfortable adjustments', () => {
    const res = evaluateAffordability({
      startDate: '2027-01-01',
      frequency: 'monthly',
      duration: 12,
      startingAmountMajor: 1000,
      incrementAmountMajor: 1000,
      monthlyIncomeMajor: 30000,
      monthlyExpensesMajor: 22000,
    })
    expect(res.rating).toBe('tight')
    expect(res.peakMonthMinor).toBe(1200000)
    expect(res.suggestedIncrementMajor).toBeLessThan(1000)
  })
})

describe('CSV Export & Formula Injection Protection', () => {
  it('neutralizes spreadsheet formula prefixes', () => {
    expect(escapeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)")
    expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc")
    expect(escapeCsvCell('Normal, note "here"')).toBe('"Normal, note ""here"""')
  })

  it('exports contribution ledger with expected columns', () => {
    const { challenge, contributions } = buildChallengeAndContributions(
      {
        name: 'CSV Test',
        challengeType: 'weekly',
        frequency: 'weekly',
        isReverse: false,
        startingAmount: 10,
        incrementAmount: 10,
        duration: 2,
        currency: 'INR',
        startDate: '2027-01-01',
      },
      'u1',
      'csv-1'
    )
    const csv = buildContributionsCsv(
      contributions.map((c) => ({
        challengeName: challenge.name,
        currency: challenge.currency,
        contribution: c,
        todayISO: '2027-01-01',
      }))
    )
    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('Transaction ID')
    expect(lines[1]).toContain('10.00')
  })
})
