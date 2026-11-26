import { describe, expect, it } from 'vitest'
import { parseImport } from './importFile'

const id = '0b6f5a4e-3f6a-4a53-9d0e-0a1b2c3d4e5f'
const meal = { id, label: 'Pad thai', calories: 780, source: 'photo' }
const file = (over: object = {}) => JSON.stringify({ schema_version: 1, meals: [meal], photos: {}, ...over })

describe('parseImport', () => {
  it('accepts a valid backup and fills defaults', () => {
    const r = parseImport(file())
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.meals[0].macros).toEqual({ protein_g: null, carbs_g: null, fat_g: null })
      expect(r.data.meals[0].ingredients).toEqual([])
    }
  })
  it('refuses malformed JSON', () => {
    const r = parseImport('{nope')
    expect(r.ok).toBe(false)
  })
  it('refuses a schema_version mismatch', () => {
    const r = parseImport(file({ schema_version: 2 }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/version/)
  })
  it('refuses the whole file and lists bad rows', () => {
    const r = parseImport(file({ meals: [meal, { ...meal, calories: -1 }, { ...meal, id: 'x' }] }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.badRows.map((b) => b.index)).toEqual([1, 2])
  })
  it('ignores a claimed user_id in rows', () => {
    const r = parseImport(file({ meals: [{ ...meal, user_id: 'someone-else' }] }))
    expect(r.ok && 'user_id' in r.data.meals[0]).toBe(false)
  })
})
