import type { Ingredient } from '../types/meal'

/** Parse a user-typed non-negative number; null for blank, undefined for invalid. */
export function parseAmount(text: string, decimals = 1): number | null | undefined {
  const t = text.trim()
  if (t === '') return null
  const n = Number(t.replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return undefined
  const f = 10 ** decimals
  return Math.round(n * f) / f
}

/** "Chicken 180g" → {name:'Chicken', grams:180}. kcal stays null (user can't enter it here). */
export function parseIngredient(text: string): Ingredient | null {
  const m = text.trim().match(/^(.*?)(?:\s+(\d+(?:[.,]\d+)?)\s*g)?$/i)
  const name = m?.[1]?.trim()
  if (!name) return null
  return { name: name.slice(0, 80), grams: m?.[2] ? Number(m[2].replace(',', '.')) : null, kcal: null }
}
