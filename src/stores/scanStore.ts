import { create } from 'zustand'
import { scanPhoto, ScanError } from '../lib/api'
import { queryClient } from '../lib/queryClient'
import { queryKeys } from '../lib/queryKeys'
import { utcToday } from '../lib/dates'
import { EMPTY_MACROS } from '../../supabase/functions/_shared/scanSchema'
import type { Ingredient, Macros, MealSource } from '../types/meal'

export interface Draft {
  mealId: string
  label: string
  calories: number | null
  confidence: number | null
  ingredients: Ingredient[]
  macros: Macros
  notes: string
  source: MealSource
  model: string | null
}

type Status = 'idle' | 'scanning' | 'error' | 'done'

interface ScanState {
  blob: Blob | null
  thumbUrl: string | null
  draft: Draft | null
  status: Status
  error: ScanError['code'] | null
  /** Meal saved but photo upload failed: keep the blob so Detail can offer "Retry upload" (in memory only). */
  pendingUpload: { mealId: string; blob: Blob } | null
  controller: AbortController | null

  setPhoto: (blob: Blob) => void
  startScan: () => Promise<void>
  cancel: () => void
  startManual: () => void
  patchDraft: (patch: Partial<Draft>) => void
  setPendingUpload: (p: ScanState['pendingUpload']) => void
  reset: () => void
}

const emptyDraft = (source: MealSource): Draft => ({
  mealId: crypto.randomUUID(),
  label: '',
  calories: null,
  confidence: null,
  ingredients: [],
  macros: { ...EMPTY_MACROS },
  notes: '',
  source,
  model: null,
})

export const useScanStore = create<ScanState>()((set, get) => ({
  blob: null,
  thumbUrl: null,
  draft: null,
  status: 'idle',
  error: null,
  pendingUpload: null,
  controller: null,

  setPhoto: (blob) => {
    const prev = get().thumbUrl
    if (prev) URL.revokeObjectURL(prev)
    set({ blob, thumbUrl: URL.createObjectURL(blob), draft: null, status: 'idle', error: null })
  },

  startScan: async () => {
    const { blob } = get()
    if (!blob) return
    get().controller?.abort()
    const controller = new AbortController()
    set({ status: 'scanning', error: null, controller })
    try {
      const res = await scanPhoto(blob, controller.signal)
      const r = res.result
      set({
        status: 'done',
        controller: null,
        draft: {
          mealId: crypto.randomUUID(),
          label: r.label,
          calories: r.calories_kcal,
          confidence: r.confidence,
          ingredients: r.ingredients,
          macros: r.macros,
          notes: '',
          source: 'photo',
          model: res.model,
        },
      })
    } catch (e) {
      if (controller.signal.aborted) return // cancelled by the user
      set({ status: 'error', controller: null, error: e instanceof ScanError ? e.code : 'ai_failed' })
    } finally {
      void queryClient.invalidateQueries({ queryKey: queryKeys.scanUsage(utcToday()) })
    }
  },

  cancel: () => {
    get().controller?.abort()
    set({ status: 'idle', controller: null })
  },

  /** "Enter manually": Result pre-filled with the photo (if any), empty fields, source 'manual'. */
  startManual: () => {
    get().controller?.abort()
    set({ draft: emptyDraft('manual'), status: 'done', error: null, controller: null })
  },

  patchDraft: (patch) => set((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : s)),
  setPendingUpload: (pendingUpload) => set({ pendingUpload }),

  reset: () => {
    const { thumbUrl, controller } = get()
    controller?.abort()
    if (thumbUrl) URL.revokeObjectURL(thumbUrl)
    set({ blob: null, thumbUrl: null, draft: null, status: 'idle', error: null, controller: null })
  },
}))
