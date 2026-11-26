import { describe, expect, it } from 'vitest'
import { parseAmount, parseIngredient } from './parse'

describe('parseAmount', () => {
  it('blank → null', () => expect(parseAmount('  ')).toBeNull())
  it('rounds to decimals', () => expect(parseAmount('12.345')).toBe(12.3))
  it('accepts comma decimals', () => expect(parseAmount('4,5')).toBe(4.5))
  it('rejects negatives and junk', () => {
    expect(parseAmount('-3')).toBeUndefined()
    expect(parseAmount('abc')).toBeUndefined()
  })
  it('integers when decimals = 0', () => expect(parseAmount('620.6', 0)).toBe(621))
})

describe('parseIngredient', () => {
  it('splits name and grams', () => expect(parseIngredient('Brown rice 120g')).toEqual({ name: 'Brown rice', grams: 120, kcal: null }))
  it('name only', () => expect(parseIngredient('Mixed greens')).toEqual({ name: 'Mixed greens', grams: null, kcal: null }))
  it('empty → null', () => expect(parseIngredient('   ')).toBeNull())
})
