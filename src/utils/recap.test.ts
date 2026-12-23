import { describe, expect, it } from 'vitest'
import type { Position } from '../types'
import { ISIN, TICKER, days, symbols, tx } from '../test/factory'
import { monthLines, monthTotals, monthsOf } from './recap'
import type { StrataPoint } from './strata'

const NOW = new Date(2026, 2, 15)
const point = (date: string, total: number): StrataPoint => ({
  date,
  total,
  layers: { savings: 0, gold: 0, crypto: 0, stocks: total },
})
const market = (...rows: [string, number][]) => ({
  history: { [TICKER]: days(...rows) },
  fxHistory: {},
  rates: {},
  symbols: symbols(),
})

describe('monthsOf', () => {
  it('runs from the first line to now, over a new year', () => {
    expect(monthsOf([tx({ date: '2025-11-30' })], NOW)).toEqual([
      '2025-11', '2025-12', '2026-01', '2026-02', '2026-03',
    ])
    expect(monthsOf([], NOW)).toEqual([])
  })
})

describe('monthTotals', () => {
  it('tells what was paid in from what was earned', () => {
    const series = [
      point('2026-01-10', 1000), point('2026-01-31', 1050),
      point('2026-02-10', 1300), point('2026-02-28', 1280),
      point('2026-03-15', 1180),
    ]
    const txs = [
      tx({ date: '2026-01-10', amountEUR: 1000 }),
      tx({ date: '2026-02-10', amountEUR: 200 }),
      tx({ date: '2026-03-02', quantity: -1, amountEUR: -150 }),
    ]
    expect(monthTotals(['2026-01', '2026-02', '2026-03'], series, txs)).toEqual([
      { month: '2026-01', contributed: 1000, value: 1050, gain: 50 },
      { month: '2026-02', contributed: 200, value: 1280, gain: 30 },
      { month: '2026-03', contributed: -150, value: 1180, gain: 50 },
    ])
  })
})

describe('monthLines', () => {
  it('measures a line held and topped up', () => {
    // Ten at 100, one more bought at 110, all worth 120: +200 and +10 on 1 110.
    const [line] = monthLines(
      '2026-02',
      [tx({ date: '2026-01-05', quantity: 10, amountEUR: 900 }), tx({ date: '2026-02-10', amountEUR: 110 })],
      [],
      market(['2026-01-30', 100], ['2026-02-10', 110], ['2026-02-27', 120], ['2026-03-02', 500]),
      NOW
    )
    expect(line.gainEUR).toBeCloseTo(210)
    expect(line.percent).toBeCloseTo((210 / 1110) * 100)
  })

  it('counts a line sold in the month', () => {
    const [line] = monthLines(
      '2026-02',
      [
        tx({ date: '2026-01-05', quantity: 2, amountEUR: 180 }),
        tx({ date: '2026-02-10', quantity: -2, amountEUR: -230 }),
      ],
      [],
      market(['2026-01-30', 100], ['2026-02-27', 300]),
      NOW
    )
    expect(line.gainEUR).toBeCloseTo(30)
    expect(line.percent).toBeCloseTo(15)
  })

  it('ends the current month on the live value', () => {
    const live = { key: ISIN, name: 'Fictif', priced: true, currentValueEUR: 130 } as Position
    const [line] = monthLines(
      '2026-03',
      [tx({ date: '2026-01-05' })],
      [live],
      market(['2026-02-27', 100], ['2026-03-13', 110]),
      NOW
    )
    expect(line).toMatchObject({ name: 'Fictif', gainEUR: 30, percent: 30, position: live })
  })

  it('leaves out what had no price, or was not held', () => {
    const txs = [tx({ date: '2026-01-05' })]
    expect(monthLines('2026-02', txs, [], market(['2026-02-10', 100]), NOW)).toEqual([])
    expect(monthLines('2025-12', txs, [], market(['2025-11-10', 100]), NOW)).toEqual([])
  })
})
