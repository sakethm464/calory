// All Supabase access in one place. Functions throw on error; callers (TanStack Query) handle it.
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import {
  scanResultSchema,
  type ScanErrorCode,
  type ScanResponse,
} from '../../supabase/functions/_shared/scanSchema'
import { rangeStart } from './dates'
import { blobToBase64 } from './image/preprocess'
import type { MealFilters } from './queryKeys'
import { supabase } from './supabase'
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
  const { data, error } = await supabase.functions.invoke('scan', { body: { image_base64 }, signal })
  if (error) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      throw new ScanError((body?.error as ScanErrorCode) ?? 'ai_failed')
    }
    if (error instanceof FunctionsFetchError) throw new ScanError('network')
    throw new ScanError('ai_failed')
  }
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
  let q = supabase.from('meals').select('*').order('created_at', { ascending: false }).limit(PAGE_SIZE)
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
  const { data, error } = await supabase.from('meals').select('*').eq('id', id).single()
  if (error) throw error
  return data as Meal
}

export async function insertMeal(meal: NewMeal, userId: string): Promise<Meal> {
  const { data, error } = await supabase
    .from('meals')
    .insert({ ...meal, user_id: userId })
    .select()
    .single()
  if (error) throw error
  return data as Meal
}

export async function updateMeal(id: string, patch: MealPatch): Promise<Meal> {
  const { data, error } = await supabase.from('meals').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data as Meal
}

export async function deleteMeal(meal: Pick<Meal, 'id' | 'photo_path'>): Promise<void> {
  // Storage objects are not removed by DB cascades (Q16), so remove the photo explicitly.
  if (meal.photo_path) await supabase.storage.from('meal-photos').remove([meal.photo_path])
  const { error } = await supabase.from('meals').delete().eq('id', meal.id)
  if (error) throw error
}

// ------------------------------------------------------------------ photos
export const photoPath = (userId: string, mealId: string) => `${userId}/${mealId}.jpg`

export async function uploadPhoto(userId: string, mealId: string, blob: Blob): Promise<string> {
  const path = photoPath(userId, mealId)
  const { error } = await supabase.storage
    .from('meal-photos')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw error
  const { error: upError } = await supabase.from('meals').update({ photo_path: path }).eq('id', mealId)
  if (upError) throw upError
  return path
}

export async function signedPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('meal-photos').createSignedUrl(path, 3600)
  if (error) throw error
  return data.signedUrl
}

// ------------------------------------------------------------------ settings
export async function getSettings(userId: string): Promise<Settings> {
  const { data, error } = await supabase
    .from('user_settings')
    .select('units, photo_retention_days')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return (data as Settings | null) ?? DEFAULT_SETTINGS
}

export async function saveSettings(userId: string, patch: Partial<Settings>): Promise<Settings> {
  const { data, error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, ...patch })
    .select('units, photo_retention_days')
    .single()
  if (error) throw error
  return data as Settings
}

// ------------------------------------------------------------------ scan usage
export async function getScanUsage(userId: string, utcDate: string): Promise<number> {
  const { data, error } = await supabase
    .from('scan_counters')
    .select('count')
    .eq('user_id', userId)
    .eq('date', utcDate)
    .maybeSingle()
  if (error) throw error
  return data?.count ?? 0
}

// ------------------------------------------------------------------ upload-at-capture
/** Storage only — no meal row yet. Called right after capture; Save later just references the path. */
export async function uploadPhotoObject(userId: string, mealId: string, blob: Blob): Promise<string> {
  const path = photoPath(userId, mealId)
  const { error } = await supabase.storage
    .from('meal-photos')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw error
  return path
}

export async function removePhotoObject(path: string): Promise<void> {
  await supabase.storage.from('meal-photos').remove([path]) // best-effort; nightly sweep catches leftovers
}
