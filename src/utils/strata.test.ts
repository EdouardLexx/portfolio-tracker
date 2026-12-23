import { describe, expect, it } from 'vitest'
import { days, symbols, tx, TICKER } from '../test/factory'
import { buildStrata, spanStart, summariseSpan } from './strata'

const market = {
  history: { [TICKER]: days(['2025-01-02', 100], ['2025-02-03', 110], ['2025-03-03', 120]) },
  fxHistory: {},
  rates: { EUR: 1 },
  symbols: symbols(),
}
const lines = [
  tx({ date: '2025-01-02', quantity: 2, amountEUR: 200 }),
  tx({ date: '2025-02-03', account: 'savings', symbol: 'LIVRET-A', isin: '', amountEUR: 500 }),
]
const live = {
  date: '2025-03-04',
  layers: { savings: 510, gold: 0, stocks: 250, crypto: 0 },
}

describe('buildStrata', () => {
  it('gives each class its own layer, and ends on the live value', () => {
    const series = buildStrata(lines, market, live)
    expect(series.map((p) => [p.date, p.layers.stocks, p.layers.savings, p.total])).toEqual([
      ['2025-01-02', 200, 0, 200],
      ['2025-02-03', 220, 500, 720],
      ['2025-03-03', 240, 500, 740],
      ['2025-03-04', 250, 510, 760],
    ])
  })
})

describe('summariseSpan', () => {
  const series = buildStrata(lines, market, live)

  it('tells money paid in from gains over the whole history', () => {
    expect(summariseSpan(series, lines, '')).toMatchObject({ change: 760, contributed: 700, gain: 60 })
  })

  it('starts from the last value known before the span', () => {
    const span = summariseSpan(series, lines, '2025-02-10')!
    expect(span.points[0].date).toBe('2025-02-03')
    expect(span).toMatchObject({ change: 40, contributed: 0, gain: 40 })
  })

  it('counts a payment made inside the span as paid in', () => {
    expect(summariseSpan(series, lines, '2025-02-01')).toMatchObject({
      change: 560,
      contributed: 500,
      gain: 60,
    })
  })
})

describe('spanStart', () => {
  it('stays in the right month at the end of a long one', () => {
    expect(spanStart('1M', new Date(2025, 2, 31))).toBe('2025-02-28')
    expect(spanStart('6M', new Date(2025, 7, 31))).toBe('2025-02-28')
    expect(spanStart('YTD', new Date(2025, 7, 31))).toBe('2025-01-01')
    expect(spanStart('ALL')).toBe('')
  })
})
