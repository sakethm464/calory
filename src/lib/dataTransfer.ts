// Export / import / wipe (docs/backend.md → Export format). Everything runs under the caller's
// user id; RLS means the file's own `user_id` claims are ignored.
import { uploadPhoto } from './api'
import { EXPORT_MEAL_CAP, SCHEMA_VERSION, type ParsedImport } from './importFile'
import { blobToBase64 } from './image/preprocess'
import { callFunction, neon } from './neon'
import type { Meal, Settings } from '../types/meal'

// ------------------------------------------------------------------ export
export async function buildExport(userId: string, settings: Settings, signal?: AbortSignal) {
  const { data, error } = await neon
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
    const res = await callFunction('photos', `${m.id}?raw=1`, { signal })
    if (res.ok) photos[`${m.id}.jpg`] = await blobToBase64(await res.blob())
    else if (res.status !== 404) throw new Error('photo export failed')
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
  const res = await callFunction('photos', '', { method: 'DELETE' })
  if (!res.ok) throw new Error('photo wipe failed')
  const { error: mealsError } = await neon.from('meals').delete().eq('user_id', userId)
  if (mealsError) throw mealsError
  const { error: settingsError } = await neon.from('user_settings').delete().eq('user_id', userId)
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

  const { error } = await neon.from('meals').upsert(rows, { onConflict: 'id' })
  if (error) {
    // Likely an id owned by another user (RLS). Retry per row, giving colliding rows a new id (Q24).
    for (const row of rows) {
      const first = await neon.from('meals').upsert(row, { onConflict: 'id' })
      if (!first.error) {
        idMap.set(row.id, row.id)
        continue
      }
      const fresh = crypto.randomUUID()
      const retry = await neon.from('meals').insert({ ...row, id: fresh })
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
      await uploadPhoto(id, new Blob([bytes], { type: 'image/jpeg' }))
    } catch {
      photosFailed++
    }
  }

  if (data.settings && Object.keys(data.settings).length) {
    await neon.from('user_settings').upsert({ user_id: userId, ...data.settings })
  }

  const regenerated = [...idMap].filter(([a, b]) => a !== b).length
  return { imported: rows.length, idsRegenerated: regenerated, photosFailed }
}
