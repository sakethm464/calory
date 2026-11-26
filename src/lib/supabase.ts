import { createClient } from '@supabase/supabase-js'

// Anon key only — the Gemini key never reaches the client (scan edge function env).
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseConfigured = Boolean(url && anonKey)

if (!supabaseConfigured) {
  console.warn('Supabase env vars missing — copy .env.example to .env.local and fill them in.')
}

// Placeholders keep the shell rendering when unconfigured; every request then fails visibly.
export const supabase = createClient(url || 'http://127.0.0.1:54321', anonKey || 'missing-anon-key')
