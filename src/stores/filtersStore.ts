import { create } from 'zustand'
import type { MealFilters } from '../lib/queryKeys'

interface FiltersState extends MealFilters {
  set: (patch: Partial<MealFilters>) => void
  clear: () => void
}

const initial: MealFilters = { q: '', range: 'all', kcalMax: null, source: 'all' }

export const useFiltersStore = create<FiltersState>()((set) => ({
  ...initial,
  set: (patch) => set(patch),
  clear: () => set(initial),
}))
