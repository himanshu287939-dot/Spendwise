import type { CurrencyCode } from '@/types/savings'

const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
}

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
}

/**
 * Convert major currency units (e.g., 1499.50) to integer minor units (149950 paise).
 * Eliminates floating-point drift across all savings calculations.
 */
export function toMinorUnits(majorAmount: number): number {
  if (!Number.isFinite(majorAmount)) return 0
  return Math.round(majorAmount * 100)
}

/**
 * Convert integer minor units back to major currency units.
 */
export function fromMinorUnits(minorAmount: number): number {
  if (!Number.isFinite(minorAmount)) return 0
  return Math.round(minorAmount) / 100
}

/**
 * Sum integer minor-unit amounts safely.
 */
export function sumMinorUnits(amounts: readonly number[]): number {
  let total = 0
  for (const amount of amounts) {
    total += Math.round(amount)
  }
  return total
}

/**
 * Format integer minor units using locale-aware grouping (₹1,46,173 for INR).
 */
export function formatCurrencyFromMinor(
  minorAmount: number,
  currency: CurrencyCode = 'INR',
  options?: { compact?: boolean; showDecimals?: boolean; showSign?: boolean }
): string {
  const safeMinor = Math.round(minorAmount)
  const major = fromMinorUnits(safeMinor)
  const locale = CURRENCY_LOCALES[currency] ?? 'en-IN'
  const showDecimals = options?.showDecimals ?? safeMinor % 100 !== 0

  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: options?.compact ? 'compact' : 'standard',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  })

  const formatted = formatter.format(Math.abs(major))
  if (safeMinor < 0) return `-${formatted}`
  if (options?.showSign && safeMinor > 0) return `+${formatted}`
  return formatted
}

export function formatCurrency(
  majorAmount: number,
  currency: CurrencyCode = 'INR',
  options?: { compact?: boolean; showDecimals?: boolean; showSign?: boolean }
): string {
  return formatCurrencyFromMinor(toMinorUnits(majorAmount), currency, options)
}

export function calculatePercentage(partMinor: number, totalMinor: number): number {
  if (totalMinor <= 0) return 0
  const pct = (partMinor / totalMinor) * 100
  return Math.min(100, Math.max(0, Math.round(pct * 10) / 10))
}

export function generateTransactionRef(dateStr?: string): string {
  const compactDate = (dateStr ?? new Date().toISOString().slice(0, 10)).replaceAll('-', '')
  const randomPart =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase()
  return `SW-${compactDate}-${randomPart}`
}
