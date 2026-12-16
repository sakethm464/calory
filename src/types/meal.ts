import type { Ingredient, Macros } from '../../functions/shared/scanSchema'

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
}

export const DEFAULT_SETTINGS: Settings = { units: 'kcal' }
export const DAILY_SCAN_LIMIT = 50
