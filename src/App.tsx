import { useEffect, useState } from 'react'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { SavingsProvider, useSavings } from '@/contexts/SavingsContext'
import { FinanceProvider } from '@/contexts/FinanceContext'
import { AppShell, type NavTab } from '@/components/layout/AppShell'
import { ExpenseDashboardView } from '@/components/finance/ExpenseDashboardView'
import { TransactionsView } from '@/components/finance/TransactionsView'
import { BudgetsAndRecurringView } from '@/components/finance/BudgetsAndRecurringView'
import { FinanceAnalyticsView } from '@/components/finance/FinanceAnalyticsView'
import { SettingsView } from '@/components/finance/SettingsView'
import { AddExpenseModal } from '@/components/finance/AddExpenseModal'
import { AddIncomeModal } from '@/components/finance/AddIncomeModal'
import { ReceiptScannerModal } from '@/components/finance/ReceiptScannerModal'
import { ChallengeHubView } from '@/components/challenges/ChallengeHubView'
import { ChallengeDetailView } from '@/components/challenges/ChallengeDetailView'
import { CreateChallengeModal } from '@/components/challenges/CreateChallengeModal'
import { ContributionModal } from '@/components/challenges/ContributionModal'
import { AnalyticsView as SavingsAnalyticsView } from '@/components/analytics/AnalyticsView'
import { RemindersView } from '@/components/reminders/RemindersView'
import { CreatorView } from '@/components/creator/CreatorView'
import { PrivacyPolicyView } from '@/components/legal/PrivacyPolicyView'
import { AuthModal } from '@/components/auth/AuthModal'
import type { ChallengePreset } from '@/lib/savings-engine'
import type { CurrencyCode, SavingsContribution } from '@/types/savings'
import type { ExpenseRecord, IncomeRecord } from '@/types/finance'

function Workspace() {
  const {
    items,
    todayISO,
    error,
    handleCreateChallenge,
    handleUpdateChallenge,
    handleDeleteChallenge,
    handleRestartChallenge,
    handleRecordContribution,
    handleClearContribution,
    handleBulkCatchUp,
  } = useSavings()

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/privacy') {
      return 'privacy'
    }
    return 'dashboard'
  })

  // Savings modals
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null)
  const [createChallengeOpen, setCreateChallengeOpen] = useState(false)
  const [createPreset, setCreatePreset] = useState<ChallengePreset['id'] | 'custom'>('custom')
  const [activeContribution, setActiveContribution] = useState<{
    challengeName: string
    currency: CurrencyCode
    contribution: SavingsContribution
  } | null>(null)

  // Personal Finance modals
  const [addExpenseOpen, setAddExpenseOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null)
  const [addIncomeOpen, setAddIncomeOpen] = useState(false)
  const [editingIncome, setEditingIncome] = useState<IncomeRecord | null>(null)
  const [scanReceiptOpen, setScanReceiptOpen] = useState(false)

  const [authOpen, setAuthOpen] = useState(false)
  const { authError } = useAuth()

  useEffect(() => {
    if (authError) setAuthOpen(true)
  }, [authError])

  const selectedChallengeData = selectedChallengeId
    ? items.find((i) => i.challenge.id === selectedChallengeId) ?? null
    : null

  const openCreateChallengeWithPreset = (
    presetId: ChallengePreset['id'] | 'custom' = 'custom'
  ) => {
    setCreatePreset(presetId)
    setCreateChallengeOpen(true)
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab)
        if (tab !== 'savings') setSelectedChallengeId(null)
      }}
      onOpenAddExpense={() => {
        setEditingExpense(null)
        setAddExpenseOpen(true)
      }}
      onOpenScanReceipt={() => setScanReceiptOpen(true)}
      onOpenCreateChallenge={() => openCreateChallengeWithPreset('custom')}
      onOpenAuth={() => setAuthOpen(true)}
      onJumpToChallenge={(challengeId) => {
        setActiveTab('savings')
        setSelectedChallengeId(challengeId)
      }}
    >
      {error && (
        <div className="mb-5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {activeTab === 'dashboard' && (
        <ExpenseDashboardView
          onOpenAddExpense={() => {
            setEditingExpense(null)
            setAddExpenseOpen(true)
          }}
          onOpenAddIncome={() => {
            setEditingIncome(null)
            setAddIncomeOpen(true)
          }}
          onOpenScanReceipt={() => setScanReceiptOpen(true)}
          onOpenTransactions={() => setActiveTab('transactions')}
          onOpenBudgets={() => setActiveTab('budgets')}
          onOpenSavings={() => setActiveTab('savings')}
        />
      )}

      {activeTab === 'transactions' && (
        <TransactionsView
          onOpenAddExpense={() => {
            setEditingExpense(null)
            setAddExpenseOpen(true)
          }}
          onOpenAddIncome={() => {
            setEditingIncome(null)
            setAddIncomeOpen(true)
          }}
          onOpenScanReceipt={() => setScanReceiptOpen(true)}
          onEditExpense={(exp) => {
            setEditingExpense(exp)
            setAddExpenseOpen(true)
          }}
          onEditIncome={(inc) => {
            setEditingIncome(inc)
            setAddIncomeOpen(true)
          }}
        />
      )}

      {activeTab === 'budgets' && <BudgetsAndRecurringView />}

      {activeTab === 'analytics' && <FinanceAnalyticsView />}

      {activeTab === 'savings' &&
        (selectedChallengeData ? (
          <ChallengeDetailView
            data={selectedChallengeData}
            todayISO={todayISO}
            onBack={() => setSelectedChallengeId(null)}
            onSelectContribution={(contribution) =>
              setActiveContribution({
                challengeName: selectedChallengeData.challenge.name,
                currency: selectedChallengeData.challenge.currency,
                contribution,
              })
            }
            onUpdateStatus={(status) =>
              handleUpdateChallenge(selectedChallengeData.challenge.id, { status })
            }
            onEditDetails={(name, targetAmount) =>
              handleUpdateChallenge(selectedChallengeData.challenge.id, { name, targetAmount })
            }
            onRestart={() => handleRestartChallenge(selectedChallengeData.challenge.id)}
            onDelete={() => handleDeleteChallenge(selectedChallengeData.challenge.id)}
            onBulkCatchUp={(ids, date, notes) => handleBulkCatchUp(ids, date, notes)}
          />
        ) : (
          <ChallengeHubView
            onOpenChallenge={(id) => setSelectedChallengeId(id)}
            onOpenCreate={openCreateChallengeWithPreset}
            onQuickLogContribution={(_challengeId, challengeName, currency, contribution) =>
              setActiveContribution({ challengeName, currency, contribution })
            }
          />
        ))}

      {activeTab === 'savings-analytics' && <SavingsAnalyticsView />}

      {activeTab === 'reminders' && <RemindersView />}

      {activeTab === 'settings' && <SettingsView onOpenAuth={() => setAuthOpen(true)} />}

      {activeTab === 'creator' && (
        <CreatorView
          onBackToHub={() => setActiveTab('dashboard')}
          onOpenPrivacy={() => setActiveTab('privacy')}
        />
      )}

      {activeTab === 'privacy' && (
        <PrivacyPolicyView
          onBackToHub={() => setActiveTab('dashboard')}
          onOpenCreator={() => setActiveTab('creator')}
        />
      )}

      {/* Personal Finance Modals */}
      <AddExpenseModal
        open={addExpenseOpen}
        editingExpense={editingExpense}
        onClose={() => {
          setAddExpenseOpen(false)
          setEditingExpense(null)
        }}
      />

      <AddIncomeModal
        open={addIncomeOpen}
        editingIncome={editingIncome}
        onClose={() => {
          setAddIncomeOpen(false)
          setEditingIncome(null)
        }}
      />

      <ReceiptScannerModal
        open={scanReceiptOpen}
        onClose={() => setScanReceiptOpen(false)}
      />

      {/* Savings Modals */}
      <CreateChallengeModal
        open={createChallengeOpen}
        initialPresetId={createPreset}
        onClose={() => setCreateChallengeOpen(false)}
        onCreate={async (input) => {
          const created = await handleCreateChallenge(input)
          setActiveTab('savings')
          setSelectedChallengeId(created.challenge.id)
        }}
      />

      <ContributionModal
        open={activeContribution !== null}
        contribution={activeContribution?.contribution ?? null}
        challengeName={activeContribution?.challengeName ?? ''}
        currency={activeContribution?.currency ?? 'INR'}
        onClose={() => setActiveContribution(null)}
        onSave={async (payload) => {
          await handleRecordContribution(payload)
        }}
        onClear={async (id) => {
          await handleClearContribution(id)
        }}
      />

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </AppShell>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SavingsProvider>
          <FinanceProvider>
            <Workspace />
          </FinanceProvider>
        </SavingsProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
