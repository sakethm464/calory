import type { Units } from '../types/meal'

const KJ_PER_KCAL = 4.184

/** Stored values are always kcal; kJ is display-only. */
export function toDisplayEnergy(kcal: number, units: Units): number {
  return units === 'kj' ? Math.round(kcal * KJ_PER_KCAL) : Math.round(kcal)
}

export function fromDisplayEnergy(value: number, units: Units): number {
  return units === 'kj' ? Math.round(value / KJ_PER_KCAL) : Math.round(value)
}

export const unitLabel = (units: Units) => (units === 'kj' ? 'kJ' : 'kcal')
