import { useEffect, useState, type FormEvent } from 'react'
import {
  Cloud,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  ArrowLeft,
  LogOut,
  UploadCloud,
  AlertCircle,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useSavings } from '@/contexts/SavingsContext'
import {
  isSupabaseConfigured,
  supabaseConfigError,
  supabaseHost,
} from '@/lib/supabase'
import { formatCurrencyFromMinor } from '@/lib/currency'

interface AuthModalProps {
  open: boolean
  onClose: () => void
}

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'AE +971' },
  { code: '+65', label: 'SG +65' },
  { code: '+61', label: 'AU +61' },
]

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    signIn,
    signUp,
    signInWithGoogle,
    sendPhoneOtp,
    verifyPhoneOtp,
    signOut,
    isCloudConnected,
    userDisplayName,
    userEmail,
    userPhone,
    userAvatarUrl,
    authError,
    clearAuthError,
    authProviders,
  } = useAuth()

  const { localDataSummary, handleImportLocalToCloud, syncStatus, lastSyncedAt } = useSavings()

  const [method, setMethod] = useState<'phone' | 'email'>('email')
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Phone OTP states with resend cooldown
  const [countryCode, setCountryCode] = useState('+91')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [migrating, setMigrating] = useState(false)
  const [migrationNote, setMigrationNote] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(() => setResendCooldown((v) => v - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  useEffect(() => {
    if (authError && open) {
      setError(authError)
    }
  }, [authError, open])

  const formatPhoneE164 = () => {
    const digits = phoneNumber.replace(/\D/g, '')
    if (phoneNumber.trim().startsWith('+')) {
      return `+${digits}`
    }
    return `${countryCode}${digits}`
  }

  const handleGoogleSignIn = async () => {
    setError(null)
    clearAuthError()
    setMessage(null)
    setGoogleBusy(true)
    try {
      const res = await signInWithGoogle()
      if (res.error) {
        const lower = res.error.toLowerCase()
        setError(
          lower.includes('missing oauth secret') || lower.includes('unsupported provider')
            ? 'Google OAuth Client ID/Secret is missing in Supabase Dashboard (Authentication → Providers → Google).'
            : res.error
        )
      }
    } finally {
      setGoogleBusy(false)
    }
  }

  const sendOtpNow = async () => {
    setError(null)
    clearAuthError()
    setMessage(null)
    const e164 = formatPhoneE164()
    if (e164.replace(/\D/g, '').length < 8) {
      setError('Please enter a valid mobile number with area code.')
      return
    }
    setBusy(true)
    try {
      const res = await sendPhoneOtp(e164)
      if (res.error) {
        const lower = res.error.toLowerCase()
        if (lower.includes('phone') && (lower.includes('disabled') || lower.includes('provider'))) {
          setError(
            'SMS OTP is currently disabled in Supabase. Enable Authentication → Providers → Phone and configure Twilio / MessageBird / Vonage.'
          )
        } else {
          setError(res.error)
        }
      } else {
        setOtpSent(true)
        setResendCooldown(60)
        setMessage(`Verification code sent to ${e164}.`)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault()
    await sendOtpNow()
  }

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    if (otpCode.trim().length < 4) {
      setError('Enter the verification code sent to your phone.')
      return
    }
    setBusy(true)
    try {
      const res = await verifyPhoneOtp(formatPhoneE164(), otpCode)
      if (res.error) {
        setError(res.error)
      } else {
        setOtpSent(false)
        setOtpCode('')
        onClose()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    clearAuthError()
    setMessage(null)
    setBusy(true)
    try {
      if (emailMode === 'signin') {
        const res = await signIn(email.trim(), password)
        if (res.error) setError(res.error)
        else onClose()
      } else {
        const res = await signUp(email.trim(), password)
        if (res.error) setError(res.error)
        else if (res.needsConfirm) {
          setMessage('Account created! Check your email inbox to confirm before signing in.')
        } else {
          onClose()
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const handleMigrate = async () => {
    setMigrating(true)
    setMigrationNote(null)
    setError(null)
    try {
      const report = await handleImportLocalToCloud()
      setMigrationNote(
        `Imported ${report.challengesImported} challenge(s) and ${report.depositsImported} deposit(s)` +
          (report.challengesSkipped > 0
            ? ` (${report.challengesSkipped} duplicate(s) skipped).`
            : '.') +
          ' Your local copy was kept untouched.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Migration failed.')
    } finally {
      setMigrating(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="SpendWise Account"
      subtitle="Sign in with Google, email, or mobile number to sync your savings plans across devices."
      maxWidthClass="max-w-md"
    >
      {!isSupabaseConfigured ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-4 text-sm text-[var(--ink)]">
            <div className="flex items-center gap-2 font-semibold text-[var(--warning)]">
              <Cloud className="h-4 w-4" />
              Supabase not configured yet
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {supabaseConfigError ??
                'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable cloud login.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="sw-btn-primary w-full">
            Continue in Local Mode
          </button>
        </div>
      ) : isCloudConnected ? (
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-[var(--emerald-border)] bg-[var(--emerald-soft)] p-4 flex items-center gap-3">
            {userAvatarUrl ? (
              <img
                src={userAvatarUrl}
                alt={userDisplayName ?? 'Account avatar'}
                className="h-11 w-11 rounded-full border border-[var(--emerald-border)] object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--emerald)] text-slate-950 font-bold text-base">
                {(userDisplayName ?? 'S').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--emerald-ink)]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                {syncStatus === 'synced'
                  ? 'Cloud Synced'
                  : syncStatus === 'offline'
                    ? 'Offline'
                    : syncStatus === 'error'
                      ? 'Sync Error'
                      : 'Cloud Connected'}
              </div>
              <div className="font-semibold text-[var(--ink)] truncate mt-0.5">
                {userDisplayName}
              </div>
              {userEmail && userDisplayName !== userEmail && (
                <div className="text-xs text-[var(--ink-muted)] truncate">{userEmail}</div>
              )}
              {userPhone && (
                <div className="text-xs text-[var(--ink-muted)] font-mono-num">{userPhone}</div>
              )}
            </div>
          </div>

          {lastSyncedAt && (
            <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] font-mono-num px-1">
              <span>Last synced</span>
              <span>{new Date(lastSyncedAt).toLocaleTimeString()}</span>
            </div>
          )}

          {/* Consent-Gated Safe Local -> Cloud Migration */}
          {localDataSummary.confirmedDepositsCount > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                <UploadCloud className="h-4 w-4 text-[var(--emerald)]" />
                Local savings data found
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Found <strong>{localDataSummary.challengeCount}</strong> challenge(s) with{' '}
                <strong>{localDataSummary.confirmedDepositsCount}</strong> confirmed deposit(s) (
                <span className="font-mono-num">
                  {formatCurrencyFromMinor(localDataSummary.totalActualSavedMinor, 'INR')}
                </span>
                ) stored only in this browser. Import safely without deleting your local copy?
              </p>
              <button
                type="button"
                disabled={migrating}
                onClick={() => void handleMigrate()}
                className="sw-btn-secondary w-full py-2 text-xs"
              >
                {migrating ? 'Importing to Cloud...' : 'Import Local Data to Cloud'}
              </button>
              {migrationNote && (
                <p className="text-[11px] text-[var(--emerald-ink)]">{migrationNote}</p>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
              {error}
            </div>
          )}

          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            Your savings plans, confirmed deposits, streaks, and reminders are stored privately in
            Supabase protected by Row Level Security (RLS).
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await signOut()
                onClose()
              }}
              className="sw-btn-secondary flex-1 text-[var(--danger)]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
            <button type="button" onClick={onClose} className="sw-btn-primary flex-1">
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Google OAuth Button */}
          <button
            type="button"
            disabled={googleBusy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition-colors disabled:opacity-60"
          >
            <GoogleIcon />
            {googleBusy ? 'Redirecting to Google...' : 'Continue with Google'}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-[var(--border)]" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
              or continue with
            </span>
            <div className="flex-1 border-t border-[var(--border)]" />
          </div>

          {/* Method Switcher: Email / Phone */}
          <div className="grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              onClick={() => {
                setMethod('email')
                setError(null)
                setMessage(null)
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                method === 'email'
                  ? 'bg-[var(--bg-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <Mail className="h-3.5 w-3.5" /> Email
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('phone')
                setError(null)
                setMessage(null)
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                method === 'phone'
                  ? 'bg-[var(--bg-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <Phone className="h-3.5 w-3.5" /> Mobile Number
            </button>
          </div>

          {method === 'phone' ? (
            !authProviders.phone && authProviders.checked ? (
              <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3.5 text-xs text-[var(--ink-secondary)] space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--warning)]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  SMS OTP not enabled in Supabase yet
                </div>
                <p className="leading-relaxed">
                  Please use <strong>Google</strong> or <strong>Email</strong> for now. To activate
                  phone login, enable <strong>Authentication → Providers → Phone</strong> in
                  Supabase and connect an SMS provider (Twilio, MessageBird, or Vonage).
                </p>
              </div>
            ) : !otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    Mobile Number
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="sw-input w-24 shrink-0 font-mono-num px-2"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="98765 43210"
                      className="sw-input font-mono-num"
                    />
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)] leading-relaxed">
                    {error}
                  </div>
                )}

                <button type="submit" disabled={busy} className="sw-btn-primary w-full py-2.5">
                  {busy ? 'Sending OTP...' : 'Send OTP Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false)
                    setOtpCode('')
                    setError(null)
                    setMessage(null)
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Change number
                </button>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--ink-secondary)]">
                    Enter Verification Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="sw-input font-mono-num text-center tracking-[0.4em] text-lg"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || busy}
                    onClick={() => void sendOtpNow()}
                    className="text-xs font-semibold text-[var(--emerald)] disabled:text-[var(--ink-muted)] hover:underline"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>

                {error && (
                  <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                    {error}
                  </div>
                )}
                {message && (
                  <div className="rounded-lg border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-3 py-2 text-xs text-[var(--emerald-ink)]">
                    {message}
                  </div>
                )}

                <button type="submit" disabled={busy} className="sw-btn-primary w-full py-2.5">
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </button>
              </form>
            )
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="flex justify-end gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signin')
                    setError(null)
                  }}
                  className={`font-semibold ${
                    emailMode === 'signin' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Sign In
                </button>
                <span className="text-[var(--border-strong)]">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signup')
                    setError(null)
                  }}
                  className={`font-semibold ${
                    emailMode === 'signup' ? 'text-[var(--emerald)]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> Email
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="sw-input"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" /> Password
                </label>
                <input
                  type="password"
                  autoComplete={emailMode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="sw-input"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                  {error}
                </div>
              )}
              {message && (
                <div className="rounded-lg border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-3 py-2 text-xs text-[var(--emerald-ink)]">
                  {message}
                </div>
              )}

              <button type="submit" disabled={busy} className="sw-btn-primary w-full py-2.5">
                {busy
                  ? 'Please wait...'
                  : emailMode === 'signin'
                    ? 'Sign In with Email'
                    : 'Create Account'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[10px] text-[var(--ink-muted)] font-mono-num">
            <span>Cloud: Connected</span>
            <span className="truncate max-w-[65%]">{supabaseHost}</span>
          </div>
        </div>
      )}
    </Modal>
  )
}
