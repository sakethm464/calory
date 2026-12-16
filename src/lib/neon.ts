// Neon Auth + Data API. VITE_NEON_DATABASE_URL is the branch's base URL with NO username or
// password (https://ep-xxx.<region>.aws.neon.tech/dbname); the auth and Data API URLs are
// derived from it. vite.config.ts fails the build if credentials are present.
import { createClient } from '@neon/neon-js/supabase'

const databaseUrl = import.meta.env.VITE_NEON_DATABASE_URL
const scanUrl = import.meta.env.VITE_SCAN_URL
const photosUrl = import.meta.env.VITE_PHOTOS_URL

export const neonConfigured = Boolean(databaseUrl && scanUrl && photosUrl)

if (!neonConfigured) console.warn('Neon env vars missing — see README "Run locally".')

// Placeholder keeps the shell rendering when unconfigured; every request then fails visibly.
export const neon = createClient(databaseUrl || 'https://unconfigured.invalid.local/neondb')

/** Calls one of the Neon Functions with the signed-in user's token. */
export async function callFunction(fn: 'scan' | 'photos', path = '', init: RequestInit = {}): Promise<Response> {
  const { data } = await neon.auth.getSession()
  const token = data.session?.access_token
  const base = (fn === 'scan' ? scanUrl : photosUrl)?.replace(/\/$/, '')
  return fetch(`${base}/${path}`, {
    ...init,
    headers: { ...init.headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
  })
}
