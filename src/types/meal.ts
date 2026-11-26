import type { Ingredient, Macros } from '../../supabase/functions/_shared/scanSchema'

export type { Ingredient, Macros }
export type MealSource = 'photo' | 'manual'
export type Units = 'kcal' | 'kj'

export interface Meal {
  id: string
  user_id: string
  created_at: string
  updated_at: string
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

/** Fields the user (or AI) can change after creation. */
export type MealPatch = Partial<
  Pick<Meal, 'label' | 'calories' | 'ingredients' | 'macros' | 'notes'>
>

export interface Settings {
  units: Units
  photo_retention_days: number
}

export const DEFAULT_SETTINGS: Settings = { units: 'kcal', photo_retention_days: 7 }
export const RETENTION_OPTIONS = [1, 3, 7, 30] as const
export const DAILY_SCAN_LIMIT = 50
