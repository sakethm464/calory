// Access-control regression test (architecture.md failure #13): user B must not be able to read
// or modify user A's meals, photos, settings or scan counters.
//
// Runs against a real Neon branch, so it is opt-in:  npm run test:rls
// Needs .env.local (`neon env pull` plus the VITE_* values). It creates two throwaway users and
// deletes them, and everything they own, afterwards. The function handlers run in this process.
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const enabled = process.env.MODE === 'rls'
if (enabled) process.loadEnvFile('.env.local')

const ORIGIN = 'http://localhost:5173'
type Handler = { fetch: (req: Request) => Promise<Response> }
interface User {
  id: string
  token: string
}

describe.skipIf(!enabled)('access control', () => {
  let db: pg.Client
  let a: User
  let b: User
  let photos: Handler
  let scan: Handler
  const mealId = crypto.randomUUID()
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])

  async function newUser(name: string): Promise<User> {
    const auth = process.env.NEON_AUTH_BASE_URL!
    const res = await fetch(`${auth}/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ name, email: `rls-${name}-${crypto.randomUUID()}@example.com`, password: crypto.randomUUID() }),
    })
    if (!res.ok) throw new Error(`sign-up failed: ${res.status} ${await res.text()}`)
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    const { user } = await res.json()
    const token = await fetch(`${auth}/token`, { headers: { cookie, origin: ORIGIN } })
    return { id: user.id, token: (await token.json()).token }
  }

  /** Data API request as a user (or anonymously when `user` is null). */
  async function rest(user: User | null, path: string, method = 'GET', body?: unknown) {
    const base = process.env.VITE_NEON_DATABASE_URL!.replace(/^(https:\/\/[^.]+)\./, '$1.apirest.')
    const res = await fetch(`${base}/rest/v1/${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        prefer: 'return=representation',
        ...(user ? { authorization: `Bearer ${user.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { ok: res.ok, data: await res.json().catch(() => null) }
  }

  const call = (fn: Handler, user: User | null, path: string, init: RequestInit = {}) =>
    fn.fetch(
      new Request(`https://fn.test/${path}`, {
        ...init,
        headers: { ...init.headers, ...(user ? { authorization: `Bearer ${user.token}` } : {}) },
      }),
    )

  beforeAll(async () => {
    process.env.GOOGLE_API_KEY ||= 'test-placeholder' // never reaches a real request with a valid image
    photos = (await import('../functions/photos.ts')).default
    scan = (await import('../functions/scan.ts')).default
    db = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED })
    await db.connect()
    a = await newUser('a')
    b = await newUser('b')
    const made = await rest(a, 'meals', 'POST', { id: mealId, label: 'A secret salad', calories: 300, source: 'manual' })
    expect(made.ok).toBe(true)
    expect(made.data[0].user_id).toBe(a.id)
  }, 60_000)

  afterAll(async () => {
    if (a) await call(photos, a, '', { method: 'DELETE' })
    if (b) await call(photos, b, '', { method: 'DELETE' })
    // Cascades to meals, settings and counters. Only the two users made above.
    await db?.query('delete from neon_auth."user" where id = any($1::uuid[])', [[a?.id, b?.id].filter(Boolean)])
    await db?.end()
  })

  it('owner can read their meal; B and anonymous cannot', async () => {
    expect((await rest(a, `meals?id=eq.${mealId}`)).data).toHaveLength(1)
    expect((await rest(b, 'meals')).data).toEqual([])
    expect((await rest(null, 'meals')).ok).toBe(false)
  })

  it("B cannot update, delete or forge A's meal; A cannot hand it to B", async () => {
    expect((await rest(b, `meals?id=eq.${mealId}`, 'PATCH', { label: 'hacked' })).data).toEqual([])
    expect((await rest(b, `meals?id=eq.${mealId}`, 'DELETE')).data).toEqual([])
    expect((await rest(b, 'meals', 'POST', { user_id: a.id, label: 'forged', calories: 1, source: 'manual' })).ok).toBe(false)
    expect((await rest(a, `meals?id=eq.${mealId}`, 'PATCH', { user_id: b.id })).ok).toBe(false)
    expect((await rest(a, `meals?id=eq.${mealId}`)).data[0].label).toBe('A secret salad')
  })

  it('settings are private', async () => {
    expect((await rest(a, 'user_settings', 'POST', { units: 'kj' })).ok).toBe(true)
    expect((await rest(b, 'user_settings')).data).toEqual([])
    expect((await rest(b, 'user_settings', 'POST', { user_id: a.id, units: 'kcal' })).ok).toBe(false)
  })

  it('photos: each user only reaches their own', async () => {
    const put = await call(photos, a, mealId, { method: 'PUT', body: jpeg })
    expect(await put.json()).toEqual({ path: `${a.id}/${mealId}.jpg` })
    expect((await call(photos, a, `${mealId}?raw=1`)).status).toBe(200)
    expect((await call(photos, b, `${mealId}?raw=1`)).status).toBe(404)
    expect((await call(photos, null, `${mealId}?raw=1`)).status).toBe(401)
    await call(photos, b, mealId, { method: 'DELETE' })
    await call(photos, b, '', { method: 'DELETE' })
    const signed = await (await call(photos, a, mealId)).json()
    expect((await fetch(signed.url)).status).toBe(200)
  }, 30_000)

  it('scan: requires a user, and counters cannot be written by clients', async () => {
    expect((await call(scan, null, '', { method: 'POST', body: '{}' })).status).toBe(401)
    const today = new Date().toISOString().slice(0, 10)
    expect((await rest(a, 'scan_counters', 'POST', { user_id: a.id, date: today, count: 0 })).ok).toBe(false)
    expect((await rest(a, 'rpc/increment_scan', 'POST', { p_user: a.id, p_date: today, p_limit: 50 })).ok).toBe(false)
    const used: (number | null)[] = []
    for (let i = 0; i < 3; i++) {
      used.push((await db.query('select public.increment_scan($1, $2, 2) as n', [a.id, today])).rows[0].n)
    }
    expect(used).toEqual([1, 2, null])
    expect((await rest(a, 'scan_counters')).data[0].count).toBe(2)
    expect((await rest(b, 'scan_counters')).data).toEqual([])
    expect((await rest(a, 'scan_counters', 'PATCH', { count: 0 })).ok).toBe(false)
  })
})
