import type { Position, StockQuote, Transaction } from '../types'
import { GOLD_SPOT_SYMBOL } from '../parsers/goldManual'
import { classOf } from './assetClass'
import { positionKey } from './calculations'
import { costOf } from './cost'
import { toLocalISODate } from './dates'

export interface Move {
  position: Position
  changeEUR: number
  changePercent: number
}

export interface DayMoves {
  /** Biggest effect on the portfolio first, up or down. */
  moves: Move[]
  totalEUR: number
  /** Against everything invested, lines that did not trade included. */
  percent: number
  /** False when no market has traded today: these are the last session's. */
  isToday: boolean
}

/**
 * What the last session did to each line. A share bought today only counts
 * from its price paid. Exchange rates are the current ones: a foreign line
 * shows what its price did, not what the currency did.
 */
export function dayMoves(
  positions: Position[],
  quotes: StockQuote[],
  transactions: Transaction[],
  now = new Date()
): DayMoves | null {
  const today = toLocalISODate(now)
  const bySymbol = new Map(quotes.map((q) => [q.symbol, q]))
  const tradedToday = (q: StockQuote) => !!q.time && toLocalISODate(new Date(q.time)) === today

  const invested = positions.filter((p) => p.priced && classOf(p.account) !== 'savings')
  const quoted = invested.flatMap((position) => {
    const quote = bySymbol.get(position.account === 'gold' ? GOLD_SPOT_SYMBOL : position.ticker)
    return quote && Number.isFinite(quote.changePercent) && quote.changePercent > -100
      ? [{ position, quote }]
      : []
  })
  if (!quoted.length) return null

  const isToday = quoted.some(({ quote }) => tradedToday(quote))
  const moves = quoted
    .filter(({ quote }) => !isToday || tradedToday(quote))
    .map(({ position, quote }) => {
      const before = position.currentPriceEUR / (1 + quote.changePercent / 100)
      const lines = isToday
        ? transactions.filter((tx) => tx.date === today && positionKey(tx) === position.key)
        : []
      const boughtShares = lines.reduce((s, tx) => s + tx.quantity, 0)
      const paid = lines.reduce((s, tx) => s + costOf(tx), 0)
      return {
        position,
        changeEUR:
          position.currentValueEUR - (position.quantity - boughtShares) * before - paid,
        changePercent: quote.changePercent,
      }
    })
    .sort((a, b) => Math.abs(b.changeEUR) - Math.abs(a.changeEUR))

  const totalEUR = moves.reduce((s, m) => s + m.changeEUR, 0)
  const start = invested.reduce((s, p) => s + p.currentValueEUR, 0) - totalEUR
  return { moves, totalEUR, percent: start > 0 ? (totalEUR / start) * 100 : 0, isToday }
}
