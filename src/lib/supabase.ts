import { createClient } from '@supabase/supabase-js'
import { authCallbackError } from './auth-callback'

// Capture errors before Supabase processes and cleans the callback URL.
export const initialAuthError = authCallbackError(window.location.search, window.location.hash)

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const databaseConfigured = Boolean(url || key)
export const databaseConfigError = databaseConfigured && (!url || !key)
  ? 'Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then rebuild the app.'
  : url && !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)
    ? 'VITE_SUPABASE_URL must be your Supabase project HTTPS URL.'
    : null

export const supabase = url && key && !databaseConfigError
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null
