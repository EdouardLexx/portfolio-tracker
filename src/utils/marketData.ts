import type { HistoricalPrice, StockQuote, SymbolInfo, Transaction } from '../types'
import { SAVINGS_KINDS } from '../types'
import {
  fetchFxRates,
  fetchHistory,
  fetchListing,
  fetchQuotes,
  resolveCoins,
  resolveIsins,
} from '../api/stockApi'
import { GOLD_SPOT_SYMBOL, goldHistory } from '../parsers/goldManual'
import { currenciesUsed, type FxRates } from './calculations'
import { splitsOf, type SplitMap } from './splits'
import { symbolKey, tickerOf, type SymbolMap } from './symbols'

/** A quote and when it was read: an old one stands in when Yahoo has none. */
export type DatedQuote = StockQuote & { at: string }

/** What is worth remembering between two openings of the app. */
export interface MarketSnapshot {
  /** Listed securities, coins and the gold ounce, as Yahoo names them. */
  quotes: DatedQuote[]
  rates: FxRates
  splits: SplitMap
  /** Last successful refresh. */
  at: string
}

export interface MarketData extends MarketSnapshot {
  history: Record<string, HistoricalPrice[]>
  fxHistory: Record<string, HistoricalPrice[]>
  spHistory: HistoricalPrice[]
  ndxHistory: HistoricalPrice[]
}

export const EMPTY_MARKET: MarketData = {
  quotes: [],
  rates: { EUR: 1 },
  splits: {},
  at: '',
  history: {},
  fxHistory: {},
  spHistory: [],
  ndxHistory: [],
}

/** Past this age, an old quote says too little to stand in for a missing one. */
const STAND_IN_MS = 30 * 86_400_000

/** Coins, savings and cash are valued by the app itself. */
const isListed = (tx: Transaction) => tx.account !== 'gold' && !SAVINGS_KINDS.includes(tx.account)

export interface Watchlist {
  tickers: string[]
  currencies: string[]
  /** Kinds of gold coins held. */
  coinIds: string[]
  /** First day of the portfolio. */
  from: string
}

/** What has to be priced for these lines. Everything else can change freely. */
export function watchlist(txs: Transaction[], symbols: SymbolMap): Watchlist {
  const listed = txs.filter(isListed)
  const tickers = [
    ...new Set(listed.map((t) => tickerOf(t, symbols)).filter((t): t is string => !!t)),
  ].sort()
  const known = new Map(Object.values(symbols).map((s) => [s.symbol, s.currency]))
  return {
    tickers,
    // The dollar is always needed: gold and the American indices are in dollars.
    currencies: [
      ...new Set([
        'USD',
        ...currenciesUsed(txs),
        ...tickers.map((t) => known.get(t)).filter((c): c is string => !!c),
      ]),
    ].sort(),
    coinIds: [...new Set(txs.filter((t) => t.account === 'gold').map((t) => t.symbol!))].sort(),
    from: txs.map((t) => t.date).sort()[0] ?? '',
  }
}

/**
 * Lines that follow another exchange than the one they were bought on. DEGIRO
 * writes the currency of that exchange; other brokers write euros whatever the
 * market. A line without a suffix follows its main American listing, open as
 * late as any European one: nothing to gain there.
 */
export function misplaced(
  txs: Transaction[],
  symbols: SymbolMap
): { info: SymbolInfo; currency: string }[] {
  const latest = new Map<string, Transaction>()
  for (const tx of txs) {
    if (tx.account !== 'degiro' || tx.quantity <= 0) continue
    const seen = latest.get(tx.isin)
    if (!seen || tx.date > seen.date) latest.set(tx.isin, tx)
  }
  return [...latest].flatMap(([isin, { currency }]) => {
    const info = symbols[isin]
    if (!info || info.manual || !info.currency || !info.symbol.includes('.')) return []
    // Pence and pounds are one market.
    return info.currency === currency || currency === 'GBX' ? [] : [{ info, currency }]
  })
}

/** Looks up the symbols never seen before, and better ones for the misplaced. */
export async function resolveMissing(
  txs: Transaction[],
  known: SymbolMap
): Promise<SymbolInfo[]> {
  const missing = txs.filter((t) => isListed(t) && symbolKey(t) && !known[symbolKey(t)])
  const isins = [...new Set(missing.filter((t) => !t.symbol).map((t) => t.isin))]
  const coins = [...new Set(missing.filter((t) => t.symbol).map((t) => t.symbol!))]

  const [byIsin, byTicker] = await Promise.all([
    resolveIsins(isins),
    // Missing from an older server: the coin then keeps its plain symbol.
    resolveCoins(coins.map((c) => c.replace(/-EUR$/, ''))).catch(() => []),
  ])

  // Product names only leave the browser for what the ISIN alone cannot find.
  const found = new Set(byIsin.map((s) => s.isin))
  const names: Record<string, string> = {}
  for (const tx of missing) {
    if (!tx.symbol && !found.has(tx.isin)) names[tx.isin] = tx.productName
  }
  const byName = await resolveIsins(Object.keys(names), names)
  const resolved = [...byIsin, ...byName, ...byTicker]

  const table = { ...Object.fromEntries(resolved.map((s) => [s.isin, s])), ...known }
  const better = await Promise.all(
    misplaced(txs, table).map(({ info, currency }) =>
      // Missing from an older server: the listing found first still has a price.
      fetchListing(info.isin, info.symbol, currency).catch(() => null)
    )
  )
  return [...resolved, ...better.filter((s) => s !== null)]
}

/** Runs the tasks a few at a time: Yahoo turns away a burst. */
async function inBatches<T>(tasks: (() => Promise<T>)[], size = 6) {
  const results: PromiseSettledResult<T>[] = new Array(tasks.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, tasks.length) }, async () => {
      while (next < tasks.length) {
        const i = next++
        results[i] = await tasks[i]().then(
          (value) => ({ status: 'fulfilled' as const, value }),
          (reason) => ({ status: 'rejected' as const, reason })
        )
      }
    })
  )
  return results
}

/** Fresh quotes over the known ones, which stay where Yahoo has no answer. */
export function mergeQuotes(known: DatedQuote[], fresh: StockQuote[], now: Date): DatedQuote[] {
  const usable = fresh.filter((q) => q.price > 0)
  const answered = new Set(usable.map((q) => q.symbol))
  return [
    ...usable.map((q) => ({ ...q, at: now.toISOString() })),
    ...known.filter(
      (q) => !answered.has(q.symbol) && now.getTime() - Date.parse(q.at) < STAND_IN_MS
    ),
  ]
}

/** Today's prices only: two requests, whatever the size of the portfolio. */
export async function refreshQuotes(list: Watchlist, known: MarketSnapshot): Promise<MarketSnapshot> {
  const [quotes, rates] = await Promise.all([
    fetchQuotes([...list.tickers, GOLD_SPOT_SYMBOL]),
    fetchFxRates(list.currencies),
  ])
  const now = new Date()
  return {
    ...known,
    quotes: mergeQuotes(known.quotes, quotes, now),
    rates: { ...known.rates, ...rates },
    at: now.toISOString(),
  }
}

/** Prices and their whole past. A missing history costs its curve, no more. */
export async function loadMarketData(list: Watchlist, known: MarketData): Promise<MarketData> {
  const { tickers, coinIds, from } = list
  const today = await refreshQuotes(list, known)
  // A currency first heard of with the quote needs its rate and its past too.
  const quoted = today.quotes.filter((q) => tickers.includes(q.symbol)).map((q) => q.currency)
  const unheard = [...new Set(quoted)].filter((c) => c && !today.rates[c])
  if (unheard.length) Object.assign(today.rates, await fetchFxRates(unheard))
  const foreign = [...new Set([...list.currencies, ...quoted])].filter((c) => c && c !== 'EUR')

  const wanted = [
    ...tickers,
    '^GSPC',
    '^NDX',
    ...foreign.map((c) => `EUR${c}=X`),
    ...(coinIds.length ? [GOLD_SPOT_SYMBOL] : []),
  ]
  const settled = await inBatches(wanted.map((symbol) => () => fetchHistory(symbol, from)))
  const past = (symbol: string) => {
    const r = settled[wanted.indexOf(symbol)]
    return r?.status === 'fulfilled' ? r.value : null
  }

  const history: Record<string, HistoricalPrice[]> = {}
  for (const ticker of tickers) history[ticker] = past(ticker) ?? known.history[ticker] ?? []
  const fxHistory: Record<string, HistoricalPrice[]> = {}
  for (const c of foreign) fxHistory[c] = past(`EUR${c}=X`) ?? known.fxHistory[c] ?? []
  const spot = past(GOLD_SPOT_SYMBOL)
  for (const coinId of coinIds) {
    history[coinId] = spot
      ? goldHistory(coinId, spot, fxHistory.USD, today.rates.USD)
      : (known.history[coinId] ?? [])
  }

  // Known splits survive a history that failed to load.
  const loaded = Object.fromEntries(tickers.filter((t) => past(t)).map((t) => [t, history[t]]))
  const splits = { ...known.splits }
  for (const ticker of Object.keys(loaded)) delete splits[ticker]
  Object.assign(splits, splitsOf(loaded))

  return {
    ...today,
    splits,
    history,
    fxHistory,
    spHistory: past('^GSPC') ?? known.spHistory,
    ndxHistory: past('^NDX') ?? known.ndxHistory,
  }
}

/** Currencies learnt from the quotes, for the listings that lacked theirs. */
export function healCurrencies(symbols: SymbolMap, quotes: StockQuote[]): SymbolMap | null {
  const currency = new Map(quotes.map((q) => [q.symbol, q.currency]))
  let changed = false
  const next = Object.fromEntries(
    Object.entries(symbols).map(([key, info]) => {
      const quoted = currency.get(info.symbol)
      if (!quoted || quoted === info.currency) return [key, info]
      changed = true
      return [key, { ...info, currency: quoted }]
    })
  )
  return changed ? next : null
}
