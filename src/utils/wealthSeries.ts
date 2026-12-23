import type { Transaction } from '../types'
import { SAVINGS_KINDS } from '../types'
import { toLocalISODate } from './dates'
import { tickerOf } from './symbols'
import { createValuer, type MarketHistory } from './valuation'

export interface WealthPoint {
  date: string
  total: number
  money: number
}

export type Period = 'YTD' | '1Y' | '5Y' | 'ALL'

/**
 * Daily value of everything held: priced holdings at each close, converted to
 * euros at that day's rate, plus the money sitting in savings and cash.
 * Transactions come in today's shares (`applySplits`).
 */
export function buildWealthSeries(
  transactions: Transaction[],
  { history, fxHistory, rates, symbols }: MarketHistory
): WealthPoint[] {
  if (!transactions.length) return []
  const valuer = createValuer({ history, fxHistory, rates, symbols })

  // Savings and cash have no market price: they are simply money held, and
  // their balance moves only when a deposit or interest lands.
  const moneyByDate = new Map<string, number>()
  const sharesByDate = new Map<string, Map<string, number>>()

  for (const tx of transactions) {
    if (SAVINGS_KINDS.includes(tx.account)) {
      const delta = tx.amountEUR + (tx.interestEUR ?? 0)
      moneyByDate.set(tx.date, (moneyByDate.get(tx.date) ?? 0) + delta)
      continue
    }
    const ticker = tickerOf(tx, symbols)
    if (!ticker || !valuer.isPriced(ticker)) continue
    // Netted over the day: a sale listed before its purchase must not be lost.
    const day = sharesByDate.get(tx.date) ?? new Map<string, number>()
    day.set(ticker, (day.get(ticker) ?? 0) + tx.quantity)
    sharesByDate.set(tx.date, day)
  }

  const dates = new Set<string>()
  Object.values(history).forEach((h) => h.forEach((d) => dates.add(d.date)))
  transactions.forEach((t) => dates.add(t.date))

  const firstDate = transactions.map((t) => t.date).sort()[0]
  const holdings = new Map<string, number>()
  let money = 0
  const series: WealthPoint[] = []

  for (const date of [...dates].sort()) {
    if (date < firstDate) continue

    money += moneyByDate.get(date) ?? 0
    for (const [ticker, shares] of sharesByDate.get(date) ?? []) {
      holdings.set(ticker, Math.max(0, (holdings.get(ticker) ?? 0) + shares))
    }

    let invested = 0
    for (const [ticker, shares] of holdings) {
      invested += shares * (valuer.priceEUR(ticker, date) ?? 0)
    }

    series.push({
      date,
      total: Math.round((invested + money) * 100) / 100,
      money: Math.round(money * 100) / 100,
    })
  }

  return series
}

export function periodStart(period: Period, now = new Date()): string {
  switch (period) {
    case 'YTD':
      return `${now.getFullYear()}-01-01`
    case '1Y': {
      const d = new Date(now)
      d.setFullYear(d.getFullYear() - 1)
      return toLocalISODate(d)
    }
    case '5Y': {
      const d = new Date(now)
      d.setFullYear(d.getFullYear() - 5)
      return toLocalISODate(d)
    }
    default:
      return '1900-01-01'
  }
}
