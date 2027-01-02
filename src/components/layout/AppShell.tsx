import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  FileText,
  HardDrive,
  Info,
  LayoutDashboard,
  ListOrdered,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  UserCircle2,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react'
import { useTheme } from '@/contexts/ThemeContext'
import { useAuth } from '@/contexts/AuthContext'
import { useSavings } from '@/contexts/SavingsContext'
import { useFinance } from '@/contexts/FinanceContext'
import { isSupabaseConfigured } from '@/lib/supabase'
import { formatCurrencyFromMinor } from '@/lib/currency'
import { getEffectiveStatus } from '@/lib/savings-engine'

export type NavTab =
  | 'dashboard'
  | 'transactions'
  | 'budgets'
  | 'analytics'
  | 'savings'
  | 'savings-analytics'
  | 'reminders'
  | 'settings'
  | 'creator'
  | 'privacy'

interface AppShellProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  onOpenAddExpense: () => void
  onOpenScanReceipt: () => void
  onOpenCreateChallenge: () => void
  onOpenAuth: () => void
  onJumpToChallenge: (challengeId: string) => void
  children: ReactNode
}

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Expense Dashboard',
  transactions: 'Transaction History',
  budgets: 'Budgets & Recurring',
  analytics: 'Financial Analytics',
  savings: 'Savings Challenges',
  'savings-analytics': 'Savings Analytics',
  reminders: 'Savings Reminders',
  settings: 'Settings & Preferences',
  creator: 'Creator · Himanshu',
  privacy: 'Privacy Policy',
}

export function AppShell({
  activeTab,
  onSelectTab,
  onOpenAddExpense,
  onOpenScanReceipt,
  onOpenCreateChallenge,
  onOpenAuth,
  onJumpToChallenge,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme()
  const { isCloudConnected, userEmail, userDisplayName, userAvatarUrl, signOut } = useAuth()
  const {
    items: savingsItems,
    summary: savingsSummary,
    todayISO,
    syncStatus,
    realtimeConnected,
    refresh,
    toasts,
    dismissToast,
  } = useSavings()
  const { notifications, overview, preferences, markNotificationsRead } = useFinance()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)

  const unreadFinanceAlerts = notifications.filter((n) => !n.isRead)

  const savingsAlerts = savingsItems
    .filter((i) => i.challenge.status === 'active')
    .flatMap(({ challenge, contributions }) =>
      contributions
        .filter((c) => {
          const eff = getEffectiveStatus(c, todayISO)
          return eff === 'missed' || (eff === 'pending' && c.dueDate === todayISO)
        })
        .slice(0, 2)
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
    .slice(0, 5)

  const totalAlertCount = unreadFinanceAlerts.length + savingsAlerts.length

  const primaryNav: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'transactions', label: 'Transactions', icon: ListOrdered },
    { id: 'budgets', label: 'Budgets & Recurring', icon: Wallet },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ]

  const secondaryNav: Array<{
    id: NavTab
    label: string
    icon: typeof PiggyBank
    badge?: string
  }> = [
    {
      id: 'savings',
      label: 'Savings Hub',
      icon: PiggyBank,
      badge:
        savingsSummary.activeChallengesCount > 0
          ? String(savingsSummary.activeChallengesCount)
          : undefined,
    },
    { id: 'savings-analytics', label: 'Savings Reports', icon: TrendingUp },
    {
      id: 'reminders',
      label: 'Reminders',
      icon: Bell,
      badge:
        savingsSummary.missedContributionsCount > 0
          ? String(savingsSummary.missedContributionsCount)
          : undefined,
    },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'creator', label: 'Creator', icon: Sparkles },
    { id: 'privacy', label: 'Privacy Policy', icon: FileText },
  ]

  const renderSidebar = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div className="overflow-y-auto">
        {/* Brand */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b1324] border border-emerald-500/30 shadow-xs">
              <TrendingUp className="h-5 w-5 text-emerald-400" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-base font-bold tracking-tight text-[var(--ink)] leading-none">
                  Spend<span className="text-[var(--emerald)]">Wise</span>
                </div>
                <div className="text-[10px] font-medium text-[var(--ink-muted)] mt-0.5 truncate">
                  Every Rupee, Under Control
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="hidden lg:inline-flex rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            type="button"
            className="lg:hidden rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Primary Finance Nav */}
        <nav className="px-2.5 py-3 space-y-1" aria-label="Expense management navigation">
          {!collapsed && (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Finance
            </div>
          )}
          {primaryNav.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  onSelectTab(item.id)
                  setMobileMenuOpen(false)
                }}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                } rounded-xl py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border border-[var(--emerald-border)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            )
          })}
        </nav>

        {/* Quick Entry Actions */}
        {!collapsed && (
          <div className="px-3 pb-3 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onOpenAddExpense()
                setMobileMenuOpen(false)
              }}
              className="sw-btn-primary py-2 px-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Expense
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenScanReceipt()
                setMobileMenuOpen(false)
              }}
              className="sw-btn-secondary py-2 px-2 text-xs"
            >
              <Receipt className="h-3.5 w-3.5 text-[var(--emerald)]" /> Scan
            </button>
          </div>
        )}

        {/* Savings & Account Nav */}
        <nav className="px-2.5 py-2 border-t border-[var(--border)] space-y-1" aria-label="Savings and account navigation">
          {!collapsed && (
            <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Savings &amp; More
            </div>
          )}
          {secondaryNav.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  onSelectTab(item.id)
                  setMobileMenuOpen(false)
                }}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'justify-between px-3'
                } gap-2 rounded-xl py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald-ink)] border border-[var(--emerald-border)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge && (
                  <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold font-mono-num bg-[var(--bg-elevated)] text-[var(--ink-muted)] border border-[var(--border)]">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom Account & Sync Card */}
      <div className="p-3 border-t border-[var(--border)] space-y-2.5">
        {!collapsed && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ink)]">
              <span className="flex items-center gap-1.5">
                {syncStatus === 'offline' ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5 text-[var(--warning)]" /> Offline
                  </>
                ) : syncStatus === 'error' ? (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-[var(--danger)]" /> Sync Failed
                  </>
                ) : syncStatus === 'syncing' || syncStatus === 'connecting' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 text-[var(--info)] animate-spin" /> Syncing...
                  </>
                ) : isCloudConnected ? (
                  <>
                    <Cloud className="h-3.5 w-3.5 text-[var(--emerald)]" />
                    {realtimeConnected ? 'Synced · Live' : 'Cloud Connected'}
                  </>
                ) : isSupabaseConfigured ? (
                  <>
                    <Cloud className="h-3.5 w-3.5 text-[var(--info)]" /> Cloud Ready
                  </>
                ) : (
                  <>
                    <HardDrive className="h-3.5 w-3.5 text-[var(--warning)]" /> Local Mode
                  </>
                )}
              </span>
              {isCloudConnected && (
                <button
                  type="button"
                  onClick={() => void refresh({ silent: true })}
                  aria-label="Sync now"
                  className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--emerald)]"
                >
                  <RefreshCw className={`h-3 w-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-[var(--ink-muted)] truncate">
              {isCloudConnected
                ? userDisplayName || userEmail
                : 'Sign in with Google, Email, or Phone'}
            </p>
            <div className="mt-2">
              {isCloudConnected ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--danger)]"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--emerald-ink)]"
                >
                  <LogIn className="h-3.5 w-3.5" /> Sign In / Sync
                </button>
              )}
            </div>
          </div>
        )}

        {!collapsed && (
          <div className="flex items-center gap-1.5 px-1 text-[10px] text-[var(--ink-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--emerald)] shrink-0" />
            <span>RLS protected · Verified accounting</span>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--ink)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border)] bg-[var(--bg-elevated)] z-30 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-18' : 'lg:w-64'
        }`}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[var(--bg-elevated)] border-r border-[var(--border)] shadow-2xl">
            {renderSidebar(false)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-18' : 'lg:pl-64'
        }`}
      >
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
            <div className="text-sm sm:text-base font-semibold text-[var(--ink)] truncate">
              {TAB_TITLES[activeTab]}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Balance Pill */}
            <div className="hidden md:flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1 text-xs">
              <span className="text-[var(--ink-muted)]">Month Spend</span>
              <span className="font-mono-num font-semibold text-[var(--ink)]">
                {formatCurrencyFromMinor(
                  overview.monthExpenseMinor,
                  preferences.defaultCurrency
                )}
              </span>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((v) => !v)}
                aria-label="Notifications"
                className="relative rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-2 text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              >
                <Bell className="h-4 w-4" />
                {totalAlertCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white">
                    {totalAlertCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setAlertsOpen(false)} />
                  <div className="absolute right-0 mt-2 z-40 w-80 max-w-[90vw] rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                        Notification Centre
                      </span>
                      {unreadFinanceAlerts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void markNotificationsRead()}
                          className="text-xs font-medium text-[var(--emerald)] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border)]">
                      {totalAlertCount === 0 ? (
                        <div className="p-5 text-center text-xs text-[var(--ink-muted)]">
                          No unread budget alerts or due savings deposits.
                        </div>
                      ) : (
                        <>
                          {unreadFinanceAlerts.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false)
                                onSelectTab('budgets')
                              }}
                              className="w-full text-left px-4 py-3 hover:bg-[var(--bg-subtle)]"
                            >
                              <div className="text-xs font-semibold text-[var(--ink)]">
                                {n.title}
                              </div>
                              <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                                {n.message}
                              </div>
                            </button>
                          ))}
                          {savingsAlerts.map((alert) => (
                            <button
                              key={alert.id}
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false)
                                onJumpToChallenge(alert.challengeId)
                              }}
                              className="w-full text-left px-4 py-3 hover:bg-[var(--bg-subtle)]"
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
                                  {alert.isMissed ? 'Missed' : 'Due'}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                                <span>{alert.periodLabel}</span>
                                <span className="font-mono-num font-medium text-[var(--ink)]">
                                  {formatCurrencyFromMinor(alert.amountMinor, alert.currency)}
                                </span>
                              </div>
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-2 text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={
                activeTab === 'savings' ? onOpenCreateChallenge : onOpenScanReceipt
              }
              className="hidden sm:inline-flex sw-btn-secondary py-2 px-3 text-xs"
            >
              <Receipt className="h-3.5 w-3.5 text-[var(--emerald)]" />
              {activeTab === 'savings' ? 'New Challenge' : 'Upload Receipt'}
            </button>

            <button
              type="button"
              onClick={
                activeTab === 'savings' ? onOpenCreateChallenge : onOpenAddExpense
              }
              className="hidden sm:inline-flex sw-btn-primary py-2 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              {activeTab === 'savings' ? 'Challenge' : 'Add Expense'}
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-3.5 py-5 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--bg-elevated)]/95 backdrop-blur-lg safe-pb"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium ${
              activeTab === 'dashboard' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('transactions')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium ${
              activeTab === 'transactions' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <ListOrdered className="h-5 w-5" />
            <span>History</span>
          </button>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={onOpenScanReceipt}
              aria-label="Upload or scan receipt"
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--emerald)] text-slate-950 shadow-lg shadow-emerald-500/25 active:scale-95 transition-transform"
            >
              <Receipt className="h-5 w-5 stroke-[2.2]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('savings')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium ${
              activeTab === 'savings' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <PiggyBank className="h-5 w-5" />
            <span>Savings</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium ${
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
