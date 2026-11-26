// TanStack Query hooks over src/lib/api.ts.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import * as api from '../lib/api'
import { ensureSession, type SessionInfo } from '../lib/auth'
import { utcToday, withinRetention } from '../lib/dates'
import { queryKeys, type MealFilters } from '../lib/queryKeys'
import { DEFAULT_SETTINGS, type Meal, type MealPatch, type Settings } from '../types/meal'

export function useSession() {
  return useQuery<SessionInfo>({ queryKey: queryKeys.session, queryFn: ensureSession, staleTime: Infinity })
}

/** Throws if used before the session gate has resolved (App guarantees it has). */
export function useUserId(): string {
  const { data } = useSession()
  if (!data) throw new Error('No session')
  return data.userId
}

export function useSettings() {
  const userId = useSession().data?.userId
  const q = useQuery({
    queryKey: queryKeys.settings,
    queryFn: () => api.getSettings(userId!),
    enabled: !!userId,
  })
  return { ...q, settings: q.data ?? DEFAULT_SETTINGS }
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  const userId = useUserId()
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => api.saveSettings(userId, patch),
    onMutate: async (patch) => {
      const prev = qc.getQueryData<Settings>(queryKeys.settings)
      qc.setQueryData<Settings>(queryKeys.settings, { ...(prev ?? DEFAULT_SETTINGS), ...patch })
      return { prev }
    },
    onError: (_e, _p, ctx) => ctx?.prev && qc.setQueryData(queryKeys.settings, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.settings }),
  })
}

export function useMeals(filters: MealFilters) {
  return useInfiniteQuery({
    queryKey: queryKeys.meals(filters),
    queryFn: ({ pageParam }) => api.listMeals(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) =>
      last.length === api.PAGE_SIZE ? last[last.length - 1].created_at : undefined,
  })
}

export function useMeal(id: string) {
  return useQuery({ queryKey: queryKeys.meal(id), queryFn: () => api.getMeal(id) })
}

export function useSaveMeal() {
  const qc = useQueryClient()
  const userId = useUserId()
  return useMutation({
    mutationFn: (meal: api.NewMeal) => api.insertMeal(meal, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.meals() }),
  })
}

export function useUploadPhoto() {
  const qc = useQueryClient()
  const userId = useUserId()
  return useMutation({
    mutationFn: ({ mealId, blob }: { mealId: string; blob: Blob }) => api.uploadPhoto(userId, mealId, blob),
    onSuccess: (_p, v) => {
      qc.invalidateQueries({ queryKey: queryKeys.meal(v.mealId) })
      qc.invalidateQueries({ queryKey: queryKeys.meals() })
    },
  })
}

export function useUpdateMeal(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patch: MealPatch) => api.updateMeal(id, patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: queryKeys.meal(id) })
      const prev = qc.getQueryData<Meal>(queryKeys.meal(id))
      if (prev) qc.setQueryData<Meal>(queryKeys.meal(id), { ...prev, ...patch })
      return { prev }
    },
    onError: (_e, _p, ctx) => ctx?.prev && qc.setQueryData(queryKeys.meal(id), ctx.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.meal(id) })
      qc.invalidateQueries({ queryKey: queryKeys.meals() })
    },
  })
}

export function useDeleteMeal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (meal: Pick<Meal, 'id' | 'photo_path'>) => api.deleteMeal(meal),
    onSuccess: (_d, meal) => {
      qc.removeQueries({ queryKey: queryKeys.meal(meal.id) })
      qc.invalidateQueries({ queryKey: queryKeys.meals() })
    },
  })
}

/** Signed URL for a private photo, only while inside the retention window. */
export function usePhotoUrl(meal: Pick<Meal, 'photo_path' | 'created_at'> | undefined, retentionDays: number) {
  const path = meal?.photo_path
  const live = !!path && !!meal && withinRetention(meal.created_at, retentionDays)
  return useQuery({
    queryKey: queryKeys.photoUrl(path ?? ''),
    queryFn: () => api.signedPhotoUrl(path!),
    enabled: live,
    staleTime: 50 * 60 * 1000,
  })
}

export function useScanUsage() {
  const userId = useSession().data?.userId
  const date = utcToday()
  return useQuery({
    queryKey: queryKeys.scanUsage(date),
    queryFn: () => api.getScanUsage(userId!, date),
    enabled: !!userId,
  })
}
