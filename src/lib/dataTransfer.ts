// Export / import / wipe (docs/backend.md → Export format). Everything runs under the caller's
// user id; RLS means the file's own `user_id` claims are ignored.
import { photoPath } from './api'
import { EXPORT_MEAL_CAP, SCHEMA_VERSION, type ParsedImport } from './importFile'
import { blobToBase64 } from './image/preprocess'
import { supabase } from './supabase'
import type { Meal, Settings } from '../types/meal'

// ------------------------------------------------------------------ export
export async function buildExport(userId: string, settings: Settings, signal?: AbortSignal) {
  const { data, error } = await supabase
    .from('meals')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(EXPORT_MEAL_CAP)
  if (error) throw error
  const meals = data as Meal[]
  const photos: Record<string, string> = {}
  for (const m of meals) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (!m.photo_path) continue
    const { data: blob } = await supabase.storage.from('meal-photos').download(m.photo_path)
    if (blob) photos[`${m.id}.jpg`] = await blobToBase64(blob)
  }
  return {
    schema_version: SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    user_id: userId,
    meals,
    photos,
    settings,
  }
}

/** Triggers the download only once the file is complete, so an aborted export leaves nothing behind. */
export function downloadJson(obj: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// ------------------------------------------------------------------ wipe
/** Deletes meals, photos and settings. Deliberately keeps scan_counters (wipe must not reset the cap). */
export async function wipeAll(userId: string): Promise<void> {
  const bucket = supabase.storage.from('meal-photos')
  for (;;) {
    const { data, error } = await bucket.list(userId, { limit: 100 })
    if (error) throw error
    if (!data || data.length === 0) break
    const { error: rmError } = await bucket.remove(data.map((o) => `${userId}/${o.name}`))
    if (rmError) throw rmError
  }
  const { error: mealsError } = await supabase.from('meals').delete().eq('user_id', userId)
  if (mealsError) throw mealsError
  const { error: settingsError } = await supabase.from('user_settings').delete().eq('user_id', userId)
  if (settingsError) throw settingsError
}

// ------------------------------------------------------------------ import
export interface ImportReport {
  imported: number
  idsRegenerated: number
  photosFailed: number
}

export async function importAll(userId: string, data: ParsedImport, mode: 'merge' | 'replace'): Promise<ImportReport> {
  if (mode === 'replace') await wipeAll(userId)

  const idMap = new Map<string, string>() // original id → id actually stored
  const rows = data.meals.map((m) => ({
    ...m,
    user_id: userId,
    photo_path: null as string | null,
  }))

  const { error } = await supabase.from('meals').upsert(rows, { onConflict: 'id' })
  if (error) {
    // Likely an id owned by another user (RLS). Retry per row, giving colliding rows a new id (Q24).
    for (const row of rows) {
      const first = await supabase.from('meals').upsert(row, { onConflict: 'id' })
      if (!first.error) {
        idMap.set(row.id, row.id)
        continue
      }
      const fresh = crypto.randomUUID()
      const retry = await supabase.from('meals').insert({ ...row, id: fresh })
      if (retry.error) throw retry.error
      idMap.set(row.id, fresh)
    }
  } else {
    rows.forEach((r) => idMap.set(r.id, r.id))
  }

  let photosFailed = 0
  for (const [origId, b64] of Object.entries(data.photos).map(([k, v]) => [k.replace(/\.jpg$/, ''), v] as const)) {
    const id = idMap.get(origId)
    if (!id) continue
    try {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      if (bytes.length > 2 * 1024 * 1024) throw new Error('too large')
      const path = photoPath(userId, id)
      const up = await supabase.storage
        .from('meal-photos')
        .upload(path, new Blob([bytes], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: true })
      if (up.error) throw up.error
      await supabase.from('meals').update({ photo_path: path }).eq('id', id)
    } catch {
      photosFailed++
    }
  }

  if (data.settings && Object.keys(data.settings).length) {
    await supabase.from('user_settings').upsert({ user_id: userId, ...data.settings })
  }

  const regenerated = [...idMap].filter(([a, b]) => a !== b).length
  return { imported: rows.length, idsRegenerated: regenerated, photosFailed }
}
