import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  uploadPhotoObject: vi.fn(),
  removePhotoObject: vi.fn(),
  scanPhoto: vi.fn(),
  photoPath: (u: string, m: string) => `${u}/${m}.jpg`,
  ScanError: class ScanError extends Error {
    code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  },
}))
vi.mock('../lib/api', () => api)
vi.mock('../lib/queryClient', () => ({ queryClient: { invalidateQueries: vi.fn() } }))

vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:thumb')
vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)

const { useScanStore } = await import('./scanStore')
const blob = new Blob(['x'], { type: 'image/jpeg' })
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(async () => {
  await useScanStore.getState().discard()
  vi.clearAllMocks()
  api.uploadPhotoObject.mockImplementation(async (u: string, m: string) => `${u}/${m}.jpg`)
  api.removePhotoObject.mockResolvedValue(undefined)
})

describe('upload at capture', () => {
  it('uploads right after capture under {user}/{meal}.jpg', async () => {
    useScanStore.getState().setPhoto(blob, 'u1')
    const { mealId } = useScanStore.getState()
    expect(api.uploadPhotoObject).toHaveBeenCalledWith('u1', mealId, blob)
    await useScanStore.getState().uploadPromise
    expect(useScanStore.getState()).toMatchObject({ upload: 'done', photoPath: `u1/${mealId}.jpg` })
  })

  it('scan result reuses the capture meal id', async () => {
    api.scanPhoto.mockResolvedValue({
      model: 'm',
      result: { label: 'Rice', calories_kcal: 200, confidence: 0.9, ingredients: [], macros: { protein_g: null, carbs_g: null, fat_g: null } },
      usage: { used: 1, limit: 50 },
    })
    useScanStore.getState().setPhoto(blob, 'u1')
    await useScanStore.getState().startScan()
    const s = useScanStore.getState()
    expect(s.draft?.mealId).toBe(s.mealId)
    expect(s.status).toBe('done')
  })

  it('ensurePhotoUploaded retries a failed upload once', async () => {
    api.uploadPhotoObject.mockRejectedValueOnce(new Error('net'))
    useScanStore.getState().setPhoto(blob, 'u1')
    const path = await useScanStore.getState().ensurePhotoUploaded()
    expect(api.uploadPhotoObject).toHaveBeenCalledTimes(2)
    expect(path).toBe(`u1/${useScanStore.getState().mealId}.jpg`)
  })

  it('returns null (meal saved without photo) when the retry also fails', async () => {
    api.uploadPhotoObject.mockRejectedValue(new Error('net'))
    useScanStore.getState().setPhoto(blob, 'u1')
    expect(await useScanStore.getState().ensurePhotoUploaded()).toBeNull()
    expect(useScanStore.getState().upload).toBe('error')
  })

  it('manual entry without a photo has nothing to upload', async () => {
    useScanStore.getState().startManual('u1')
    expect(await useScanStore.getState().ensurePhotoUploaded()).toBeNull()
    expect(api.uploadPhotoObject).not.toHaveBeenCalled()
  })
})

describe('cleanup', () => {
  it('discard deletes the uploaded photo and clears state', async () => {
    useScanStore.getState().setPhoto(blob, 'u1')
    const { mealId } = useScanStore.getState()
    await useScanStore.getState().discard()
    await flush()
    expect(api.removePhotoObject).toHaveBeenCalledWith(`u1/${mealId}.jpg`)
    expect(useScanStore.getState()).toMatchObject({ mealId: null, draft: null, blob: null })
  })

  it('retake deletes the previous capture\'s photo', async () => {
    useScanStore.getState().setPhoto(blob, 'u1')
    const first = useScanStore.getState().mealId
    useScanStore.getState().setPhoto(blob, 'u1')
    await flush()
    expect(api.removePhotoObject).toHaveBeenCalledWith(`u1/${first}.jpg`)
    expect(useScanStore.getState().mealId).not.toBe(first)
  })

  it('reset (after save) keeps the photo', async () => {
    useScanStore.getState().setPhoto(blob, 'u1')
    await useScanStore.getState().uploadPromise
    useScanStore.getState().reset()
    await flush()
    expect(api.removePhotoObject).not.toHaveBeenCalled()
  })
})
