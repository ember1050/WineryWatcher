import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/** The Supabase client for shared wineries, created on first use. */
export function getClient(): SupabaseClient {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
  if (!url || !key) {
    throw new Error('Shared wineries are not configured for this build.')
  }
  client ??= createClient(url, key, {
    auth: {
      // A dedicated key, because other sites on the same origin share storage.
      storageKey: 'winerywatcher.auth',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  })
  return client
}
