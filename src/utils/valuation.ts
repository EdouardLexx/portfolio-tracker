import type { HistoricalPrice } from '../types'
import { currenciesByTicker, type SymbolMap } from './symbols'

export interface MarketHistory {
  history: Record<string, HistoricalPrice[]>
  /** Units of each currency per 1 EUR, day by day. */
  fxHistory: Record<string, HistoricalPrice[]>
  /** Today's rates, for the days before a currency's history starts. */
  rates: Record<string, number>
  symbols: SymbolMap
}

/**
 * Last value at or before `date`, so a closed market does not blank a day.
 * Dates must be asked in order: the lookup only moves forward.
 */
export function carryForward(history: HistoricalPrice[]): (date: string) => number | null {
  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date))
  let cursor = 0
  let last: number | null = null
  return (date) => {
    while (cursor < sorted.length && sorted[cursor].date <= date) {
      last = sorted[cursor].close
      cursor++
    }
    return last
  }
}

/**
 * Past prices in euros, at the exchange rate of each day. A listing without
 * prices, or in a currency still unknown, is not valued at all: guessing one
 * euro for one dollar would draw a wrong curve without a word.
 */
export function createValuer({ history, fxHistory, rates, symbols }: MarketHistory) {
  const currencyOf = currenciesByTicker(symbols)
  const prices = new Map<string, (date: string) => number | null>()
  const fx = new Map<string, (date: string) => number | null>()
  const lookup = (
    cache: Map<string, (date: string) => number | null>,
    source: Record<string, HistoricalPrice[]>,
    key: string
  ) => {
    let find = cache.get(key)
    if (!find) cache.set(key, (find = carryForward(source[key] ?? [])))
    return find
  }

  return {
    isPriced: (ticker: string) => !!history[ticker]?.length && currencyOf(ticker) != null,

    /** Null when the listing had no price yet on that day. */
    priceEUR(ticker: string, date: string): number | null {
      const price = lookup(prices, history, ticker)(date)
      const currency = currencyOf(ticker)
      if (price == null || currency == null) return null
      if (currency === 'EUR') return price
      const rate = lookup(fx, fxHistory, currency)(date) ?? rates[currency]
      return rate ? price / rate : null
    },
  }
}
