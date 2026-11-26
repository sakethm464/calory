import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { photoPath, removePhotoObject, scanPhoto, ScanError, uploadPhotoObject } from '../lib/api'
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
type UploadStatus = 'idle' | 'uploading' | 'done' | 'error'

/** Drafts older than this are discarded on the Photo screen (the nightly sweep removes orphans after 3 days). */
export const DRAFT_MAX_AGE_MS = 48 * 60 * 60 * 1000

interface ScanState {
  // ---- in-memory only
  blob: Blob | null
  thumbUrl: string | null
  status: Status
  error: ScanError['code'] | null
  controller: AbortController | null
  upload: UploadStatus
  uploadPromise: Promise<void> | null
  /** Meal saved without its photo (upload failed twice): Detail offers "Retry upload". */
  pendingUpload: { mealId: string; blob: Blob } | null

  // ---- persisted (localStorage) so an unsaved meal survives a reload
  draft: Draft | null
  mealId: string | null
  photoPath: string | null
  userId: string | null
  startedAt: number | null

  setPhoto: (blob: Blob, userId: string) => void
  startScan: () => Promise<void>
  cancel: () => void
  startManual: (userId: string) => void
  patchDraft: (patch: Partial<Draft>) => void
  setPendingUpload: (p: ScanState['pendingUpload']) => void
  /** Resolves with the stored photo path (retrying a failed upload once), or null if there is no photo. */
  ensurePhotoUploaded: () => Promise<string | null>
  /** Abandon the in-progress meal: clears state and deletes any uploaded photo. */
  discard: () => Promise<void>
  /** Clear state after a successful save (the photo now belongs to the meal — don't delete it). */
  reset: () => void
}

const emptyDraft = (mealId: string, source: MealSource): Draft => ({
  mealId,
  label: '',
  calories: null,
  confidence: null,
  ingredients: [],
  macros: { ...EMPTY_MACROS },
  notes: '',
  source,
  model: null,
})

/** Delete the object once any in-flight upload has settled (the path is deterministic). */
function removeAfter(userId: string, mealId: string, inflight: Promise<void> | null) {
  void (inflight ?? Promise.resolve()).then(() => removePhotoObject(photoPath(userId, mealId)))
}

const CLEARED = {
  blob: null,
  thumbUrl: null,
  draft: null,
  status: 'idle' as Status,
  error: null,
  controller: null,
  upload: 'idle' as UploadStatus,
  uploadPromise: null,
  mealId: null,
  photoPath: null,
  startedAt: null,
}

export const useScanStore = create<ScanState>()(
  persist(
    (set, get) => {
      const beginUpload = (blob: Blob, userId: string, mealId: string) => {
        const promise = uploadPhotoObject(userId, mealId, blob)
          .then((path) => {
            if (get().mealId === mealId) set({ photoPath: path, upload: 'done' })
          })
          .catch(() => {
            if (get().mealId === mealId) set({ upload: 'error' })
          })
        set({ upload: 'uploading', uploadPromise: promise })
      }

      return {
        ...CLEARED,
        pendingUpload: null,
        userId: null,

        setPhoto: (blob, userId) => {
          const prev = get()
          if (prev.thumbUrl) URL.revokeObjectURL(prev.thumbUrl)
          // Retake: the previous capture's upload is now garbage.
          if (prev.mealId && prev.userId) removeAfter(prev.userId, prev.mealId, prev.uploadPromise)

          const mealId = crypto.randomUUID()
          set({
            ...CLEARED,
            blob,
            thumbUrl: URL.createObjectURL(blob),
            mealId,
            userId,
            startedAt: Date.now(),
          })
          beginUpload(blob, userId, mealId) // runs in parallel with the scan
        },

        startScan: async () => {
          const { blob, mealId } = get()
          if (!blob || !mealId) return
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
                mealId,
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
        startManual: (userId) => {
          get().controller?.abort()
          const mealId = get().mealId ?? crypto.randomUUID()
          set({
            draft: emptyDraft(mealId, 'manual'),
            mealId,
            userId: get().userId ?? userId,
            startedAt: get().startedAt ?? Date.now(),
            status: 'done',
            error: null,
            controller: null,
          })
        },

        patchDraft: (patch) => set((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : s)),
        setPendingUpload: (pendingUpload) => set({ pendingUpload }),

        ensurePhotoUploaded: async () => {
          const s = get()
          if (!s.blob && !s.photoPath) return null
          await s.uploadPromise
          if (get().photoPath) return get().photoPath
          // First attempt failed (or we resumed without it): one retry from the in-memory blob.
          const { blob, userId, mealId } = get()
          if (!blob || !userId || !mealId) return null
          try {
            const path = await uploadPhotoObject(userId, mealId, blob)
            set({ photoPath: path, upload: 'done' })
            return path
          } catch {
            set({ upload: 'error' })
            return null
          }
        },

        discard: async () => {
          const { userId, mealId, uploadPromise, controller, thumbUrl } = get()
          controller?.abort()
          if (thumbUrl) URL.revokeObjectURL(thumbUrl)
          set({ ...CLEARED })
          if (userId && mealId) removeAfter(userId, mealId, uploadPromise)
        },

        reset: () => {
          const { thumbUrl, controller } = get()
          controller?.abort()
          if (thumbUrl) URL.revokeObjectURL(thumbUrl)
          set({ ...CLEARED })
        },
      }
    },
    {
      name: 'calory-scan',
      partialize: (s) => ({
        draft: s.draft,
        mealId: s.mealId,
        photoPath: s.photoPath,
        userId: s.userId,
        startedAt: s.startedAt,
      }),
    },
  ),
)
