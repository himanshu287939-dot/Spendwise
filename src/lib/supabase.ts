import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ''
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''

export const supabaseUrl = rawUrl.trim()
export const supabaseAnonKey = rawKey.trim()

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-supabase-anon')
)

export const supabaseHost = (() => {
  try {
    return supabaseUrl ? new URL(supabaseUrl).host : ''
  } catch {
    return ''
  }
})()

export const supabaseConfigError: string | null = isSupabaseConfigured
  ? null
  : !supabaseUrl && !supabaseAnonKey
    ? 'Missing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY environment variables.'
    : !supabaseUrl || !supabaseUrl.startsWith('http') || supabaseUrl.includes('your-project-ref')
      ? 'VITE_SUPABASE_URL is missing or invalid.'
      : 'VITE_SUPABASE_ANON_KEY is missing or using a placeholder value.'

export interface AuthProviderStatus {
  google: boolean
  email: boolean
  phone: boolean
  checked: boolean
}

export async function fetchAuthProviderStatus(): Promise<AuthProviderStatus> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return { google: false, email: false, phone: false, checked: true }
  }
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    })
    if (!res.ok) {
      return { google: true, email: true, phone: false, checked: false }
    }
    const data = (await res.json()) as {
      external?: { google?: boolean; email?: boolean; phone?: boolean }
    }
    return {
      google: Boolean(data.external?.google),
      email: data.external?.email !== false,
      phone: Boolean(data.external?.phone),
      checked: true,
    }
  } catch {
    return { google: true, email: true, phone: false, checked: false }
  }
}

let cachedClient: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) {
    return null
  }
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'spendwise_auth_session',
      },
    })
  }
  return cachedClient
}

export const supabase = getSupabaseClient()
