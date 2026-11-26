export interface MealFilters {
  q: string
  range: 'all' | 'today' | 'week' | 'month'
  kcalMax: number | null
  source: 'all' | 'photo' | 'manual'
}

export const queryKeys = {
  session: ['session'] as const,
  settings: ['settings'] as const,
  meals: (filters?: MealFilters) => (filters ? (['meals', filters] as const) : (['meals'] as const)),
  meal: (id: string) => ['meal', id] as const,
  photoUrl: (path: string) => ['photo-url', path] as const,
  scanUsage: (date: string) => ['scan-usage', date] as const,
}
