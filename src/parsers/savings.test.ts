import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types'
import { goldHistory, coinValueEUR } from './goldManual'
import {
  brokerCash,
  brokerCashMovement,
  buildCashMovement,
  buildSavingsDeposit,
  cashQuotes,
  replaceTypedSavings,
  savingsBalance,
  typeBalance,
  typedInterest,
} from './savingsManual'
import { mergeTransactions } from './shared'
import { days, tx } from '../test/factory'

const bank = (date: string, amountEUR: number, interest = false): Transaction => ({
  ...buildSavingsDeposit(date, interest ? 0 : amountEUR),
  id: `bank-${date}-${amountEUR}`,
  source: 'livret.csv',
  ...(interest ? { quantity: 0, interestEUR: amountEUR } : {}),
})
const importing = (stored: Transaction[], statement: Transaction[]) => {
  const { kept, opening } = replaceTypedSavings(stored, statement)
  return mergeTransactions(kept, opening ? [...statement, opening] : statement).merged
}
const balance = (rows: Transaction[]) => savingsBalance(rows, null).balanceEUR

describe('importing a statement after typing by hand', () => {
  const statement = [bank('2025-01-01', 2000), bank('2025-05-01', 3000)]

  it('does not count the same money twice', () => {
    const rows = importing([buildSavingsDeposit('2025-06-01', 5000, 'opening')], statement)
    expect(balance(rows)).toBe(5000)
    expect(rows).toHaveLength(2)
  })

  it('replaces typed deposits too', () => {
    const typed = [buildSavingsDeposit('2025-01-01', 2000), buildSavingsDeposit('2025-05-01', 3000)]
    expect(balance(importing(typed, statement))).toBe(5000)
  })

  it('keeps what a partial statement cannot show', () => {
    const rows = importing([buildSavingsDeposit('2025-06-01', 12_000, 'opening')], statement)
    expect(balance(rows)).toBe(12_000)
    expect(rows.at(-1)).toMatchObject({ date: '2024-12-31', amountEUR: 7000 })
    // The same file again changes nothing.
    expect(balance(importing(rows, statement))).toBe(12_000)
  })

  it('settles the remainder once the whole history is there', () => {
    const partial = importing([buildSavingsDeposit('2025-06-01', 12_000, 'opening')], statement)
    expect(balance(importing(partial, [bank('2024-03-01', 7000), ...statement]))).toBe(12_000)
  })

  it('leaves alone movements typed after the statement ends', () => {
    const typed = [buildSavingsDeposit('2025-05-20', 5000, 'opening'), buildSavingsDeposit('2025-07-01', 400)]
    expect(balance(importing(typed, statement))).toBe(5400)
  })

  it('counts the interest of the statement', () => {
    const rows = importing([buildSavingsDeposit('2025-06-01', 5000, 'opening')], [...statement, bank('2025-12-31', 80, true)])
    expect(savingsBalance(rows, null)).toEqual({ paidInEUR: 5000, interestEUR: 80, balanceEUR: 5080 })
  })
})

describe('a balance copied from the bank', () => {
  const opening = buildSavingsDeposit('2025-01-01', 5000, 'opening')
  const typed = typeBalance([opening], 5100, new Date('2025-06-01T12:00:00'))

  it('moves with the deposits recorded after it', () => {
    const rows = [opening, buildSavingsDeposit('2025-06-10', 500)]
    expect(savingsBalance(rows, typed)).toEqual({ paidInEUR: 5500, interestEUR: 100, balanceEUR: 5600 })
  })

  it('also when the deposit is made the same day', () => {
    expect(savingsBalance([opening, buildSavingsDeposit('2025-06-01', 500)], typed).balanceEUR).toBe(5600)
  })

  it('already holds the deposits recorded before it', () => {
    const rows = [opening, buildSavingsDeposit('2025-06-01', 500)]
    const later = typeBalance(rows, 5600, new Date('2025-06-01T18:00:00'))
    expect(savingsBalance(rows, later)).toMatchObject({ balanceEUR: 5600, interestEUR: 100 })
  })

  it('already holds a forgotten deposit of the past', () => {
    expect(savingsBalance([opening, buildSavingsDeposit('2025-03-01', 60)], typed)).toMatchObject({ balanceEUR: 5100, interestEUR: 40 })
  })

  it('works for a balance typed in an older version', () => {
    const old = { balanceEUR: 5100, updatedAt: '2025-06-01T12:00:00.000Z' }
    expect(savingsBalance([opening, buildSavingsDeposit('2025-06-10', 500)], old).balanceEUR).toBe(5600)
  })

  it('gives the wealth curve its interest', () => {
    expect(typedInterest([opening], typed)).toMatchObject({ date: '2025-06-01', amountEUR: 0, interestEUR: 100 })
    expect(typedInterest([opening, bank('2025-12-31', 80, true)], typed)).toBeNull()
  })
})

describe('cash waiting at a broker', () => {
  const set = (rows: Transaction[], value: number, date: string) => {
    const move = brokerCashMovement(rows, 'degiro', value, date)
    return move ? [...rows, move] : rows
  }

  it('follows the balance typed, whatever it was', () => {
    let rows = set([buildCashMovement('2025-01-01', 40)], 500, '2025-01-02')
    rows = set(rows, 120.5, '2025-02-03')
    expect(rows.map((t) => t.amountEUR)).toEqual([40, 500, -379.5])
    expect(brokerCash(rows, 'degiro')).toMatchObject({ balanceEUR: 120.5, date: '2025-02-03', label: 'DEGIRO' })
    expect(brokerCash(rows, 'pea').balanceEUR).toBeNull()
    expect(set(rows, 120.5, '2025-03-01')).toBe(rows)
  })

  it('stays apart from the notes held', () => {
    const rows = set([buildCashMovement('2025-01-01', 40)], 500, '2025-01-02')
    const total = (symbol: string) => {
      const q = cashQuotes(rows).find((x) => x.symbol === symbol)!
      return q.price * rows.filter((t) => t.symbol === symbol).length
    }
    expect([total('CASH'), total('CASH-degiro')]).toEqual([40, 500])
  })

  it('says when a trade came after it', () => {
    const rows = set([], 500, '2025-01-02')
    expect(brokerCash([...rows, tx({ account: 'degiro', date: '2025-01-02' })], 'degiro').stale).toBe(false)
    expect(brokerCash([...rows, tx({ account: 'degiro', date: '2025-01-03' })], 'degiro').stale).toBe(true)
  })
})

it('never values gold at one dollar for one euro', () => {
  expect(coinValueEUR('GOLD-20CHF', 4000, undefined)).toBe(0)
  expect(goldHistory('GOLD-20CHF', days(['2025-01-02', 2600]), [], undefined)).toEqual([])
})
