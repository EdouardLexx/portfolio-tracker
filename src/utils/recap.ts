import type { Position, Transaction } from '../types'
import { SAVINGS_KINDS } from '../types'
import { positionKey } from './calculations'
import { costOf } from './cost'
import { toLocalISODate } from './dates'
import type { StrataPoint } from './strata'
import { tickerOf } from './symbols'
import { createValuer, type MarketHistory } from './valuation'

export interface MonthTotals {
  /** YYYY-MM */
  month: string
  /** Net of what was taken out or sold. */
  contributed: number
  /** What the markets and the interest did. */
  gain: number
  /** Wealth at the end of the month, or now. */
  value: number
}

/** A line over the month: its price and what was bought, not what was paid in. */
export interface MonthLine {
  key: string
  name: string
  gainEUR: number
  percent: number
  position?: Position
}

/** Every month since the first line, the current one last. */
export function monthsOf(transactions: Transaction[], now = new Date()): string[] {
  const first = transactions.map((t) => t.date).sort()[0]
  if (!first) return []
  const last = toLocalISODate(now).slice(0, 7)
  const months: string[] = []
  let [year, month] = first.split('-').map(Number)
  for (;;) {
    const id = `${year}-${String(month).padStart(2, '0')}`
    if (id > last) return months
    months.push(id)
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
}

/** Last point before `date`, in a series sorted by date. */
function lastBefore(series: StrataPoint[], date: string): StrataPoint | undefined {
  let lo = 0
  let hi = series.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (series[mid].date < date) lo = mid + 1
    else hi = mid
  }
  return series[lo - 1]
}

/** `~` sorts after any day: the end of a month, whatever its length. */
const after = (month: string) => `${month}~`

export function monthTotals(
  months: string[],
  series: StrataPoint[],
  transactions: Transaction[]
): MonthTotals[] {
  const paid = new Map<string, number>()
  for (const tx of transactions) {
    const month = tx.date.slice(0, 7)
    paid.set(month, (paid.get(month) ?? 0) + costOf(tx))
  }
  return months.map((month) => {
    const before = lastBefore(series, `${month}-01`)?.total ?? 0
    const value = lastBefore(series, after(month))?.total ?? 0
    const contributed = paid.get(month) ?? 0
    return { month, contributed, value, gain: value - before - contributed }
  })
}

/**
 * How each line did over a month, best first. The gain is measured against
 * what the line was worth when the month began plus what was bought since; a
 * line without a price on either end is left out rather than guessed.
 * Transactions come in today's shares.
 */
export function monthLines(
  month: string,
  transactions: Transaction[],
  positions: Position[],
  market: MarketHistory,
  now = new Date()
): MonthLine[] {
  const today = toLocalISODate(now)
  const live = month === today.slice(0, 7)
  const start = `${month}-01`
  const dayBefore = toLocalISODate(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 0))
  const byKey = new Map(positions.map((p) => [p.key, p]))
  const valuer = createValuer(market)

  const lines = new Map<
    string,
    { ticker?: string; name: string; held: number; end: number; bought: number; net: number }
  >()
  for (const tx of transactions) {
    if (SAVINGS_KINDS.includes(tx.account) || tx.date > after(month)) continue
    const key = positionKey(tx)
    const line = lines.get(key) ?? {
      ticker: tickerOf(tx, market.symbols),
      name: byKey.get(key)?.name ?? tx.productName,
      held: 0,
      end: 0,
      bought: 0,
      net: 0,
    }
    line.end += tx.quantity
    if (tx.date < start) line.held += tx.quantity
    else {
      const cost = costOf(tx)
      line.net += cost
      if (cost > 0) line.bought += cost
    }
    lines.set(key, line)
  }

  const traded = [...lines].filter(([, l]) => l.held > 1e-9 || l.bought > 0)
  // The valuer only reads forward: every opening price first, then the closes.
  const opening = traded.map(([, l]) =>
    l.held > 1e-9 ? (l.ticker ? valuer.priceEUR(l.ticker, dayBefore) : null) : 0
  )
  return traded
    .flatMap(([key, line], i) => {
      const from = opening[i]
      const position = byKey.get(key)
      let value: number | null = 0
      if (line.end > 1e-9) {
        if (live && position?.priced) value = position.currentValueEUR
        else {
          const close = line.ticker ? valuer.priceEUR(line.ticker, after(month)) : null
          value = close == null ? null : close * line.end
        }
      }
      if (from == null || value == null) return []
      const base = from * line.held + line.bought
      if (!(base > 0)) return []
      const gainEUR = value - from * line.held - line.net
      return [{ key, name: line.name, gainEUR, percent: (gainEUR / base) * 100, position }]
    })
    .sort((a, b) => b.percent - a.percent)
}
