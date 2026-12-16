import { describe, expect, it } from 'vitest'
import { confidenceLabel, confidenceStars, sanityFlags, scanResultSchema } from './scanSchema.ts'

const good = {
  label: 'Grilled chicken bowl',
  calories_kcal: 620.4,
  confidence: 0.85,
  ingredients: [{ name: 'Chicken', grams: 180, kcal: 297 }, { name: 'Greens' }],
  macros: { protein_g: 42, carbs_g: 58, fat_g: 18 },
}

describe('scanResultSchema', () => {
  it('accepts a well-formed result, rounds kcal and fills missing nulls', () => {
    const r = scanResultSchema.parse(good)
    expect(r.calories_kcal).toBe(620)
    expect(r.ingredients[1]).toEqual({ name: 'Greens', grams: null, kcal: null })
  })
  it('defaults missing macros to all-null', () => {
    const { macros: _m, ...rest } = good
    expect(scanResultSchema.parse(rest).macros).toEqual({ protein_g: null, carbs_g: null, fat_g: null })
  })
  it('clamps confidence into 0..1', () => {
    expect(scanResultSchema.parse({ ...good, confidence: 1.4 }).confidence).toBe(1)
  })
  it('rejects negatives and missing label', () => {
    expect(scanResultSchema.safeParse({ ...good, calories_kcal: -5 }).success).toBe(false)
    expect(scanResultSchema.safeParse({ ...good, macros: { protein_g: -1 } }).success).toBe(false)
    expect(scanResultSchema.safeParse({ ...good, label: '' }).success).toBe(false)
  })
})

describe('sanityFlags', () => {
  const m = { protein_g: 42, carbs_g: 58, fat_g: 18 }
  it('is quiet for a plausible meal', () => {
    expect(sanityFlags({ calories: 562, macros: m })).toEqual([])
  })
  it('flags huge calories', () => {
    expect(sanityFlags({ calories: 50000, macros: m }).length).toBeGreaterThan(0)
  })
  it('flags macros that do not match calories', () => {
    expect(sanityFlags({ calories: 100, macros: m })).toContain("Macros don't add up to the calorie total")
  })
  it('ignores null macros', () => {
    expect(sanityFlags({ calories: 500, macros: { protein_g: null, carbs_g: null, fat_g: null } })).toEqual([])
  })
})

describe('confidence', () => {
  it('maps thresholds to stars', () => {
    expect([0.9, 0.8, 0.6, 0.4, 0.2, 0.1].map(confidenceStars)).toEqual([5, 5, 4, 3, 2, 1])
  })
  it('labels', () => {
    expect([5, 4, 3, 2, 1].map(confidenceLabel)).toEqual(['High', 'High', 'Medium', 'Low', 'Low'])
  })
})
