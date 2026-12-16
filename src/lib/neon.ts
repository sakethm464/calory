// Neon Auth + Data API. VITE_NEON_DATABASE_URL is the branch's base URL with NO username or
// password (https://ep-xxx.<region>.aws.neon.tech/dbname); the auth and Data API URLs are
// derived from it. vite.config.ts fails the build if credentials are present.
import { createClient } from '@neon/neon-js/supabase'

const databaseUrl = import.meta.env.VITE_NEON_DATABASE_URL
const scanUrl = import.meta.env.VITE_SCAN_URL
const photosUrl = import.meta.env.VITE_PHOTOS_URL

export const neonConfigured = Boolean(databaseUrl && scanUrl && photosUrl)

if (!neonConfigured) console.warn('Neon env vars missing — see README "Run locally".')

// Neon derives the auth and Data API hosts by inserting a label after the first hostname label.
function derive(base: string) {
  const u = new URL(base)
  const [first, ...rest] = u.hostname.split('.')
  const host = (label: string) => `${u.protocol}//${[first, label, ...rest].join('.')}${u.port ? `:${u.port}` : ''}${u.pathname.replace(/\/$/, '')}`
  return { auth: host('neonauth') + '/auth', dataApi: host('apirest') + '/rest/v1' }
}

// Placeholder keeps the shell rendering when unconfigured; every request then fails visibly.
const urls = derive(databaseUrl || 'https://unconfigured.invalid.local/neondb')

// In production, auth goes through our own origin (see the /neon-auth rewrite in vercel.json) so
// the session cookie is first-party. iOS Safari blocks the cross-site cookie from *.neon.tech,
// which breaks sign-up/sign-in in the installed PWA.
const authUrl = import.meta.env.PROD && neonConfigured ? `${window.location.origin}/neon-auth` : urls.auth

export const neon = createClient({ auth: { url: authUrl }, dataApi: { url: urls.dataApi } })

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
