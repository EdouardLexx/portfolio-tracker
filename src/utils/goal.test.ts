import { expect, it } from 'vitest'
import { paymentToReach, yearsToReach } from './goal'

it('counts the years at the current pace', () => {
  expect(yearsToReach(10_000, 1_200, 0, 16_000)).toBeCloseTo(5)
  expect(yearsToReach(10_000, 0, 0.1, 11_000)).toBeCloseTo(1, 1)
  expect(yearsToReach(20_000, 0, 0, 16_000)).toBe(0)
  expect(yearsToReach(10_000, 0, 0, 16_000)).toBeNull()
})

it('finds the payments that reach a date, consistent with the count above', () => {
  expect(paymentToReach(10_000, 0, 16_000, 5)).toBeCloseTo(1_200)
  const perYear = paymentToReach(10_000, 0.05, 50_000, 10)
  expect(yearsToReach(10_000, perYear, 0.05, 50_000)).toBeCloseTo(10, 0)
})
