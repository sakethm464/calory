import { createClient } from '@supabase/supabase-js'

// Stub. Anon key only — the Gemini key never reaches the client (scan edge function env).
// Anonymous sign-in and session handling arrive in Phase 1 (src/lib/auth.ts).
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
)
