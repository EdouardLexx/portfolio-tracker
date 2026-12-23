import { describe, expect, it } from 'vitest'
import { tx, yearsAgo } from '../test/factory'
import { OPENING_SOURCE } from '../types'
import { annualisedReturn, project, wealthStats } from './projection'

describe('annualisedReturn', () => {
  const now = Date.parse('2026-01-01')
  it('solves a known case', () => {
    expect(annualisedReturn([{ date: '2024-01-01', amount: 1000 }], 1210, now)).toBeCloseTo(0.1, 2)
  })
  it('counts money taken out', () => {
    const flows = [{ date: '2024-01-01', amount: 1000 }, { date: '2025-01-01', amount: -550 }]
    expect(annualisedReturn(flows, 605, now)).toBeCloseTo(0.1, 2)
  })
})

describe('wealthStats', () => {
  it('gives no yearly pace under a year', () => {
    expect(wealthStats([tx({ date: yearsAgo(0.1), amountEUR: 10_000 })], 10_300)).toMatchObject({
      gain: 300,
      pace: null,
    })
  })

  it('does not take a starting balance for yearly saving', () => {
    const opening = tx({ account: 'savings', date: yearsAgo(2), amountEUR: 20_000, source: OPENING_SOURCE })
    const deposit = tx({ account: 'savings', date: yearsAgo(1), amountEUR: 1000 })
    const { pace } = wealthStats([opening, deposit], 21_400)!
    expect(pace!.contributedPerYear).toBeCloseTo(500, 0)
    expect(pace!.growthPerYear).toBeCloseTo(700, 0)
  })
})

it('project adds contributions to a compounded balance', () => {
  expect(project(1000, 100, 0, 10).at(-1)).toMatchObject({ central: 2000, contributed: 2000 })
  expect(project(1000, 0, 0.1, 2).at(-1)!.central).toBe(1210)
})
