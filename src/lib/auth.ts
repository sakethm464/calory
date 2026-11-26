import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'

export interface SessionInfo {
  userId: string
  email: string | null
  isAnonymous: boolean
}

const toInfo = (u: User): SessionInfo => ({
  userId: u.id,
  email: u.email ?? null,
  isAnonymous: u.is_anonymous ?? false,
})

/** Existing session, or a silent anonymous one on first launch. supabase-js auto-refreshes tokens. */
export async function ensureSession(): Promise<SessionInfo> {
  const { data } = await supabase.auth.getSession()
  if (data.session) return toInfo(data.session.user)
  const { data: anon, error } = await supabase.auth.signInAnonymously()
  if (error || !anon.user) throw error ?? new Error('Anonymous sign-in failed')
  return toInfo(anon.user)
}

/** Anonymous → real account. Keeps the same user id, so data is preserved (failure #7: on error the anonymous session stays). */
export async function convertToAccount(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email, password })
  if (error) throw error
}

/** Sign in to an EXISTING account. Anonymous data cannot be merged (Q46) — caller must warn. */
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

/** Signs out, then immediately starts a fresh anonymous session (Q48). */
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
  await ensureSession()
}
