import { describe, expect, it } from 'vitest'
import { fromDisplayEnergy, toDisplayEnergy, unitLabel } from './units'

describe('units', () => {
  it('kcal is identity', () => expect(toDisplayEnergy(620, 'kcal')).toBe(620))
  it('kJ converts for display', () => expect(toDisplayEnergy(100, 'kj')).toBe(418))
  it('round-trips within rounding', () => expect(fromDisplayEnergy(418, 'kj')).toBe(100))
  it('labels', () => expect(unitLabel('kj')).toBe('kJ'))
})
