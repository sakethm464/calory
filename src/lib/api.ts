// All backend access in one place (Neon Data API + Functions). Functions throw on error; callers (TanStack Query) handle it.
import {
  scanResultSchema,
  type ScanErrorCode,
  type ScanResponse,
} from '../../functions/shared/scanSchema'
import { rangeStart } from './dates'
import { blobToBase64 } from './image/preprocess'
import type { MealFilters } from './queryKeys'
import { callFunction, neon } from './neon'
import {
  DEFAULT_SETTINGS,
  type Ingredient,
  type Macros,
  type Meal,
  type MealPatch,
  type MealSource,
  type Settings,
} from '../types/meal'

export const PAGE_SIZE = 40

// ------------------------------------------------------------------ scan
export class ScanError extends Error {
  code: ScanErrorCode | 'network' | 'invalid_response'
  constructor(code: ScanError['code']) {
    super(code)
    this.code = code
  }
}

export async function scanPhoto(blob: Blob, signal: AbortSignal): Promise<ScanResponse> {
  const image_base64 = await blobToBase64(blob)
  let res: Response
  try {
    res = await callFunction('scan', '', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image_base64 }),
      signal,
    })
  } catch {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    throw new ScanError('network')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ScanError((data?.error as ScanErrorCode) ?? 'ai_failed')
  // Defense in depth: validate again client-side.
  const parsed = scanResultSchema.safeParse(data?.result)
  if (!parsed.success) throw new ScanError('invalid_response')
  return { result: parsed.data, model: String(data.model ?? ''), usage: data.usage }
}

// ------------------------------------------------------------------ meals
export interface NewMeal {
  id: string
  label: string
  calories: number
  confidence: number | null
  ingredients: Ingredient[]
  macros: Macros
  notes: string | null
  photo_path: string | null
  source: MealSource
  model: string | null
}

export async function listMeals(filters: MealFilters, cursor?: string): Promise<Meal[]> {
  let q = neon.from('meals').select('*').order('created_at', { ascending: false }).limit(PAGE_SIZE)
  const text = filters.q.trim()
  if (text) q = q.ilike('label', `%${text.replace(/[%_\\]/g, '\\$&')}%`)
  const from = rangeStart(filters.range)
  if (from) q = q.gte('created_at', from.toISOString())
  if (filters.kcalMax !== null) q = q.lte('calories', filters.kcalMax)
  if (filters.source !== 'all') q = q.eq('source', filters.source)
  if (cursor) q = q.lt('created_at', cursor)
  const { data, error } = await q
  if (error) throw error
  return data as Meal[]
}

export async function getMeal(id: string): Promise<Meal> {
  const { data, error } = await neon.from('meals').select('*').eq('id', id).single()
  if (error) throw error
  return data as Meal
}

export async function insertMeal(meal: NewMeal, userId: string): Promise<Meal> {
  const { data, error } = await neon
    .from('meals')
    .insert({ ...meal, user_id: userId })
    .select()
    .single()
  if (error) throw error
  return data as Meal
}

export async function updateMeal(id: string, patch: MealPatch): Promise<Meal> {
  const { data, error } = await neon.from('meals').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data as Meal
}

export async function deleteMeal(meal: Pick<Meal, 'id' | 'photo_path'>): Promise<void> {
  // Storage objects are not removed by DB cascades (Q16), so remove the photo explicitly.
  if (meal.photo_path) await removePhotoObject(meal.id)
  const { error } = await neon.from('meals').delete().eq('id', meal.id)
  if (error) throw error
}

// ------------------------------------------------------------------ photos
export async function uploadPhoto(mealId: string, blob: Blob): Promise<string> {
  const path = await uploadPhotoObject(mealId, blob)
  const { error } = await neon.from('meals').update({ photo_path: path }).eq('id', mealId)
  if (error) throw error
  return path
}

/** Short-lived view URL. The function derives the object from the caller's id and the meal id. */
export async function signedPhotoUrl(mealId: string): Promise<string> {
  const res = await callFunction('photos', mealId)
  if (!res.ok) throw new Error('photo unavailable')
  return (await res.json()).url
}

/** Storage only — no meal row yet. Called right after capture; Save later just references the path. */
export async function uploadPhotoObject(mealId: string, blob: Blob): Promise<string> {
  const res = await callFunction('photos', mealId, {
    method: 'PUT',
    headers: { 'content-type': 'image/jpeg' },
    body: blob,
  })
  if (!res.ok) throw new Error('upload failed')
  return (await res.json()).path
}

export async function removePhotoObject(mealId: string): Promise<void> {
  await callFunction('photos', mealId, { method: 'DELETE' }).catch(() => undefined) // best-effort
}

// ------------------------------------------------------------------ settings
export async function getSettings(userId: string): Promise<Settings> {
  const { data, error } = await neon
    .from('user_settings')
    .select('units')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return (data as Settings | null) ?? DEFAULT_SETTINGS
}

export async function saveSettings(userId: string, patch: Partial<Settings>): Promise<Settings> {
  const { data, error } = await neon
    .from('user_settings')
    .upsert({ user_id: userId, ...patch })
    .select('units')
    .single()
  if (error) throw error
  return data as Settings
}

// ------------------------------------------------------------------ scan usage
export async function getScanUsage(userId: string, utcDate: string): Promise<number> {
  const { data, error } = await neon
    .from('scan_counters')
    .select('*') // not 'count': PostgREST reads that as the row-count aggregate
    .eq('user_id', userId)
    .eq('date', utcDate)
    .maybeSingle()
  if (error) throw error
  return data?.count ?? 0
}
