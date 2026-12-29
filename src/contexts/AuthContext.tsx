import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import {
  fetchAuthProviderStatus,
  isSupabaseConfigured,
  supabase,
  type AuthProviderStatus,
} from '@/lib/supabase'
import { LOCAL_DEMO_USER_ID, upsertUserProfile } from '@/lib/savings-repository'

interface AuthResult {
  error: string | null
  needsConfirm?: boolean
}

interface AuthContextValue {
  userId: string
  userEmail: string | null
  userPhone: string | null
  userDisplayName: string | null
  userAvatarUrl: string | null
  user: User | null
  session: Session | null
  isCloudConnected: boolean
  isDemoMode: boolean
  loading: boolean
  authError: string | null
  clearAuthError: () => void
  authProviders: AuthProviderStatus
  signIn: (email: string, password: string) => Promise<AuthResult>
  signUp: (email: string, password: string) => Promise<AuthResult>
  signInWithGoogle: () => Promise<AuthResult>
  sendPhoneOtp: (phoneE164: string) => Promise<AuthResult>
  verifyPhoneOtp: (phoneE164: string, token: string) => Promise<AuthResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function readCallbackErrorFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  const searchParams = new URLSearchParams(window.location.search)
  const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash
  const hashParams = new URLSearchParams(hashRaw)

  const errDesc =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error')

  if (!errDesc) return null

  // Clean error params from URL so refreshing doesn't re-show the stale error
  try {
    const cleanUrl = window.location.pathname
    window.history.replaceState({}, document.title, cleanUrl)
  } catch {
    // ignore history errors
  }

  return decodeURIComponent(errDesc.replace(/\+/g, ' '))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [authError, setAuthError] = useState<string | null>(() => readCallbackErrorFromUrl())
  const [authProviders, setAuthProviders] = useState<AuthProviderStatus>({
    google: true,
    email: true,
    phone: false,
    checked: false,
  })

  useEffect(() => {
    let active = true
    void fetchAuthProviderStatus().then((status) => {
      if (active) setAuthProviders(status)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false)
      return
    }

    let active = true
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setAuthError(error.message)
          setSession(null)
        } else {
          setSession(data.session)
          if (data.session?.user) {
            void upsertUserProfile(data.session.user)
          }
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (!active) return
        setAuthError(err instanceof Error ? err.message : 'Unable to restore session.')
        setLoading(false)
      })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
      if (event === 'SIGNED_IN' && nextSession?.user) {
        setAuthError(null)
        void upsertUserProfile(nextSession.user)
      }
      if (event === 'SIGNED_OUT') {
        setSession(null)
      }
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const signIn = async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Supabase is not configured yet. Using Local Mode.' }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }

  const signUp = async (email: string, password: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Supabase is not configured yet. Using Local Mode.' }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    })
    if (error) return { error: error.message }
    return { error: null, needsConfirm: !data.session }
  }

  const signInWithGoogle = async (): Promise<AuthResult> => {
    if (!supabase) return { error: 'Supabase is not configured yet.' }
    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account',
        },
      },
    })
    return { error: error ? error.message : null }
  }

  const sendPhoneOtp = async (phoneE164: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Supabase is not configured yet.' }
    const { error } = await supabase.auth.signInWithOtp({
      phone: phoneE164,
    })
    return { error: error ? error.message : null }
  }

  const verifyPhoneOtp = async (phoneE164: string, token: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Supabase is not configured yet.' }
    const { error } = await supabase.auth.verifyOtp({
      phone: phoneE164,
      token: token.trim(),
      type: 'sms',
    })
    return { error: error ? error.message : null }
  }

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setSession(null)
    setAuthError(null)
  }

  const user = session?.user ?? null
  const isCloudConnected = Boolean(isSupabaseConfigured && user)
  const userId = user?.id ?? LOCAL_DEMO_USER_ID
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>
  const fullName =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
        ? meta.name
        : null
  const avatarUrl =
    typeof meta.avatar_url === 'string'
      ? meta.avatar_url
      : typeof meta.picture === 'string'
        ? meta.picture
        : null
  const userDisplayName = fullName || user?.email || user?.phone || null

  return (
    <AuthContext.Provider
      value={{
        userId,
        userEmail: user?.email ?? null,
        userPhone: user?.phone ?? null,
        userDisplayName,
        userAvatarUrl: avatarUrl,
        user,
        session,
        isCloudConnected,
        isDemoMode: !isCloudConnected,
        loading,
        authError,
        clearAuthError: () => setAuthError(null),
        authProviders,
        signIn,
        signUp,
        signInWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
