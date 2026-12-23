import type { HistoricalPrice, Split, Transaction } from '../types'
import { chronological } from './order'
import { tickerOf, type SymbolMap } from './symbols'

export type SplitMap = Record<string, Split[]>

const DAY_MS = 86_400_000
/** A broker books a split around its date, sometimes days later. */
const BOOKED_BEFORE = 5
const BOOKED_AFTER = 15

export function splitsOf(history: Record<string, HistoricalPrice[]>): SplitMap {
  const map: SplitMap = {}
  for (const [ticker, days] of Object.entries(history)) {
    const splits = days.flatMap((d) => (d.split ? [{ date: d.date, ratio: d.split }] : []))
    if (splits.length) map[ticker] = splits
  }
  return map
}

/** Whole shares may be cut off by the broker, never a full one. */
const sameShares = (actual: number, expected: number) =>
  expected > 0 && Math.abs(actual - expected) < 1

/**
 * How the broker booked the split, if it did: DEGIRO sells the old shares and
 * buys the new ones for the same amount, Trade Republic adds free shares.
 * Those lines are not trades: they give the exact count, then go away.
 */
function bookedAs(rows: Transaction[], held: number, { date, ratio }: Split) {
  const day = Date.parse(date)
  const near = rows.filter((tx) => {
    const gap = (Date.parse(tx.date) - day) / DAY_MS
    return gap >= -BOOKED_BEFORE && gap <= BOOKED_AFTER
  })
  for (const out of near) {
    if (!sameShares(-out.quantity, held)) continue
    const back = near.find(
      (tx) =>
        tx.date === out.date &&
        sameShares(tx.quantity, held * ratio) &&
        Math.abs(tx.amountEUR + out.amountEUR) <= 0.05 * Math.abs(out.amountEUR)
    )
    if (back) return { lines: [out, back], ratio: back.quantity / -out.quantity }
  }
  const added = near.find(
    (tx) => tx.amountEUR === 0 && sameShares(tx.quantity, held * (ratio - 1))
  )
  return added ? { lines: [added], ratio: (held + added.quantity) / held } : null
}

/**
 * Restates every line in today's shares. Yahoo's past prices already are: ten
 * shares bought before a 10-for-1 split must count as a hundred, or their
 * value is divided by ten overnight. Amounts paid do not change. The stored
 * lines stay as the broker wrote them; this only feeds the calculations.
 */
export function applySplits(
  transactions: Transaction[],
  symbols: SymbolMap,
  splits: SplitMap
): Transaction[] {
  if (!Object.keys(splits).length) return transactions

  const groups = new Map<string, Transaction[]>()
  for (const tx of transactions) {
    const ticker = tickerOf(tx, symbols)
    if (!ticker || !splits[ticker]) continue
    const key = `${tx.account}|${ticker}`
    groups.set(key, [...(groups.get(key) ?? []), tx])
  }

  /** What each stored line becomes; null when it only booked a split. */
  const restated = new Map<Transaction, Transaction | null>()
  for (const [key, group] of groups) {
    const ticker = key.slice(key.indexOf('|') + 1)
    let rows = chronological(group).map((source) => ({ source, tx: source }))

    for (const split of [...splits[ticker]].sort((a, b) => a.date.localeCompare(b.date))) {
      const all = rows.map((r) => r.tx)
      // Shares held before the split, not counting how it was booked.
      const heldWithout = (lines: Transaction[]) =>
        all
          .filter((tx) => tx.date < split.date && !lines.includes(tx))
          .reduce((sum, tx) => Math.max(0, sum + tx.quantity), 0)
      let booked = bookedAs(all, heldWithout([]), split)
      if (!booked) {
        // Booked a little early, it is itself among the lines before the date.
        const early = all.filter(
          (tx) =>
            tx.date < split.date &&
            Date.parse(split.date) - Date.parse(tx.date) <= BOOKED_BEFORE * DAY_MS
        )
        booked = early.length ? bookedAs(all, heldWithout(early), split) : null
      }
      const ratio = booked?.ratio ?? split.ratio
      rows = rows.flatMap((row) => {
        if (booked?.lines.includes(row.tx)) {
          restated.set(row.source, null)
          return []
        }
        if (row.tx.date >= split.date) return [row]
        const tx = { ...row.tx, quantity: row.tx.quantity * ratio, price: row.tx.price / ratio }
        restated.set(row.source, tx)
        return [{ source: row.source, tx }]
      })
    }
  }

  return transactions.flatMap((tx) => {
    const next = restated.get(tx)
    return next === undefined ? [tx] : next ? [next] : []
  })
}
