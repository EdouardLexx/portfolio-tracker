import { describe, expect, it } from 'vitest'
import { quote, symbols, tx, yearsAgo, TICKER } from '../test/factory'
import type { Transaction } from '../types'
import { buildPositions, buildSummary, summarisePerAccount } from './calculations'

const EUR = { EUR: 1 }
const build = (txs: Transaction[], quotes = [quote(100)], rates: Record<string, number> = EUR, syms = symbols()) => {
  const positions = buildPositions(txs, syms, quotes, rates)
  return { positions, summary: buildSummary(positions, txs), accounts: summarisePerAccount(txs, positions) }
}

describe('average cost and realised gains', () => {
  const trades = [
    tx({ date: '2024-01-02', quantity: 10, amountEUR: 1000 }),
    tx({ date: '2024-02-02', quantity: 10, amountEUR: 2000 }),
    tx({ date: '2024-03-02', quantity: -5, amountEUR: -1498 }),
  ]

  it('takes sold shares out at the weighted average cost', () => {
    const { positions, summary } = build(trades, [quote(250)])
    expect(positions[0]).toMatchObject({ quantity: 15, avgCostEUR: 150, currentValueEUR: 3750 })
    expect(summary.realizedPnlEUR).toBeCloseTo(748)
    expect(summary.totalPnlEUR).toBeCloseTo(3750 - 2250 + 748)
    expect(summary.totalPnlPercent).toBeCloseTo((2248 / 3000) * 100)
  })

  it('gives the same gain per account as in total', () => {
    const { summary, accounts } = build(trades, [quote(250)])
    expect(accounts[0].valueEUR - accounts[0].costEUR).toBeCloseTo(summary.totalPnlEUR)
    expect(accounts[0].boughtEUR).toBe(3000)
  })

  it('never goes short on a sale whose purchase is missing', () => {
    expect(build([tx({ quantity: -5, amountEUR: -500 })]).positions).toEqual([])
  })
})

describe('trades within the same minute', () => {
  it('leaves nothing behind, whichever comes first in the export', () => {
    const buy = tx({ time: '10:00', quantity: 5, amountEUR: 500 })
    const sale = tx({ time: '10:00', quantity: -5, amountEUR: -510 })
    for (const list of [[sale, buy], [buy, sale]]) {
      const { positions, summary } = build(list)
      expect(positions).toEqual([])
      expect(summary.totalPnlEUR).toBeCloseTo(10)
    }
  })

  it('replays the file from its end: old shares are sold before new ones', () => {
    // Newest first, as DEGIRO writes it: held 10, sold them, bought 10 dearer.
    const list = [
      tx({ date: '2025-02-01', time: '10:00', quantity: 10, amountEUR: 2000 }),
      tx({ date: '2025-02-01', time: '10:00', quantity: -10, amountEUR: -1990 }),
      tx({ date: '2025-01-01', quantity: 10, amountEUR: 1000 }),
    ]
    const { positions, summary } = build(list, [quote(200)])
    expect(positions[0].totalCostEUR).toBe(2000)
    expect(summary.realizedPnlEUR).toBeCloseTo(990)
  })
})

describe('a line without a price', () => {
  const syms = { ...symbols(), ...symbols({ symbol: 'OTHER' }, 'FR0000000002') }
  const both = [
    tx({ quantity: 10, amountEUR: 1000 }),
    tx({ quantity: 10, amountEUR: 1000, isin: 'FR0000000002', account: 'traderepublic' }),
  ]

  it('is left out of the totals, cost included', () => {
    const { positions, summary, accounts } = build(both, [quote(110)], EUR, syms)
    expect(positions.map((p) => p.priced)).toEqual([true, false])
    expect(summary).toMatchObject({ totalValueEUR: 1100, totalCostEUR: 1000, unpricedCostEUR: 1000 })
    expect(summary.totalPnlEUR).toBeCloseTo(100)
    expect(summary.totalPnlPercent).toBeCloseTo(10)
    expect(accounts.find((a) => a.account === 'traderepublic')).toMatchObject({ valueEUR: 0, costEUR: 0 })
  })

  it('also covers a currency without a rate', () => {
    const quotes = [quote(110, { currency: 'USD' })]
    expect(build([tx({ quantity: 10, amountEUR: 1000 })], quotes).positions[0].priced).toBe(false)
    expect(build([tx({ quantity: 10, amountEUR: 1000 })], quotes, { EUR: 1, USD: 1.1 }).summary.totalPnlEUR).toBeCloseTo(0)
  })
})

describe('fees', () => {
  it('count in the cost of a DEGIRO purchase, as for the other brokers', () => {
    const fees = { brokerFeesEUR: 2, fxFeesEUR: 3, feesEUR: 5 }
    const degiro = build([tx({ account: 'degiro', quantity: 10, amountEUR: 1000, ...fees })])
    const pea = build([tx({ quantity: 10, amountEUR: 1005, ...fees })])
    expect(degiro.summary.totalPnlEUR).toBeCloseTo(-5)
    expect(degiro.summary.totalPnlEUR).toBeCloseTo(pea.summary.totalPnlEUR)
    expect(degiro.accounts[0].costEUR).toBe(1005)
  })
})

describe('yearly return', () => {
  it('weighs each purchase by its date', () => {
    const { summary, positions } = build(
      [
        tx({ date: yearsAgo(3), quantity: 10, amountEUR: 1000 }),
        tx({ date: yearsAgo(0.1), quantity: 90, amountEUR: 18000 }),
      ],
      [quote(200)]
    )
    // Doubled in three years; last month's top-up has not moved.
    expect(summary.annualPercent).toBeGreaterThan(18)
    expect(summary.annualPercent).toBeLessThan(27)
    expect(positions[0].annualPercent).toBeCloseTo(summary.annualPercent!)
  })

  it('is the plain annual growth for a single purchase, and none under a year', () => {
    const one = (years: number) =>
      build([tx({ date: yearsAgo(years), quantity: 10, amountEUR: 1000 })], [quote(121)]).summary
    expect(one(2).annualPercent).toBeCloseTo(10, 0)
    expect(one(0.5).annualPercent).toBeNull()
  })
})

it('keeps the realised gain once everything is sold', () => {
  const { positions, summary } = build([
    tx({ quantity: 10, amountEUR: 1000 }),
    tx({ date: '2025-03-01', quantity: -10, amountEUR: -1500 }),
  ])
  expect(positions).toEqual([])
  expect(summary).toMatchObject({ totalValueEUR: 0, totalPnlEUR: 500, totalPnlPercent: 50 })
})

it('prices a coin through the symbol table', () => {
  const coin = tx({ account: 'ledger', isin: '', symbol: 'UNI-EUR', quantity: 10, amountEUR: 30 })
  const table = { 'UNI-EUR': { isin: 'UNI-EUR', symbol: 'UNI7083-EUR', currency: 'EUR', name: 'Uniswap' } }
  const { positions } = build([coin], [quote(4, { symbol: 'UNI7083-EUR' })], EUR, table)
  expect(positions[0]).toMatchObject({ key: 'UNI-EUR', ticker: 'UNI7083-EUR', currentValueEUR: 40, priced: true })
})

it('names the ticker used by the fixtures', () => expect(build([tx()]).positions[0].ticker).toBe(TICKER))
