import { useEffect, useState } from 'react'
import { ThemeProvider } from '@/contexts/ThemeContext'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { SavingsProvider, useSavings } from '@/contexts/SavingsContext'
import { AppShell, type NavTab } from '@/components/layout/AppShell'
import { ChallengeHubView } from '@/components/challenges/ChallengeHubView'
import { ChallengeDetailView } from '@/components/challenges/ChallengeDetailView'
import { CreateChallengeModal } from '@/components/challenges/CreateChallengeModal'
import { ContributionModal } from '@/components/challenges/ContributionModal'
import { AnalyticsView } from '@/components/analytics/AnalyticsView'
import { RemindersView } from '@/components/reminders/RemindersView'
import { CreatorView } from '@/components/creator/CreatorView'
import { PrivacyPolicyView } from '@/components/legal/PrivacyPolicyView'
import { AuthModal } from '@/components/auth/AuthModal'
import type { ChallengePreset } from '@/lib/savings-engine'
import type { CurrencyCode, SavingsContribution } from '@/types/savings'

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
    return 'hub'
  })
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [createPreset, setCreatePreset] = useState<ChallengePreset['id'] | 'custom'>('custom')
  const [authOpen, setAuthOpen] = useState(false)
  const { authError } = useAuth()

  useEffect(() => {
    if (authError) setAuthOpen(true)
  }, [authError])

  const [activeContribution, setActiveContribution] = useState<{
    challengeName: string
    currency: CurrencyCode
    contribution: SavingsContribution
  } | null>(null)

  const selectedChallengeData = selectedChallengeId
    ? items.find((i) => i.challenge.id === selectedChallengeId) ?? null
    : null

  const openCreateWithPreset = (presetId: ChallengePreset['id'] | 'custom' = 'custom') => {
    setCreatePreset(presetId)
    setCreateOpen(true)
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab)
        if (tab !== 'hub') setSelectedChallengeId(null)
      }}
      onOpenCreate={() => openCreateWithPreset('custom')}
      onOpenAuth={() => setAuthOpen(true)}
      onJumpToChallenge={(challengeId) => {
        setActiveTab('hub')
        setSelectedChallengeId(challengeId)
      }}
    >
      {error && (
        <div className="mb-5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {activeTab === 'hub' &&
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
            onOpenCreate={openCreateWithPreset}
            onQuickLogContribution={(_challengeId, challengeName, currency, contribution) =>
              setActiveContribution({ challengeName, currency, contribution })
            }
          />
        ))}

      {activeTab === 'analytics' && <AnalyticsView />}
      {activeTab === 'reminders' && <RemindersView />}
      {activeTab === 'creator' && (
        <CreatorView
          onBackToHub={() => setActiveTab('hub')}
          onOpenPrivacy={() => setActiveTab('privacy')}
        />
      )}
      {activeTab === 'privacy' && (
        <PrivacyPolicyView
          onBackToHub={() => setActiveTab('hub')}
          onOpenCreator={() => setActiveTab('creator')}
        />
      )}

      <CreateChallengeModal
        open={createOpen}
        initialPresetId={createPreset}
        onClose={() => setCreateOpen(false)}
        onCreate={async (input) => {
          const created = await handleCreateChallenge(input)
          setActiveTab('hub')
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
          <Workspace />
        </SavingsProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
