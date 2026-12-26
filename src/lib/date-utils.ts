/**
 * Timezone-safe local calendar date utilities.
 * All scheduled due dates and deposit dates are stored as YYYY-MM-DD strings
 * to prevent UTC offset shifts across timezones.
 */

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, monthIndex0: number): number {
  if (monthIndex0 === 1) {
    return isLeapYear(year) ? 29 : 28
  }
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthIndex0] ?? 30
}

export function parseISODate(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim())
  if (!match) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month in date "${dateStr}".`)
  }
  const maxDay = daysInMonth(year, month - 1)
  if (day < 1 || day > maxDay) {
    throw new Error(`Invalid day in date "${dateStr}".`)
  }
  return { year, month, day }
}

export function formatISODateParts(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0')
  const m = String(month).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function toLocalISODate(date: Date = new Date()): string {
  return formatISODateParts(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

export function isoDateToLocalDate(dateStr: string): Date {
  const { year, month, day } = parseISODate(dateStr)
  return new Date(year, month - 1, day, 12, 0, 0, 0) // Noon avoids DST edge transitions
}

export function addDaysISO(dateStr: string, days: number): string {
  const d = isoDateToLocalDate(dateStr)
  d.setDate(d.getDate() + days)
  return toLocalISODate(d)
}

export function addWeeksISO(dateStr: string, weeks: number): string {
  return addDaysISO(dateStr, weeks * 7)
}

/**
 * Adds months while preserving anchor day when possible, clamping cleanly on
 * shorter months and leap years (e.g., Jan 31 + 1 month => Feb 28 / Feb 29).
 */
export function addMonthsISO(anchorDateStr: string, monthsToAdd: number): string {
  const { year, month, day } = parseISODate(anchorDateStr)
  const totalMonths = year * 12 + (month - 1) + monthsToAdd
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth0 = ((totalMonths % 12) + 12) % 12
  const maxDay = daysInMonth(targetYear, targetMonth0)
  const targetDay = Math.min(day, maxDay)
  return formatISODateParts(targetYear, targetMonth0 + 1, targetDay)
}

export function compareISODates(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

export function diffDaysISO(fromDateStr: string, toDateStr: string): number {
  const a = parseISODate(fromDateStr)
  const b = parseISODate(toDateStr)
  const utcA = Date.UTC(a.year, a.month - 1, a.day)
  const utcB = Date.UTC(b.year, b.month - 1, b.day)
  return Math.round((utcB - utcA) / 86_400_000)
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function formatReadableDate(dateStr: string): string {
  const { year, month, day } = parseISODate(dateStr)
  return `${day} ${MONTH_SHORT[month - 1]} ${year}`
}

export function formatShortDate(dateStr: string): string {
  const { month, day } = parseISODate(dateStr)
  return `${day} ${MONTH_SHORT[month - 1]}`
}

export function getMonthName(dateStr: string, long = true): string {
  const { month } = parseISODate(dateStr)
  return (long ? MONTH_LONG : MONTH_SHORT)[month - 1] ?? ''
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7) // YYYY-MM
}

export function getDefaultChallengeStartDate(): string {
  const today = new Date()
  // If we're in the final week of December, default new annual challenges to Jan 1 next year
  if (today.getMonth() === 11 && today.getDate() >= 20) {
    return `${today.getFullYear() + 1}-01-01`
  }
  return toLocalISODate(today)
}
