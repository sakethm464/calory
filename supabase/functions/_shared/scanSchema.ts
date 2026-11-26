// Shared by the browser (Vite) and the `scan` edge function (Deno, via deno.json import map).
// Must not touch Deno/DOM globals.
import { z } from 'zod'

const nullableAmount = z
  .number()
  .finite()
  .nonnegative()
  .nullish()
  .transform((v) => v ?? null)

export const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(80),
  grams: nullableAmount,
  kcal: nullableAmount,
})

export const macrosSchema = z.object({
  protein_g: nullableAmount,
  carbs_g: nullableAmount,
  fat_g: nullableAmount,
})

/** Shape Gemini must return (docs/backend.md → Prompt + response schema). */
export const scanResultSchema = z.object({
  label: z.string().trim().min(1).max(80),
  calories_kcal: z.number().finite().nonnegative().max(100000).transform((n) => Math.round(n)),
  confidence: z
    .number()
    .finite()
    .transform((n) => Math.min(1, Math.max(0, n))),
  ingredients: z.array(ingredientSchema).max(30).default([]),
  macros: macrosSchema.nullish().transform((m) => m ?? { protein_g: null, carbs_g: null, fat_g: null }),
})

export type Ingredient = z.infer<typeof ingredientSchema>
export type Macros = z.infer<typeof macrosSchema>
export type ScanResult = z.infer<typeof scanResultSchema>

export const EMPTY_MACROS: Macros = { protein_g: null, carbs_g: null, fat_g: null }

/** Response envelope returned by the `scan` function. */
export interface ScanResponse {
  result: ScanResult
  model: string
  usage: { used: number; limit: number }
}

export type ScanErrorCode =
  | 'unauthorized'
  | 'bad_request'
  | 'too_large'
  | 'user_cap' // per-user daily cap hit
  | 'ai_quota' // Gemini rate limit
  | 'ai_failed' // upstream error / unparseable output
  | 'unavailable'

// ---- Sanity checks (architecture.md failure #2) ---------------------------------------------
export const SANITY = { maxCalories: 3000, maxMacroGrams: 300, macroKcalTolerance: 0.5 } as const

/** Human-readable reasons a result looks unusual. Empty array = looks fine. */
export function sanityFlags(r: {
  calories: number | null
  macros: Macros
}): string[] {
  const flags: string[] = []
  if (r.calories !== null && r.calories > SANITY.maxCalories) {
    flags.push(`${r.calories} kcal is very high for one meal`)
  }
  const { protein_g: p, carbs_g: c, fat_g: f } = r.macros
  if ([p, c, f].some((g) => g !== null && g > SANITY.maxMacroGrams)) {
    flags.push('A macro value is over 300 g')
  }
  if (r.calories && p !== null && c !== null && f !== null) {
    const kcal = 4 * p + 4 * c + 9 * f
    if (Math.abs(kcal - r.calories) / r.calories > SANITY.macroKcalTolerance) {
      flags.push("Macros don't add up to the calorie total")
    }
  }
  return flags
}

// ---- Confidence (docs/frontend.md → Result screen & confidence) ------------------------------
export function confidenceStars(c: number): 1 | 2 | 3 | 4 | 5 {
  if (c >= 0.8) return 5
  if (c >= 0.6) return 4
  if (c >= 0.4) return 3
  if (c >= 0.2) return 2
  return 1
}

export function confidenceLabel(stars: number): 'High' | 'Medium' | 'Low' {
  return stars >= 4 ? 'High' : stars === 3 ? 'Medium' : 'Low'
}
