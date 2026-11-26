import { describe, expect, it } from 'vitest'
import { dayHeader, dayKey, rangeStart, startOfWeek, utcToday, withinRetention } from './dates'

describe('dates', () => {
  it('week starts on Monday', () => {
    // Wed 2026-11-25
    expect(startOfWeek(new Date(2026, 10, 25)).getDate()).toBe(23)
    // Sunday belongs to the previous Monday's week
    expect(startOfWeek(new Date(2026, 10, 29)).getDate()).toBe(23)
  })
  it('rangeStart', () => {
    const now = new Date(2026, 10, 25, 15, 30)
    expect(rangeStart('all', now)).toBeNull()
    expect(rangeStart('today', now)).toEqual(new Date(2026, 10, 25))
    expect(rangeStart('month', now)).toEqual(new Date(2026, 10, 1))
  })
  it('dayKey is local and zero padded', () => {
    expect(dayKey(new Date(2026, 0, 5, 12).toISOString())).toBe('2026-01-05')
  })
  it('dayHeader labels today and yesterday', () => {
    const now = new Date(2026, 10, 25, 12)
    expect(dayHeader('2026-11-25', now)).toMatch(/^Today/)
    expect(dayHeader('2026-11-24', now)).toBe('Yesterday')
  })
  it('utcToday', () => {
    expect(utcToday(new Date('2026-11-25T23:59:00Z'))).toBe('2026-11-25')
  })
  it('withinRetention', () => {
    const now = new Date('2026-11-25T00:00:00Z')
    expect(withinRetention('2026-11-20T00:00:00Z', 7, now)).toBe(true)
    expect(withinRetention('2026-11-10T00:00:00Z', 7, now)).toBe(false)
  })
})
