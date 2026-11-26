// On-device photo prep (docs/frontend.md → Image capture & preprocessing).
// Crop → downscale to 1024px long edge → JPEG q0.85. Re-encoding through a canvas drops all
// EXIF (GPS, device tags) because canvas output carries no metadata.

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const MAX_EDGE = 1024
export const JPEG_QUALITY = 0.85

/** Largest centred square inside a w×h source. */
export function centerSquare(w: number, h: number): Rect {
  const s = Math.min(w, h)
  return { x: Math.round((w - s) / 2), y: Math.round((h - s) / 2), w: s, h: s }
}

/**
 * Crop rect for the on-screen framing guide, mapped back to video pixels.
 * The <video> is rendered object-cover inside `view`; the guide is a square of `guide` css px
 * centred in the view.
 */
export function guideCropInVideo(
  video: { w: number; h: number },
  view: { w: number; h: number },
  guide: number,
): Rect {
  const scale = Math.max(view.w / video.w, view.h / video.h) // object-fit: cover
  const side = Math.min(guide / scale, video.w, video.h)
  const cx = video.w / 2
  const cy = video.h / 2
  return { x: Math.round(cx - side / 2), y: Math.round(cy - side / 2), w: Math.round(side), h: Math.round(side) }
}

/** Output size with the long edge capped (never upscales). */
export function fitLongEdge(w: number, h: number, max = MAX_EDGE): { w: number; h: number } {
  const long = Math.max(w, h)
  if (long <= max) return { w, h }
  const k = max / long
  return { w: Math.round(w * k), h: Math.round(h * k) }
}

export async function preprocess(source: CanvasImageSource, srcW: number, srcH: number, crop?: Rect): Promise<Blob> {
  const rect = crop ?? centerSquare(srcW, srcH)
  const out = fitLongEdge(rect.w, rect.h)
  const canvas = document.createElement('canvas')
  canvas.width = out.w
  canvas.height = out.h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, out.w, out.h)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode failed'))), 'image/jpeg', JPEG_QUALITY),
  )
}

/** Gallery / file-picker path. `from-image` applies EXIF orientation before it is stripped. */
export async function preprocessFile(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    return await preprocess(bmp, bmp.width, bmp.height)
  } finally {
    bmp.close()
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(bin)
}
