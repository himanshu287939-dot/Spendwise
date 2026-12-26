import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import type {
  ChallengeFrequency,
  ChallengeType,
  CreateChallengeInput,
  CurrencyCode,
} from '@/types/savings'
import {
  CHALLENGE_PRESETS,
  evaluateAffordability,
  generateSchedule,
  type ChallengePreset,
} from '@/lib/savings-engine'
import { formatCurrencyFromMinor } from '@/lib/currency'
import { formatReadableDate, getDefaultChallengeStartDate } from '@/lib/date-utils'

interface CreateChallengeModalProps {
  open: boolean
  initialPresetId?: ChallengePreset['id'] | 'custom'
  onClose: () => void
  onCreate: (input: CreateChallengeInput) => Promise<void>
}

export function CreateChallengeModal({
  open,
  initialPresetId = 'custom',
  onClose,
  onCreate,
}: CreateChallengeModalProps) {
  const [selectedPreset, setSelectedPreset] = useState<string>(initialPresetId)
  const [name, setName] = useState('My Savings Challenge')
  const [description, setDescription] = useState('')
  const [challengeType, setChallengeType] = useState<ChallengeType>('custom')
  const [frequency, setFrequency] = useState<ChallengeFrequency>('daily')
  const [isReverse, setIsReverse] = useState(false)
  const [startingAmount, setStartingAmount] = useState('10')
  const [incrementAmount, setIncrementAmount] = useState('5')
  const [duration, setDuration] = useState('30')
  const [currency, setCurrency] = useState<CurrencyCode>('INR')
  const [startDate, setStartDate] = useState(getDefaultChallengeStartDate())
  const [endDateOverride, setEndDateOverride] = useState('')
  const [targetAmount, setTargetAmount] = useState('')

  // Smart Affordability Check inputs
  const [monthlyIncome, setMonthlyIncome] = useState('60000')
  const [monthlyExpenses, setMonthlyExpenses] = useState('38000')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const applyPreset = (presetId: ChallengePreset['id'] | 'custom') => {
    setSelectedPreset(presetId)
    setError(null)
    setEndDateOverride('')
    setTargetAmount('')

    if (presetId === 'custom') {
      setName('Custom Savings Challenge')
      setDescription('')
      setChallengeType('custom')
      setFrequency('weekly')
      setIsReverse(false)
      setStartingAmount('100')
      setIncrementAmount('50')
      setDuration('26')
      return
    }

    const preset = CHALLENGE_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setName(preset.name)
    setDescription(preset.description)
    setChallengeType(preset.challengeType)
    setFrequency(preset.frequency)
    setIsReverse(preset.isReverse)
    setStartingAmount(String(preset.startingAmount))
    setIncrementAmount(String(preset.incrementAmount))
    setDuration(String(preset.duration))
  }

  useEffect(() => {
    if (open) {
      applyPreset(initialPresetId)
    }
  }, [open, initialPresetId])

  const numericStart = Number(startingAmount)
  const numericInc = Number(incrementAmount)
  const numericDuration = Math.floor(Number(duration))

  const preview = useMemo(() => {
    if (
      !Number.isFinite(numericStart) ||
      numericStart < 0 ||
      !Number.isFinite(numericInc) ||
      !Number.isInteger(numericDuration) ||
      numericDuration < 1 ||
      numericDuration > 1826
    ) {
      return null
    }
    try {
      return generateSchedule({
        startDate,
        frequency,
        duration: numericDuration,
        startingAmountMajor: numericStart,
        incrementAmountMajor: numericInc,
      })
    } catch {
      return null
    }
  }, [startDate, frequency, numericDuration, numericStart, numericInc])

  const affordability = useMemo(() => {
    if (!preview) return null
    try {
      return evaluateAffordability({
        startDate,
        frequency,
        duration: numericDuration,
        startingAmountMajor: numericStart,
        incrementAmountMajor: numericInc,
        monthlyIncomeMajor: Number(monthlyIncome) || 0,
        monthlyExpensesMajor: Number(monthlyExpenses) || 0,
      })
    } catch {
      return null
    }
  }, [
    preview,
    startDate,
    frequency,
    numericDuration,
    numericStart,
    numericInc,
    monthlyIncome,
    monthlyExpenses,
  ])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!preview) {
      setError('Please check your starting amount, increment, duration, and start date.')
      return
    }
    if (endDateOverride && endDateOverride < startDate) {
      setError('End date cannot be earlier than the start date.')
      return
    }

    setSubmitting(true)
    try {
      await onCreate({
        name: name.trim(),
        description: description.trim() || undefined,
        challengeType,
        frequency,
        isReverse: isReverse || numericInc < 0,
        startingAmount: numericStart,
        incrementAmount: numericInc,
        duration: numericDuration,
        currency,
        startDate,
        endDateOverride: endDateOverride || undefined,
        targetAmount: targetAmount ? Number(targetAmount) : null,
        colorAccent:
          frequency === 'daily' ? 'emerald' : frequency === 'weekly' ? 'teal' : 'amber',
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create challenge.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Savings Challenge"
      subtitle="Pick a proven template or design a custom plan with a live Smart Affordability Check."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Preset Selector Pills */}
        <div>
          <label className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            Challenge Template
          </label>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
            {CHALLENGE_PRESETS.map((preset) => {
              const active = selectedPreset === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-[var(--emerald)] bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-xs font-semibold leading-tight">{preset.shortTitle}</div>
                  <div className="text-[11px] font-mono-num opacity-80 mt-0.5">
                    ₹{preset.expectedTotal.toLocaleString('en-IN')}
                  </div>
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => applyPreset('custom')}
              className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                selectedPreset === 'custom'
                  ? 'border-[var(--emerald)] bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                  : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="text-xs font-semibold leading-tight">Custom</div>
              <div className="text-[11px] opacity-80 mt-0.5">Your rules</div>
            </button>
          </div>
        </div>

        {/* Name & Description */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Challenge Name</label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Emergency Fund Ladder"
              className="sw-input"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="sw-input"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>
        </div>

        {/* Parameters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Frequency</label>
            <select
              value={frequency}
              onChange={(e) => {
                const next = e.target.value as ChallengeFrequency
                setFrequency(next)
                if (selectedPreset === 'custom') setChallengeType('custom')
              }}
              className="sw-input"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Start Amount</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={startingAmount}
              onChange={(e) => setStartingAmount(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Increment / Step
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={incrementAmount}
              onChange={(e) => {
                setIncrementAmount(e.target.value)
                setIsReverse(Number(e.target.value) < 0)
              }}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Duration ({frequency === 'daily' ? 'days' : frequency === 'weekly' ? 'wks' : 'mos'})
            </label>
            <input
              type="number"
              min="1"
              max="1826"
              step="1"
              required
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
        </div>

        {/* Dates & Target */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Start Date</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              End Date <span className="text-[var(--ink-muted)]">(auto)</span>
            </label>
            <input
              type="date"
              value={endDateOverride || preview?.endDate || ''}
              onChange={(e) => setEndDateOverride(e.target.value)}
              className="sw-input font-mono-num"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Optional Target Override
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder={
                preview ? String(Math.round(preview.plannedTotalMinor / 100)) : 'Auto-calculated'
              }
              className="sw-input font-mono-num"
            />
          </div>
        </div>

        {/* Reverse toggle tip for weekly */}
        {frequency === 'weekly' && (
          <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] select-none cursor-pointer">
            <input
              type="checkbox"
              checked={isReverse || numericInc < 0}
              onChange={(e) => {
                const rev = e.target.checked
                setIsReverse(rev)
                if (rev && numericInc > 0) {
                  const finalAmt = Math.max(0, numericStart + (numericDuration - 1) * numericInc)
                  setStartingAmount(String(finalAmt))
                  setIncrementAmount(String(-numericInc))
                } else if (!rev && numericInc < 0) {
                  const lastAmt = Math.max(0, numericStart + (numericDuration - 1) * numericInc)
                  setStartingAmount(String(lastAmt))
                  setIncrementAmount(String(Math.abs(numericInc)))
                }
              }}
              className="accent-emerald-500 h-4 w-4 rounded"
            />
            Reverse challenge mode (start high and step down each week)
          </label>
        )}

        {/* Live Expected Summary */}
        {preview && (
          <div className="rounded-xl border border-[var(--emerald-border)] bg-[var(--emerald-soft)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-[var(--emerald-ink)]">
                  Auto-Calculated Planned Savings Total
                </div>
                <div className="text-2xl font-bold font-mono-num text-[var(--ink)] mt-0.5">
                  {formatCurrencyFromMinor(preview.plannedTotalMinor, currency)}
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-[var(--ink-secondary)]">
                <div>
                  <span className="text-[var(--ink-muted)] block">First Deposit</span>
                  <strong className="font-mono-num text-[var(--ink)]">
                    {formatCurrencyFromMinor(preview.items[0]?.expectedAmountMinor ?? 0, currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)] block">Peak Deposit</span>
                  <strong className="font-mono-num text-[var(--ink)]">
                    {formatCurrencyFromMinor(preview.peakAmountMinor, currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)] block">Ends On</span>
                  <strong className="text-[var(--ink)]">{formatReadableDate(preview.endDate)}</strong>
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
              Planned amounts never increase your actual savings balance until you confirm a real
              deposit.
            </p>
          </div>
        )}

        {/* Smart Affordability Check */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
              <Sparkles className="h-4 w-4 text-[var(--emerald)]" />
              Smart Affordability Check
            </div>
            {affordability && affordability.rating !== 'unset' && (
              <span
                className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                  affordability.rating === 'comfortable'
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border-[var(--emerald-border)]'
                    : affordability.rating === 'moderate'
                      ? 'bg-[var(--info-soft)] text-[var(--info)] border-sky-500/30'
                      : affordability.rating === 'stretched'
                        ? 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning-border)]'
                        : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger-border)]'
                }`}
              >
                {affordability.rating}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                Monthly Income ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(e.target.value)}
                className="sw-input py-1.5 text-xs font-mono-num bg-[var(--bg-elevated)]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                Monthly Fixed Expenses ({currency})
              </label>
              <input
                type="number"
                min="0"
                value={monthlyExpenses}
                onChange={(e) => setMonthlyExpenses(e.target.value)}
                className="sw-input py-1.5 text-xs font-mono-num bg-[var(--bg-elevated)]"
              />
            </div>
          </div>

          {affordability && affordability.rating !== 'unset' && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-3 space-y-2">
              <div className="flex items-start gap-2">
                {affordability.rating === 'comfortable' ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--emerald)] shrink-0 mt-0.5" />
                ) : affordability.rating === 'moderate' ? (
                  <AlertCircle className="h-4 w-4 text-[var(--info)] shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" />
                )}
                <div className="text-xs leading-relaxed">
                  <div className="font-semibold text-[var(--ink)]">{affordability.headline}</div>
                  <p className="text-[var(--ink-muted)] mt-0.5">{affordability.recommendation}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-[var(--ink-muted)] block">Avg / Month</span>
                  <strong className="font-mono-num text-[var(--ink)]">
                    {formatCurrencyFromMinor(affordability.monthlyAverageMinor, currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)] block">Peak Month</span>
                  <strong className="font-mono-num text-[var(--ink)]">
                    {formatCurrencyFromMinor(affordability.peakMonthMinor, currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--ink-muted)] block">% of Spare Budget</span>
                  <strong
                    className={`font-mono-num ${
                      affordability.peakBudgetSharePct > 60
                        ? 'text-[var(--warning)]'
                        : 'text-[var(--emerald)]'
                    }`}
                  >
                    {affordability.peakBudgetSharePct}%
                  </strong>
                </div>
              </div>

              {(affordability.rating === 'stretched' || affordability.rating === 'tight') && (
                <button
                  type="button"
                  onClick={() => {
                    setStartingAmount(String(affordability.suggestedStartMajor))
                    setIncrementAmount(String(affordability.suggestedIncrementMajor))
                    setSelectedPreset('custom')
                    setChallengeType('custom')
                  }}
                  className="text-xs font-semibold text-[var(--emerald)] hover:underline"
                >
                  Apply comfortable suggestion ({affordability.suggestedStartMajor} start,{' '}
                  {affordability.suggestedIncrementMajor} step)
                </button>
              )}
            </div>
          )}
        </div>

        {/* Optional Note */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--ink-secondary)]">
            Description <span className="text-[var(--ink-muted)]">(optional)</span>
          </label>
          <input
            type="text"
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why are you saving for this goal?"
            className="sw-input"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border)]">
          <button type="button" onClick={onClose} className="sw-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={submitting || !preview} className="sw-btn-primary">
            {submitting ? 'Creating Schedule...' : 'Launch Challenge'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
