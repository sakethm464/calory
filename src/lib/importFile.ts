// Pure validation of backup files (no Supabase import, so it is unit-testable in Node).
import { z } from 'zod'
import { ingredientSchema, macrosSchema } from '../../supabase/functions/_shared/scanSchema'
import type { Settings } from '../types/meal'

export const EXPORT_MEAL_CAP = 1000
export const SCHEMA_VERSION = 1

const mealRow = z.object({
  id: z.string().uuid(),
  label: z.string().trim().min(1).max(200),
  calories: z.number().int().nonnegative(),
  confidence: z.number().min(0).max(1).nullable().default(null),
  ingredients: z.array(ingredientSchema).default([]),
  macros: macrosSchema.nullish().transform((m) => m ?? { protein_g: null, carbs_g: null, fat_g: null }),
  notes: z.string().nullable().default(null),
  source: z.enum(['photo', 'manual']),
  model: z.string().nullable().default(null),
  created_at: z.string().datetime({ offset: true }).optional(),
})

export const importFileSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  meals: z.array(z.unknown()),
  photos: z.record(z.string(), z.string()).default({}),
  settings: z
    .object({ units: z.enum(['kcal', 'kj']), photo_retention_days: z.number().int().min(1).max(365) })
    .partial()
    .optional(),
})

export interface ParsedImport {
  meals: z.infer<typeof mealRow>[]
  photos: Record<string, string>
  settings?: Partial<Settings>
}

export type ParseResult =
  | { ok: true; data: ParsedImport }
  | { ok: false; error: string; badRows: { index: number; reason: string }[] }

/** Validates the whole file first; any problem refuses the import (failure #12). */
export function parseImport(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: "That file isn't valid JSON.", badRows: [] }
  }
  const head = importFileSchema.safeParse(raw)
  if (!head.success) {
    const v = (raw as { schema_version?: unknown })?.schema_version
    return {
      ok: false,
      error:
        v !== undefined && v !== SCHEMA_VERSION
          ? `Unsupported backup version (${String(v)}).`
          : "That doesn't look like a Calory backup.",
      badRows: [],
    }
  }
  const meals: ParsedImport['meals'] = []
  const badRows: { index: number; reason: string }[] = []
  head.data.meals.forEach((row, index) => {
    const r = mealRow.safeParse(row)
    if (r.success) meals.push(r.data)
    else badRows.push({ index, reason: r.error.issues[0]?.message ?? 'invalid row' })
  })
  if (badRows.length) return { ok: false, error: `${badRows.length} meal(s) are invalid. Nothing was imported.`, badRows }
  if (meals.length > EXPORT_MEAL_CAP) {
    return { ok: false, error: `Backup has more than ${EXPORT_MEAL_CAP} meals.`, badRows: [] }
  }
  return { ok: true, data: { meals, photos: head.data.photos, settings: head.data.settings } }
}
