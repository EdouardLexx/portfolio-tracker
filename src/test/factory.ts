import type { HistoricalPrice, StockQuote, SymbolInfo, Transaction } from '../types'

/** Invented lines only: this repository is public. */
export const ISIN = 'FR0000000001'
export const TICKER = 'FIC.PA'

let counter = 0
export function tx(over: Partial<Transaction> = {}): Transaction {
  const ref = `ref-${++counter}`
  return {
    id: ref,
    account: 'pea',
    date: '2025-01-02',
    time: '10:00:00',
    isin: ISIN,
    productName: 'FICTIF SA',
    quantity: 1,
    price: 100,
    currency: 'EUR',
    grossLocal: 100,
    amountEUR: 100,
    brokerFeesEUR: 0,
    fxFeesEUR: 0,
    feesEUR: 0,
    orderRef: ref,
    source: 'fictif.csv',
    ...over,
  }
}

export const symbols = (
  over: Partial<SymbolInfo> = {},
  isin = ISIN
): Record<string, SymbolInfo> => ({
  [isin]: { isin, symbol: TICKER, currency: 'EUR', name: 'Fictif', ...over },
})

export const quote = (price: number, over: Partial<StockQuote> = {}): StockQuote => ({
  symbol: TICKER,
  price,
  currency: 'EUR',
  change: 0,
  changePercent: 0,
  marketCap: 0,
  name: 'Fictif',
  ...over,
})

export const days = (...rows: [date: string, close: number, split?: number][]): HistoricalPrice[] =>
  rows.map(([date, close, split]) => ({ date, close, adjClose: close, ...(split ? { split } : {}) }))

export const yearsAgo = (years: number): string =>
  new Date(Date.now() - years * 365.25 * 86_400_000).toISOString().slice(0, 10)
