import type { SymbolInfo, Transaction } from '../types'

export type SymbolMap = Record<string, SymbolInfo>

/** Entry of the symbol table a line depends on: its own symbol, or its ISIN. */
export const symbolKey = (tx: Transaction): string => tx.symbol || tx.isin

/** Yahoo symbol of a line; the table wins, since it also corrects coins. */
export function tickerOf(tx: Transaction, symbols: SymbolMap): string | undefined {
  return symbols[symbolKey(tx)]?.symbol ?? tx.symbol
}

/** Currency of each listing. A line that carries its own symbol is in euros. */
export function currenciesByTicker(symbols: SymbolMap): (ticker: string) => string | null {
  const byTicker = new Map(Object.values(symbols).map((s) => [s.symbol, s.currency]))
  return (ticker) => (byTicker.has(ticker) ? (byTicker.get(ticker) ?? null) : 'EUR')
}

/**
 * Two tables into one: what the user chose beats what a lookup found, and
 * `mine` beats `theirs` otherwise.
 */
export function mergeSymbols(theirs: SymbolMap, mine: SymbolMap): SymbolMap {
  const merged = { ...theirs, ...mine }
  for (const [key, info] of Object.entries(theirs)) {
    if (info.manual && !mine[key]?.manual) merged[key] = info
  }
  return merged
}
