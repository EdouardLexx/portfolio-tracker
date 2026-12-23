import type { HistoricalPrice, Transaction } from '../types'
import { costOf } from './cost'
import { DUST, isSale } from './order'
import { tickerOf } from './symbols'
import { carryForward, createValuer, type MarketHistory } from './valuation'

export interface PerformancePoint {
  date: string
  portfolio: number
  sp500: number | null
  nasdaq100: number | null
}

export interface PerformanceDiagnostics {
  /** Days the portfolio could not be valued (a holding had no price yet). */
  skippedDays: string[]
  /** Cash flows still waiting to be netted out, if any remain at the end. */
  unappliedCashFlow: number
  /** Daily moves beyond the threshold, to spot artefacts. */
  outliers: { date: string; changePercent: number }[]
  pointCount: number
}

export interface PerformanceResult {
  series: PerformancePoint[]
  diagnostics: PerformanceDiagnostics
}

export interface PerformanceInput extends MarketHistory {
  /** In today's shares: see `applySplits`. */
  transactions: Transaction[]
  spHistory: HistoricalPrice[]
  ndxHistory: HistoricalPrice[]
  startDate?: string
}

/**
 * An American index as a euro investor lived it. Left in dollars, holding
 * exactly the index would read as beating it or trailing it by whatever the
 * dollar did. Empty without a dollar history: no line beats a wrong one.
 */
function indexInEUR(index: HistoricalPrice[], usd: HistoricalPrice[] = []): HistoricalPrice[] {
  const rateAt = carryForward(usd)
  return [...index]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((day) => {
      const rate = rateAt(day.date) ?? usd[0]?.close
      if (!rate) return []
      const close = day.close / rate
      return [{ date: day.date, close, adjClose: close }]
    })
}

/**
 * Time-weighted return: daily returns chained with contributions netted out,
 * so the curve shows performance rather than how much was paid in.
 *
 * Money put in is taken as working from the start of its day, money taken out
 * as leaving at its end. Setting a purchase against the previous evening's
 * value alone would make its fees, or its move of the day, weigh on a
 * portfolio that may have been a hundred times smaller.
 */
export function computePerformance({
  transactions,
  history,
  fxHistory,
  spHistory,
  ndxHistory,
  rates,
  symbols,
  startDate = '1900-01-01',
}: PerformanceInput): PerformanceResult {
  const nothing = (skippedDays: string[] = [], unappliedCashFlow = 0): PerformanceResult => ({
    series: [],
    diagnostics: { skippedDays, unappliedCashFlow, outliers: [], pointCount: 0 },
  })
  if (!transactions.length || !Object.keys(history).length) return nothing()

  const valuer = createValuer({ history, fxHistory, rates, symbols })

  interface Day {
    shares: Map<string, number>
    paidIn: number
    takenOut: number
  }
  const days = new Map<string, Day>()
  for (const tx of transactions) {
    const ticker = tickerOf(tx, symbols)
    if (!ticker || !valuer.isPriced(ticker)) continue
    let day = days.get(tx.date)
    if (!day) days.set(tx.date, (day = { shares: new Map(), paidIn: 0, takenOut: 0 }))
    // Netted over the day: the order of its trades does not matter here.
    day.shares.set(ticker, (day.shares.get(ticker) ?? 0) + tx.quantity)
    if (isSale(tx)) day.takenOut -= costOf(tx)
    else day.paidIn += costOf(tx)
  }

  // A US holiday must not drop a day on which the portfolio itself traded.
  const allDates = new Set<string>()
  Object.values(history).forEach((h) => h.forEach((d) => allDates.add(d.date)))
  spHistory.forEach((d) => allDates.add(d.date))
  transactions.forEach((t) => allDates.add(t.date))

  const holdings = new Map<string, number>()
  const raw: { date: string; twr: number }[] = []
  const skippedDays: string[] = []
  let cumulative = 1
  let prevValue: number | null = null
  // Carried so a day that cannot be valued does not swallow its trades.
  let paidIn = 0
  let takenOut = 0

  const chain = (date: string, value: number) => {
    if (prevValue !== null && prevValue > 0) {
      const dailyReturn = (value + takenOut) / (prevValue + paidIn)
      if (Number.isFinite(dailyReturn) && dailyReturn > 0) cumulative *= dailyReturn
    }
    paidIn = 0
    takenOut = 0
    raw.push({ date, twr: cumulative })
  }

  for (const date of [...allDates].sort()) {
    const day = days.get(date)
    if (day) {
      paidIn += day.paidIn
      takenOut += day.takenOut
      for (const [ticker, shares] of day.shares) {
        // A sale of shares bought before the imported history cannot go short.
        holdings.set(ticker, Math.max(0, (holdings.get(ticker) ?? 0) + shares))
      }
    }

    const held = [...holdings].filter(([, shares]) => shares > DUST)
    if (!held.length) {
      // Everything sold: the proceeds close the period, which restarts with
      // the next purchase instead of being carried into it.
      if (prevValue !== null && prevValue > 0 && takenOut > 0) chain(date, 0)
      paidIn = 0
      takenOut = 0
      prevValue = null
      continue
    }

    let value: number | null = 0
    for (const [ticker, shares] of held) {
      const price = valuer.priceEUR(ticker, date)
      value = price == null || value == null ? null : value + shares * price
    }
    if (value == null) {
      skippedDays.push(date)
      continue
    }

    chain(date, value)
    prevValue = value
  }

  const unapplied = paidIn - takenOut
  const windowed = raw.filter((p) => p.date >= startDate)
  if (!windowed.length) return nothing(skippedDays, unapplied)

  const twrBase = windowed[0].twr
  /** Change of an index since the first day shown, in percent. */
  const since = (index: HistoricalPrice[]) => {
    const at = carryForward(indexInEUR(index, fxHistory.USD))
    const base = at(windowed[0].date)
    return (date: string) => {
      const close = at(date)
      return close != null && base ? Math.round((close / base - 1) * 10000) / 100 : null
    }
  }
  const sp = since(spHistory)
  const ndx = since(ndxHistory)

  const series: PerformancePoint[] = windowed.map((p) => ({
    date: p.date,
    portfolio: Math.round((p.twr / twrBase - 1) * 10000) / 100,
    sp500: sp(p.date),
    nasdaq100: ndx(p.date),
  }))

  const outliers: { date: string; changePercent: number }[] = []
  for (let i = 1; i < series.length; i++) {
    const change = series[i].portfolio - series[i - 1].portfolio
    if (Math.abs(change) > 12) {
      outliers.push({ date: series[i].date, changePercent: change })
    }
  }

  return {
    series,
    diagnostics: {
      skippedDays,
      unappliedCashFlow: unapplied,
      outliers,
      pointCount: series.length,
    },
  }
}
