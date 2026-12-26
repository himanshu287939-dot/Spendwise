import { useState } from 'react'
import { AlertTriangle, Bell, Calendar, CalendarDays, Layers, Send } from 'lucide-react'
import { useSavings } from '@/contexts/SavingsContext'
import type { ReminderChannel, ReminderType, SavingsReminder } from '@/types/savings'

const REMINDER_META: Record<
  ReminderType,
  { title: string; description: string; icon: typeof Bell }
> = {
  daily: {
    title: 'Daily Contribution Reminders',
    description: 'Gentle nudge for your 365-Day Increasing or custom daily challenges.',
    icon: CalendarDays,
  },
  weekly: {
    title: 'Weekly Contribution Reminders',
    description: 'Stay on rhythm with your 52-Week or Reverse Weekly savings deposit.',
    icon: Calendar,
  },
  monthly: {
    title: 'Monthly Contribution Reminders',
    description: 'Plan ahead before each step up in your 12-Month Savings Ladder.',
    icon: Layers,
  },
  missed: {
    title: 'Missed Contribution Notifications',
    description: 'Get notified when a due date passes so you can catch up without stress.',
    icon: AlertTriangle,
  },
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function RemindersView() {
  const { reminders, summary, handleSaveReminder, notify } = useSavings()
  const [busyType, setBusyType] = useState<ReminderType | null>(null)
  const [browserPermission, setBrowserPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  )

  const save = async (reminder: SavingsReminder, patch: Partial<SavingsReminder>) => {
    setBusyType(reminder.reminderType)
    try {
      await handleSaveReminder({
        reminderType: reminder.reminderType,
        enabled: patch.enabled ?? reminder.enabled,
        reminderTime: patch.reminderTime ?? reminder.reminderTime,
        dayOfWeek: patch.dayOfWeek !== undefined ? patch.dayOfWeek : reminder.dayOfWeek,
        dayOfMonth: patch.dayOfMonth !== undefined ? patch.dayOfMonth : reminder.dayOfMonth,
        channel: patch.channel ?? reminder.channel,
        lastNotifiedAt: patch.lastNotifiedAt ?? reminder.lastNotifiedAt,
      })
    } finally {
      setBusyType(null)
    }
  }

  const requestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') {
      notify('Browser notifications are not supported in this browser.', 'error')
      return
    }
    const perm = await Notification.requestPermission()
    setBrowserPermission(perm)
    if (perm === 'granted') {
      new Notification('SpendWise Savings Hub', {
        body: 'Notifications enabled! We will remind you calmly when a deposit is due.',
      })
      notify('Browser notifications enabled!')
    } else {
      notify('Notification permission was not granted.', 'info')
    }
  }

  const ordered = (['daily', 'weekly', 'monthly', 'missed'] as ReminderType[])
    .map((type) => reminders.find((r) => r.reminderType === type))
    .filter((r): r is SavingsReminder => Boolean(r))

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)]">Reminders & Notifications</h1>
          <p className="text-sm text-[var(--ink-muted)] mt-0.5">
            Configure daily, weekly, monthly, and missed-deposit reminders tailored to your routine.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void requestBrowserPermission()}
          className="sw-btn-secondary text-xs w-fit"
        >
          <Send className="h-3.5 w-3.5" />
          {browserPermission === 'granted'
            ? 'Send Test Notification'
            : browserPermission === 'unsupported'
              ? 'Browser Alerts Unavailable'
              : 'Enable Browser Alerts'}
        </button>
      </div>

      {/* Current Missed Summary */}
      <div className="sw-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald)]">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              {summary.missedContributionsCount === 0
                ? 'You are completely on track'
                : `${summary.missedContributionsCount} past-due contribution${summary.missedContributionsCount === 1 ? '' : 's'} detected`}
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Reminder preferences persist to your Supabase account (`savings_reminders` table) or
              local storage in Demo Mode.
            </p>
          </div>
        </div>
        <span className="text-xs font-mono-num text-[var(--ink-muted)] shrink-0">
          Browser: <strong className="capitalize text-[var(--ink)]">{browserPermission}</strong>
        </span>
      </div>

      {/* Reminder Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {ordered.map((rem) => {
          const meta = REMINDER_META[rem.reminderType]
          const Icon = meta.icon
          const saving = busyType === rem.reminderType

          return (
            <div key={rem.id} className="sw-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                      rem.enabled
                        ? 'bg-[var(--emerald-soft)] border-[var(--emerald-border)] text-[var(--emerald)]'
                        : 'bg-[var(--bg-subtle)] border-[var(--border)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--ink)]">{meta.title}</h3>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5">{meta.description}</p>
                  </div>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={rem.enabled}
                  disabled={saving}
                  onClick={() => void save(rem, { enabled: !rem.enabled })}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                    rem.enabled ? 'bg-[var(--emerald)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      rem.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div
                className={`grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--border)] ${
                  rem.enabled ? '' : 'opacity-50 pointer-events-none'
                }`}
              >
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--ink-muted)]">Time</label>
                  <input
                    type="time"
                    value={rem.reminderTime}
                    onChange={(e) => void save(rem, { reminderTime: e.target.value })}
                    className="sw-input py-1.5 text-xs font-mono-num"
                  />
                </div>

                {rem.reminderType === 'weekly' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--ink-muted)]">Day</label>
                    <select
                      value={rem.dayOfWeek ?? 0}
                      onChange={(e) => void save(rem, { dayOfWeek: Number(e.target.value) })}
                      className="sw-input py-1.5 text-xs"
                    >
                      {WEEKDAYS.map((day, idx) => (
                        <option key={day} value={idx}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {rem.reminderType === 'monthly' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--ink-muted)]">
                      Day of Month
                    </label>
                    <select
                      value={rem.dayOfMonth ?? 1}
                      onChange={(e) => void save(rem, { dayOfMonth: Number(e.target.value) })}
                      className="sw-input py-1.5 text-xs font-mono-num"
                    >
                      {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--ink-muted)]">Channel</label>
                  <select
                    value={rem.channel}
                    onChange={(e) =>
                      void save(rem, { channel: e.target.value as ReminderChannel })
                    }
                    className="sw-input py-1.5 text-xs"
                  >
                    <option value="in_app">In-App</option>
                    <option value="browser">Browser</option>
                    <option value="both">Both</option>
                  </select>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
