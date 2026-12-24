import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Transaction } from '../types'
import {
  EMPTY_MARKET,
  healCurrencies,
  loadMarketData,
  refreshQuotes,
  resolveMissing,
  watchlist,
  type MarketData,
} from '../utils/marketData'
import { loadMarket, saveMarket } from '../utils/store'
import { symbolKey, type SymbolMap } from '../utils/symbols'
import { localToday } from '../utils/dates'

/** Prices older than this are read again while the page is being looked at. */
const REFRESH_MS = 5 * 60_000
const CHECK_MS = 30_000

/** Changes only when something new has to be priced. */
function loadKey(txs: Transaction[], symbols: SymbolMap): string {
  const unknown = [...new Set(txs.map(symbolKey))].filter((k) => k && !symbols[k]).sort()
  return JSON.stringify([watchlist(txs, symbols), unknown])
}

/**
 * Prices of the portfolio, kept up to date. It opens on the last known ones,
 * so the page never shows a portfolio stripped of its value while the market
 * loads, and keeps them when Yahoo does not answer.
 */
export function useMarketData(
  transactions: Transaction[],
  symbols: SymbolMap,
  /** False while the portfolio is still being read at start. */
  ready: boolean,
  commitSymbols: (update: (stored: SymbolMap) => SymbolMap) => SymbolMap
) {
  const [market, setMarket] = useState<MarketData>(() => ({ ...EMPTY_MARKET, ...loadMarket() }))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** One attempt has ended: what is still missing will not come by itself. */
  const [settled, setSettled] = useState(false)

  const latest = useRef({ transactions, symbols, market })
  useEffect(() => {
    latest.current = { transactions, symbols, market }
  })
  const loadId = useRef(0)
  const loadedKey = useRef('')
  const lastAttempt = useRef(0)
  const lastFullDay = useRef('')

  const load = useCallback(
    async (full: boolean) => {
      // A slower, older load must not land on top of a newer one.
      const id = ++loadId.current
      const current = () => id === loadId.current
      const { transactions: txs, symbols: known, market: before } = latest.current
      lastAttempt.current = Date.now()
      // The regular reading of today's prices goes unnoticed.
      if (full) setLoading(true)
      setError(null)

      let table = known
      let symbolFailure: unknown = null
      try {
        const found = await resolveMissing(txs, known)
        if (!current()) return
        if (found.length) {
          table = commitSymbols((stored) => ({
            ...stored,
            ...Object.fromEntries(
              found.filter((s) => !stored[s.isin]?.manual).map((s) => [s.isin, s])
            ),
          }))
        }
      } catch (err) {
        // The lines already known can still be priced.
        symbolFailure = err
      }

      try {
        if (!current()) return
        loadedKey.current = loadKey(txs, table)
        const list = watchlist(txs, table)
        const next =
          full && txs.length
            ? await loadMarketData(list, before)
            : { ...before, ...(await refreshQuotes(list, before)) }
        if (!current()) return

        const healed = healCurrencies(table, next.quotes)
        if (healed) {
          table = commitSymbols((stored) => healCurrencies(stored, next.quotes) ?? stored)
          loadedKey.current = loadKey(txs, table)
        }
        setMarket(next)
        saveMarket({ quotes: next.quotes, rates: next.rates, splits: next.splits, at: next.at })
        if (full) lastFullDay.current = localToday()
        if (symbolFailure) throw symbolFailure
      } catch (err) {
        if (current()) setError(err instanceof Error ? err.message : 'Erreur inconnue')
      } finally {
        if (current()) {
          setLoading(false)
          setSettled(true)
        }
      }
    },
    [commitSymbols]
  )

  const key = useMemo(() => loadKey(transactions, symbols), [transactions, symbols])
  useEffect(() => {
    if (!ready || key === loadedKey.current) return
    loadedKey.current = key
    // Fetching is this effect's job: the loading flag flips with it.
    // oxlint-disable-next-line react/set-state-in-effect
    load(true)
  }, [ready, key, load])

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || !ready) return
      if (Date.now() - lastAttempt.current < REFRESH_MS) return
      load(lastFullDay.current !== localToday())
    }
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [ready, load])

  const refresh = useCallback(() => load(true), [load])
  const reset = useCallback(() => {
    loadId.current++
    loadedKey.current = ''
    setMarket(EMPTY_MARKET)
    setSettled(false)
    setError(null)
  }, [])

  return { market, loading, error, settled, refresh, reset }
}
