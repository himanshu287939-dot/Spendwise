import { useState, type ReactNode } from 'react'
import {
  BarChart3,
  Bell,
  Cloud,
  HardDrive,
  Menu,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Target,
  TrendingUp,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  LogOut,
  LogIn,
  UserCircle2,
  RefreshCw,
  WifiOff,
  Sparkles,
  FileText,
} from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'
import { useAuth } from '@/contexts/AuthContext'
import { useSavings } from '@/contexts/SavingsContext'
import { isSupabaseConfigured } from '@/lib/supabase'
import { formatCurrencyFromMinor } from '@/lib/currency'
import { getEffectiveStatus } from '@/lib/savings-engine'

export type NavTab = 'hub' | 'analytics' | 'reminders' | 'creator' | 'privacy'

interface AppShellProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  onOpenCreate: () => void
  onOpenAuth: () => void
  onJumpToChallenge: (challengeId: string) => void
  children: ReactNode
}

export function AppShell({
  activeTab,
  onSelectTab,
  onOpenCreate,
  onOpenAuth,
  onJumpToChallenge,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme()
  const { isCloudConnected, userEmail, userDisplayName, userAvatarUrl, signOut } = useAuth()
  const {
    items,
    summary,
    todayISO,
    syncStatus,
    realtimeConnected,
    refresh,
    toasts,
    dismissToast,
  } = useSavings()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)

  // Build live in-app notifications from missed + today's due contributions
  const notificationItems = items
    .filter((i) => i.challenge.status === 'active')
    .flatMap(({ challenge, contributions }) =>
      contributions
        .filter((c) => {
          const eff = getEffectiveStatus(c, todayISO)
          return eff === 'missed' || (eff === 'pending' && c.dueDate === todayISO)
        })
        .slice(0, 3)
        .map((c) => ({
          id: c.id,
          challengeId: challenge.id,
          challengeName: challenge.name,
          periodLabel: c.periodLabel,
          dueDate: c.dueDate,
          amountMinor: c.expectedAmountMinor,
          currency: challenge.currency,
          isMissed: getEffectiveStatus(c, todayISO) === 'missed',
        }))
    )
    .slice(0, 8)

  const navItems: { id: NavTab; label: string; icon: typeof Target; badge?: string }[] = [
    {
      id: 'hub',
      label: 'Savings Challenges',
      icon: Target,
      badge: summary.activeChallengesCount > 0 ? String(summary.activeChallengesCount) : undefined,
    },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    {
      id: 'reminders',
      label: 'Reminders',
      icon: Bell,
      badge: summary.missedContributionsCount > 0 ? String(summary.missedContributionsCount) : undefined,
    },
    { id: 'creator', label: 'Creator', icon: Sparkles },
    { id: 'privacy', label: 'Privacy Policy', icon: FileText },
  ]

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between px-5 py-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0b1324] border border-emerald-500/30 shadow-xs">
              <TrendingUp className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-[var(--ink)] leading-none">
                Spend<span className="text-[var(--emerald)]">Wise</span>
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-muted)] mt-0.5">
                Savings Challenge Hub
              </div>
            </div>
          </div>
          <button
            type="button"
            className="lg:hidden rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="px-3 py-4 space-y-1" aria-label="Main navigation">
          <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Savings Hub
          </div>
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id)
                  setMobileMenuOpen(false)
                }}
                className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border border-[var(--emerald-border)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'}`} />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold font-mono-num ${
                      item.id === 'reminders'
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-muted)] border border-[var(--border)]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Quick CTA */}
        <div className="px-4 pt-2">
          <button
            type="button"
            onClick={() => {
              onOpenCreate()
              setMobileMenuOpen(false)
            }}
            className="sw-btn-primary w-full"
          >
            <Plus className="h-4 w-4" />
            New Challenge
          </button>
        </div>
      </div>

      {/* Bottom account & storage card */}
      <div className="p-4 border-t border-[var(--border)] space-y-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink)]">
            <span className="flex items-center gap-2">
              {syncStatus === 'offline' ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-[var(--warning)]" />
                  Offline
                </>
              ) : syncStatus === 'error' ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--danger)]" />
                  Sync Failed
                </>
              ) : syncStatus === 'syncing' || syncStatus === 'connecting' ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 text-[var(--info)] animate-spin" />
                  Syncing...
                </>
              ) : isCloudConnected ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[var(--emerald)]" />
                  {realtimeConnected ? 'Synced · Live' : 'Cloud Connected'}
                </>
              ) : isSupabaseConfigured ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[var(--info)]" />
                  Cloud Ready
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-[var(--warning)]" />
                  Local Mode
                </>
              )}
            </span>
            {isCloudConnected && (
              <button
                type="button"
                onClick={() => void refresh({ silent: true })}
                title="Sync now"
                aria-label="Sync now"
                className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--emerald)] transition-colors"
              >
                <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-muted)] truncate">
            {isCloudConnected
              ? (userDisplayName || userEmail)
              : isSupabaseConfigured
                ? 'Sign in with Google, phone, or email to save your plans to the cloud.'
                : 'All challenges persist locally. Connect Supabase in .env.local for multi-device cloud sync.'}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            {isCloudConnected ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--danger)] transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--emerald-ink)] hover:opacity-90 transition-opacity"
              >
                <LogIn className="h-3.5 w-3.5" />
                {isSupabaseConfigured ? 'Sign In / Create Account' : 'Account / Sync'}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-1 text-[11px] text-[var(--ink-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--emerald)] shrink-0" />
          <span>RLS-ready · Verified deposit accounting</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--ink)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border)] bg-[var(--bg-elevated)] z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--bg-elevated)] border-r border-[var(--border)] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 safe-pt flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-4 border-b border-[var(--border)] bg-[var(--bg-elevated)]/92 backdrop-blur-md px-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-semibold text-[var(--ink)] truncate">
                {activeTab === 'hub' && 'Savings Challenges'}
                {activeTab === 'analytics' && 'Analytics & Reports'}
                {activeTab === 'reminders' && 'Reminders & Alerts'}
                {activeTab === 'creator' && 'Creator · Himanshu'}
                {activeTab === 'privacy' && 'Privacy Policy'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Compact Account Button on mobile */}
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label={isCloudConnected ? 'Account' : 'Sign in'}
              className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)]"
            >
              {isCloudConnected && userAvatarUrl ? (
                <img
                  src={userAvatarUrl}
                  alt=""
                  className="h-4 w-4 rounded-full object-cover"
                />
              ) : (
                <UserCircle2 className={`h-4 w-4 ${isCloudConnected ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'}`} />
              )}
              <span className="hidden xs:inline">{isCloudConnected ? 'Account' : 'Sign in'}</span>
            </button>

            {isCloudConnected && (
              <button
                type="button"
                onClick={() => void refresh({ silent: true })}
                title={
                  syncStatus === 'synced'
                    ? realtimeConnected
                      ? 'Synced live across devices — click to refresh'
                      : 'Synced — click to refresh'
                    : syncStatus === 'syncing'
                      ? 'Syncing with Supabase...'
                      : syncStatus === 'offline'
                        ? 'Offline'
                        : syncStatus === 'error'
                          ? 'Sync failed — click to retry'
                          : 'Cloud connected'
                }
                aria-label="Cloud sync status"
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  syncStatus === 'synced'
                    ? 'border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                    : syncStatus === 'error'
                      ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
                      : syncStatus === 'offline'
                        ? 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]'
                        : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>
                  {syncStatus === 'synced' && (realtimeConnected ? 'Synced' : 'Cloud Saved')}
                  {syncStatus === 'syncing' && 'Syncing...'}
                  {syncStatus === 'connecting' && 'Connecting...'}
                  {syncStatus === 'offline' && 'Offline'}
                  {syncStatus === 'error' && 'Sync Failed'}
                </span>
              </button>
            )}

            <div className="hidden sm:flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 text-xs">
              <span className="text-[var(--ink-muted)]">Actual Saved</span>
              <span className="font-mono-num font-semibold text-[var(--emerald)]">
                {formatCurrencyFromMinor(summary.totalActualSavedMinor, 'INR')}
              </span>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                aria-label="Notifications"
                className="relative rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-2 text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
              >
                <Bell className="h-4 w-4" />
                {notificationItems.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white">
                    {notificationItems.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAlertsOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 z-40 w-80 max-w-[90vw] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                        Due & Missed Contributions
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false)
                          onSelectTab('reminders')
                        }}
                        className="text-xs font-medium text-[var(--emerald)] hover:underline"
                      >
                        Settings
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border)]">
                      {notificationItems.length === 0 ? (
                        <div className="p-5 text-center text-sm text-[var(--ink-muted)]">
                          All caught up! No overdue contributions right now.
                        </div>
                      ) : (
                        notificationItems.map((alert) => (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => {
                              setAlertsOpen(false)
                              onJumpToChallenge(alert.challengeId)
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-[var(--bg-subtle)] transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--ink)] truncate">
                                {alert.challengeName}
                              </span>
                              <span
                                className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                                  alert.isMissed
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                    : 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)]'
                                }`}
                              >
                                {alert.isMissed ? 'Missed' : 'Due Today'}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                              <span>
                                {alert.periodLabel} · {alert.dueDate}
                              </span>
                              <span className="font-mono-num font-medium text-[var(--ink)]">
                                {formatCurrencyFromMinor(alert.amountMinor, alert.currency)}
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-2 text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenCreate}
              className="hidden sm:inline-flex sw-btn-primary py-2 px-3.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Challenge
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-3.5 py-5 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--bg-elevated)]/95 backdrop-blur-lg safe-pb"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <button
            type="button"
            onClick={() => onSelectTab('hub')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors ${
              activeTab === 'hub' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <Target className="h-5 w-5" />
            <span>Hub</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('analytics')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors ${
              activeTab === 'analytics' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span>Analytics</span>
          </button>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={onOpenCreate}
              aria-label="Create new challenge"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--emerald)] text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-95 transition-transform"
            >
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('reminders')}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors ${
              activeTab === 'reminders' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <Bell className="h-5 w-5" />
            <span>Alerts</span>
            {summary.missedContributionsCount > 0 && (
              <span className="absolute top-1 right-4 h-2 w-2 rounded-full bg-[var(--danger)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium transition-colors ${
              isCloudConnected ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            {isCloudConnected && userAvatarUrl ? (
              <img
                src={userAvatarUrl}
                alt=""
                className="h-5 w-5 rounded-full object-cover border border-[var(--emerald-border)]"
              />
            ) : (
              <UserCircle2 className="h-5 w-5" />
            )}
            <span>{isCloudConnected ? 'Account' : 'Sign In'}</span>
          </button>
        </div>
      </nav>

      {/* Toast Stack */}
      <div className="fixed bottom-20 lg:bottom-4 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 shadow-xl animate-modal-in"
          >
            {toast.kind === 'success' && (
              <CheckCircle2 className="h-4 w-4 text-[var(--emerald)] shrink-0 mt-0.5" />
            )}
            {toast.kind === 'error' && (
              <AlertTriangle className="h-4 w-4 text-[var(--danger)] shrink-0 mt-0.5" />
            )}
            {toast.kind === 'info' && (
              <Info className="h-4 w-4 text-[var(--info)] shrink-0 mt-0.5" />
            )}
            <p className="text-xs font-medium text-[var(--ink)] flex-1 leading-relaxed">
              {toast.text}
            </p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
