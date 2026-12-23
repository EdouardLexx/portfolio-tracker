import { describe, expect, it } from 'vitest'
import { days, symbols, tx, TICKER } from '../test/factory'
import type { Transaction } from '../types'
import { computePerformance, type PerformanceInput } from './performance'
import { applySplits, splitsOf } from './splits'
import { buildWealthSeries } from './wealthSeries'

const run = (transactions: Transaction[], close: ReturnType<typeof days>, extra: Partial<PerformanceInput> = {}) =>
  computePerformance({
    transactions,
    history: { [TICKER]: close },
    fxHistory: {},
    spHistory: [],
    ndxHistory: [],
    rates: { EUR: 1 },
    symbols: symbols(),
    ...extra,
  })
const last = (r: ReturnType<typeof run>) => r.series.at(-1)!

describe('time-weighted return', () => {
  it('ignores money paid in', () => {
    const r = run(
      [tx({ date: '2025-01-02', quantity: 1, amountEUR: 100 }), tx({ date: '2025-01-03', quantity: 50, amountEUR: 5000 })],
      days(['2025-01-02', 100], ['2025-01-03', 100], ['2025-01-06', 100])
    )
    expect(last(r).portfolio).toBe(0)
  })

  it('weighs the fees of a large top-up against the money that paid them', () => {
    const r = run(
      [tx({ date: '2025-01-02', quantity: 1, amountEUR: 100 }), tx({ date: '2025-01-03', quantity: 100, amountEUR: 10_050 })],
      days(['2025-01-02', 100], ['2025-01-03', 100])
    )
    expect(last(r).portfolio).toBeCloseTo(-0.49, 1)
  })

  it('does not double because a large top-up was bought below the close', () => {
    const r = run(
      [tx({ date: '2025-01-02', quantity: 1, amountEUR: 100 }), tx({ date: '2025-01-03', quantity: 100, amountEUR: 9_900 })],
      days(['2025-01-02', 100], ['2025-01-03', 100])
    )
    expect(last(r).portfolio).toBeCloseTo(1, 0)
  })

  it('follows prices, sales included', () => {
    const r = run(
      [
        tx({ date: '2025-01-02', quantity: 10, amountEUR: 1000 }),
        tx({ date: '2025-02-03', quantity: -5, amountEUR: -1000 }),
      ],
      days(['2025-01-02', 100], ['2025-02-03', 200], ['2025-03-03', 100])
    )
    expect(r.series.map((p) => p.portfolio)).toEqual([0, 100, 0])
    expect(r.diagnostics).toMatchObject({ skippedDays: [], unappliedCashFlow: 0 })
  })

  it('carries the trades of a day that cannot be valued', () => {
    const syms = { ...symbols(), ...symbols({ symbol: 'LATE' }, 'FR0000000002') }
    const r = run(
      [
        tx({ date: '2025-01-02', quantity: 1, amountEUR: 100 }),
        tx({ date: '2025-01-03', quantity: 1, amountEUR: 100, isin: 'FR0000000002' }),
      ],
      [],
      {
        symbols: syms,
        history: {
          [TICKER]: days(['2025-01-02', 100], ['2025-01-03', 100], ['2025-01-06', 100]),
          LATE: days(['2025-01-06', 100]),
        },
      }
    )
    expect(r.diagnostics.skippedDays).toEqual(['2025-01-03'])
    expect(last(r).portfolio).toBe(0)
  })

  it('closes a period when everything is sold, and starts again', () => {
    const r = run(
      [
        tx({ date: '2025-01-02', quantity: 1, amountEUR: 100 }),
        tx({ date: '2025-01-03', quantity: -1, amountEUR: -110 }),
        tx({ date: '2025-01-07', quantity: 1, amountEUR: 200 }),
      ],
      days(['2025-01-02', 100], ['2025-01-03', 110], ['2025-01-07', 200], ['2025-01-08', 220])
    )
    expect(last(r).portfolio).toBeCloseTo(21, 5)
  })

  it('does not keep shares bought and sold the same day', () => {
    const list = [
      tx({ date: '2025-01-03', quantity: -5, amountEUR: -500 }),
      tx({ date: '2025-01-03', quantity: 5, amountEUR: 500 }),
      tx({ date: '2025-01-02', quantity: 1, amountEUR: 100 }),
    ]
    const close = days(['2025-01-02', 100], ['2025-01-03', 100], ['2025-01-06', 100])
    expect(last(run(list, close)).portfolio).toBe(0)
    const market = { history: { [TICKER]: close }, fxHistory: {}, rates: { EUR: 1 }, symbols: symbols() }
    expect(buildWealthSeries(list, market).at(-1)!.total).toBe(100)
  })
})

describe('benchmarks', () => {
  const usd = days(['2025-01-02', 1], ['2025-12-31', 1.17])

  it('are compared in euros', () => {
    const r = run([tx({ quantity: 10, amountEUR: 1000 })], days(['2025-01-02', 100], ['2025-12-31', 117]), {
      symbols: symbols({ currency: 'USD' }),
      fxHistory: { USD: usd },
      rates: { EUR: 1, USD: 1.17 },
      spHistory: days(['2025-01-02', 5000], ['2025-12-31', 5850]),
      ndxHistory: days(['2025-01-02', 100], ['2025-12-31', 234]),
    })
    expect(last(r)).toMatchObject({ portfolio: 0, sp500: 0, nasdaq100: 100 })
  })

  it('are left out rather than drawn in dollars', () => {
    const r = run([tx()], days(['2025-01-02', 100]), { spHistory: days(['2025-01-02', 5000]) })
    expect(last(r).sp500).toBeNull()
  })
})

it('never takes an unknown currency for euros', () => {
  const market = {
    history: { [TICKER]: days(['2025-01-02', 117]) },
    fxHistory: {},
    rates: { EUR: 1, USD: 1.17 },
    symbols: symbols({ currency: null }),
  }
  expect(buildWealthSeries([tx()], market).at(-1)!.total).toBe(0)
  expect(buildWealthSeries([tx()], { ...market, symbols: symbols({ currency: 'USD' }) }).at(-1)!.total).toBe(100)
})

describe('share splits', () => {
  // Ten for one on 5 March; past closes already in new shares, as Yahoo does.
  const close = days(['2025-01-02', 100], ['2025-03-04', 100], ['2025-03-05', 100, 10], ['2025-03-06', 110])
  const splits = splitsOf({ [TICKER]: close })
  const bought = tx({ date: '2025-01-02', quantity: 10, price: 1000, amountEUR: 10_000, grossLocal: 10_000 })
  const adjust = (list: Transaction[]) => applySplits(list, symbols(), splits)
  const held = (list: Transaction[]) => adjust(list).reduce((s, t) => s + t.quantity, 0)

  it('restate shares bought before, at the same cost', () => {
    const [only] = adjust([bought])
    expect(only).toMatchObject({ quantity: 100, price: 100, amountEUR: 10_000 })
    expect(last(run(adjust([bought]), close)).portfolio).toBe(10)
  })

  it('leave the stored line as the broker wrote it', () => {
    adjust([bought])
    expect(bought.quantity).toBe(10)
  })

  it.each(['2025-03-03', '2025-03-05', '2025-03-12'])('are not counted twice when DEGIRO books them on %s', (date) => {
    const out = tx({ date, quantity: -10, amountEUR: -10_000 })
    const back = tx({ date, quantity: 100, amountEUR: 10_000 })
    expect(held([back, out, bought])).toBe(100)
    expect(adjust([back, out, bought])).toHaveLength(1)
  })

  it('are not counted twice when Trade Republic adds free shares', () => {
    expect(held([tx({ date: '2025-03-06', quantity: 90, amountEUR: 0 }), bought])).toBe(100)
  })

  it('do not touch trades made since', () => {
    expect(held([tx({ date: '2025-03-06', quantity: 7, amountEUR: 770 }), bought])).toBe(107)
  })

  it('follow the broker when a fraction was cut off', () => {
    const consolidation = splitsOf({ [TICKER]: days(['2025-03-05', 100, 0.1]) })
    const list = [
      tx({ date: '2025-03-05', quantity: 1, amountEUR: 100 }),
      tx({ date: '2025-03-05', quantity: -15, amountEUR: -102 }),
      tx({ quantity: 15, amountEUR: 150 }),
    ]
    expect(applySplits(list, symbols(), consolidation).map((t) => t.quantity)).toEqual([1])
  })

  it('apply to each account on its own', () => {
    const other = tx({ account: 'traderepublic', quantity: 2, amountEUR: 2000 })
    const free = tx({ account: 'traderepublic', date: '2025-03-05', quantity: 18, amountEUR: 0 })
    expect(held([free, other, bought])).toBe(120)
  })
})
