// RLS regression test (architecture.md failure #13): user A signs in and user B must not be able
// to read or modify A's meals, photos, settings or scan counters.
// Runs against a local stack:  supabase start && npm test
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY must be set (see `supabase status -o env`).
// Skipped when SUPABASE_URL is not set, so plain `npm test` still works offline.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env
const enabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY)

// Node 20 has no native WebSocket; supabase-js's realtime client insists on one at construction.
if (!('WebSocket' in globalThis)) (globalThis as { WebSocket?: unknown }).WebSocket = class {}

const newClient = () =>
  createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })

async function anonUser(): Promise<{ client: SupabaseClient; id: string }> {
  const client = newClient()
  const { data, error } = await client.auth.signInAnonymously()
  if (error || !data.user) throw error ?? new Error('anon sign-in failed')
  return { client, id: data.user.id }
}

describe.skipIf(!enabled)('row-level security', () => {
  let a: Awaited<ReturnType<typeof anonUser>>
  let b: Awaited<ReturnType<typeof anonUser>>
  let admin: SupabaseClient
  let mealId: string

  beforeAll(async () => {
    a = await anonUser()
    b = await anonUser()
    admin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

    const { data, error } = await a.client
      .from('meals')
      .insert({ user_id: a.id, label: 'A secret salad', calories: 300, source: 'manual' })
      .select()
      .single()
    expect(error).toBeNull()
    mealId = data!.id
  })

  it('owner can read their meal', async () => {
    const { data } = await a.client.from('meals').select('id').eq('id', mealId)
    expect(data).toHaveLength(1)
  })

  it("B cannot read A's meals", async () => {
    const { data } = await b.client.from('meals').select('id')
    expect(data).toEqual([])
  })

  it("B cannot update or delete A's meal", async () => {
    const upd = await b.client.from('meals').update({ label: 'hacked' }).eq('id', mealId).select()
    expect(upd.data ?? []).toHaveLength(0)
    const del = await b.client.from('meals').delete().eq('id', mealId).select()
    expect(del.data ?? []).toHaveLength(0)
    const { data } = await a.client.from('meals').select('label').eq('id', mealId).single()
    expect(data?.label).toBe('A secret salad')
  })

  it('B cannot insert a meal as A', async () => {
    const { error } = await b.client
      .from('meals')
      .insert({ user_id: a.id, label: 'forged', calories: 1, source: 'manual' })
    expect(error).not.toBeNull()
  })

  it('A cannot reassign a meal to B', async () => {
    const { error } = await a.client.from('meals').update({ user_id: b.id }).eq('id', mealId)
    expect(error).not.toBeNull()
  })

  it('photos: owner can upload and read; B cannot read or write in A\'s folder', async () => {
    const path = `${a.id}/${mealId}.jpg`
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })
    const up = await a.client.storage.from('meal-photos').upload(path, jpeg, { contentType: 'image/jpeg' })
    expect(up.error).toBeNull()
    expect((await a.client.storage.from('meal-photos').download(path)).error).toBeNull()

    expect((await b.client.storage.from('meal-photos').download(path)).error).not.toBeNull()
    const forged = await b.client.storage
      .from('meal-photos')
      .upload(`${a.id}/forged.jpg`, jpeg, { contentType: 'image/jpeg' })
    expect(forged.error).not.toBeNull()
  })

  it('user_settings are private', async () => {
    expect((await a.client.from('user_settings').upsert({ user_id: a.id, units: 'kj' })).error).toBeNull()
    const { data } = await b.client.from('user_settings').select('user_id')
    expect(data).toEqual([])
    expect((await b.client.from('user_settings').upsert({ user_id: a.id, units: 'kcal' })).error).not.toBeNull()
  })

  it('scan_counters: clients cannot write, and cannot read others\' counters', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const ins = await a.client.from('scan_counters').insert({ user_id: a.id, date: today, count: 0 })
    expect(ins.error).not.toBeNull()

    await admin.rpc('increment_scan', { p_user: a.id, p_date: today, p_limit: 50 })
    const own = await a.client.from('scan_counters').select('count').eq('date', today)
    expect(own.data?.[0]?.count).toBe(1)
    const other = await b.client.from('scan_counters').select('count').eq('user_id', a.id)
    expect(other.data).toEqual([])

    const reset = await a.client.from('scan_counters').update({ count: 0 }).eq('user_id', a.id).select()
    expect(reset.data ?? []).toHaveLength(0)
  })

  it('increment_scan is service-role only and enforces the cap atomically', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const asUser = await b.client.rpc('increment_scan', { p_user: b.id, p_date: today, p_limit: 50 })
    expect(asUser.error).not.toBeNull()

    const results: (number | null)[] = []
    for (let i = 0; i < 3; i++) {
      const { data } = await admin.rpc('increment_scan', { p_user: b.id, p_date: today, p_limit: 2 })
      results.push(data)
    }
    expect(results).toEqual([1, 2, null])
  })

  it('orphan_photos is service-role only and ignores photos that belong to a meal', async () => {
    const asUser = await a.client.rpc('orphan_photos', { p_older_than: '0 seconds' })
    expect(asUser.error).not.toBeNull()

    // A's photo from the earlier test is referenced once the meal points at it.
    await a.client.from('meals').update({ photo_path: `${a.id}/${mealId}.jpg` }).eq('id', mealId)
    const { data } = await admin.rpc('orphan_photos', { p_older_than: '0 seconds' })
    expect((data ?? []).map((r: { name: string }) => r.name)).not.toContain(`${a.id}/${mealId}.jpg`)
  })
})
