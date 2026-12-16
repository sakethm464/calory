import { neon } from './neon'

export interface SessionInfo {
  userId: string
  email: string | null
}

/** The signed-in user, or null. Neon Auth has no anonymous accounts, so signing in is required. */
export async function getSession(): Promise<SessionInfo | null> {
  const { data, error } = await neon.auth.getSession()
  if (error) throw error
  const user = data.session?.user
  return user ? { userId: user.id, email: user.email ?? null } : null
}

export async function signUp(email: string, password: string): Promise<void> {
  const { error } = await neon.auth.signUp({ email, password })
  if (error) throw error
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await neon.auth.signInWithPassword({ email, password })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { error } = await neon.auth.signOut()
  if (error) throw error
}
