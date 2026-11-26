import { describe, expect, it } from 'vitest'
import { centerSquare, fitLongEdge, guideCropInVideo } from './preprocess'

describe('preprocess geometry', () => {
  it('centre square of a landscape frame', () => {
    expect(centerSquare(1920, 1080)).toEqual({ x: 420, y: 0, w: 1080, h: 1080 })
  })
  it('caps the long edge at 1024 and keeps aspect', () => {
    expect(fitLongEdge(2000, 1000)).toEqual({ w: 1024, h: 512 })
  })
  it('never upscales', () => {
    expect(fitLongEdge(800, 600)).toEqual({ w: 800, h: 600 })
  })
  it('maps the guide square into video pixels (object-cover)', () => {
    // 1080x1920 portrait video shown in a 390x700 view: scale = max(390/1080, 700/1920)=0.3646
    const r = guideCropInVideo({ w: 1080, h: 1920 }, { w: 390, h: 700 }, 240)
    expect(r.w).toBe(r.h)
    expect(r.w).toBe(Math.round(240 / Math.max(390 / 1080, 700 / 1920)))
    expect(r.x + r.w / 2).toBeCloseTo(540, 0)
    expect(r.y + r.h / 2).toBeCloseTo(960, 0)
  })
})
