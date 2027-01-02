import { useState, type FormEvent } from 'react'
import { Download, Moon, Plus, Sun, Trash2, UserCheck } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useFinance } from '@/contexts/FinanceContext'
import { useTheme } from '@/contexts/ThemeContext'
import { toLocalISODate } from '@/lib/date-utils'
import { buildFinanceCsv } from '@/lib/finance-engine'
import { triggerCsvDownload } from '@/lib/savings-engine'
import type { CurrencyCode } from '@/types/savings'

interface SettingsViewProps {
  onOpenAuth: () => void
}

export function SettingsView({ onOpenAuth }: SettingsViewProps) {
  const { userDisplayName, userEmail, isCloudConnected } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const {
    categories,
    preferences,
    transactions,
    addCategory,
    removeCategory,
    updatePreferences,
    wipeAllFinanceData,
  } = useFinance()

  const [newCatName, setNewCatName] = useState('')
  const [newCatKind, setNewCatKind] = useState<'expense' | 'income'>('expense')
  const [newCatColor, setNewCatColor] = useState('#10b981')
  const [confirmWipe, setConfirmWipe] = useState(false)

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault()
    if (!newCatName.trim()) return
    await addCategory({
      name: newCatName.trim(),
      kind: newCatKind,
      icon: 'Tag',
      color: newCatColor,
    })
    setNewCatName('')
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ink)]">Settings &amp; Personalization</h1>
        <p className="text-sm text-[var(--ink-muted)]">
          Manage profile, currency, theme, budget alerts, custom categories, and data exports.
        </p>
      </div>

      {/* Profile & Account */}
      <section className="sw-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald)]">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--ink)]">
              {isCloudConnected ? userDisplayName || userEmail : 'Local Mode (Not Signed In)'}
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              {isCloudConnected
                ? 'Synced across devices via Supabase RLS'
                : 'Sign in with Google, Email, or Phone to sync across devices'}
            </div>
          </div>
        </div>
        <button type="button" onClick={onOpenAuth} className="sw-btn-secondary text-xs w-fit">
          {isCloudConnected ? 'Manage Account' : 'Sign In / Sync'}
        </button>
      </section>

      {/* Preferences */}
      <section className="sw-card p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--ink)]">Display &amp; Alert Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">
              Default Currency
            </label>
            <select
              value={preferences.defaultCurrency}
              onChange={(e) =>
                void updatePreferences({ defaultCurrency: e.target.value as CurrencyCode })
              }
              className="sw-input"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Date Format</label>
            <select
              value={preferences.dateFormat}
              onChange={(e) =>
                void updatePreferences({
                  dateFormat: e.target.value as 'DD MMM YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY',
                })
              }
              className="sw-input"
            >
              <option value="DD MMM YYYY">30 Dec 2026</option>
              <option value="YYYY-MM-DD">2026-12-30</option>
              <option value="MM/DD/YYYY">12/30/2026</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Theme</label>
            <button
              type="button"
              onClick={toggleTheme}
              className="sw-input flex items-center justify-between text-left"
            >
              <span className="capitalize">{theme} Mode</span>
              {theme === 'dark' ? (
                <Moon className="h-4 w-4 text-[var(--emerald)]" />
              ) : (
                <Sun className="h-4 w-4 text-[var(--warning)]" />
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)]">
          <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
            <div>
              <div className="font-semibold text-[var(--ink)]">Smart Budget Alerts</div>
              <div className="text-[var(--ink-muted)]">
                Notify when spending crosses 50%, 75%, 90%, or 100%
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.budgetAlertsEnabled}
              onChange={(e) =>
                void updatePreferences({ budgetAlertsEnabled: e.target.checked })
              }
              className="accent-emerald-500 h-4 w-4"
            />
          </label>

          <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
            <div>
              <div className="font-semibold text-[var(--ink)]">Auto-Post Recurring Rules</div>
              <div className="text-[var(--ink-muted)]">
                Automatically post due recurring bills &amp; income on load
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.recurringAutoPost}
              onChange={(e) =>
                void updatePreferences({ recurringAutoPost: e.target.checked })
              }
              className="accent-emerald-500 h-4 w-4"
            />
          </label>
        </div>
      </section>

      {/* Custom Categories */}
      <section className="sw-card p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--ink)]">Categories</h2>

        <form onSubmit={handleAddCategory} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            required
            maxLength={50}
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New custom category..."
            className="sw-input flex-1 min-w-[180px] py-2 text-xs"
          />
          <select
            value={newCatKind}
            onChange={(e) => setNewCatKind(e.target.value as 'expense' | 'income')}
            className="sw-input w-auto py-2 text-xs"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
          <input
            type="color"
            value={newCatColor}
            onChange={(e) => setNewCatColor(e.target.value)}
            aria-label="Category color"
            className="h-9 w-11 rounded-lg border border-[var(--border)] bg-transparent p-0.5 cursor-pointer"
          />
          <button type="submit" className="sw-btn-primary py-2 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 text-xs text-[var(--ink)]"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              <span>{cat.name}</span>
              <span className="text-[10px] text-[var(--ink-muted)] uppercase">{cat.kind}</span>
              {!cat.isDefault && (
                <button
                  type="button"
                  onClick={() => void removeCategory(cat.id)}
                  aria-label={`Remove ${cat.name}`}
                  className="text-[var(--danger)] hover:opacity-80"
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      </section>

      {/* Data Export & Deletion */}
      <section className="sw-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--ink)]">Data Portability &amp; Privacy</h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Download all recorded transactions as CSV or clear your expense/budget data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerCsvDownload(
                buildFinanceCsv(transactions),
                `spendwise-full-export-${toLocalISODate()}.csv`
              )
            }
            className="sw-btn-secondary py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export All CSV
          </button>
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs font-semibold text-[var(--danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Finance Data
          </button>
        </div>
      </section>

      <Modal
        open={confirmWipe}
        onClose={() => setConfirmWipe(false)}
        title="Delete All Expense & Budget Data?"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4 text-sm text-[var(--ink-secondary)]">
          <p>
            This permanently deletes your expenses, income, budgets, recurring rules, and uploaded
            receipts. Your <strong>Savings Challenges</strong> remain completely untouched.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmWipe(false)}
              className="sw-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setConfirmWipe(false)
                await wipeAllFinanceData()
              }}
              className="rounded-lg bg-red-600 hover:bg-red-500 px-4 py-2 text-sm font-semibold text-white"
            >
              Delete Everything
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
