import type { Transaction } from '../types'
import { ASSET_CLASSES, classOf, type AssetClass } from './assetClass'
import { costOf } from './cost'
import { toLocalISODate } from './dates'
import type { MarketHistory } from './valuation'
import { buildWealthSeries } from './wealthSeries'

export type Layers = Record<AssetClass, number>

export interface StrataPoint {
  date: string
  layers: Layers
  total: number
}

const NOTHING: Layers = { savings: 0, gold: 0, stocks: 0, crypto: 0 }
const totalOf = (l: Layers) => Math.round((l.savings + l.gold + l.stocks + l.crypto) * 100) / 100

/**
 * Daily value of each kind of wealth. `live` is what the pages show right now:
 * it stands for today, so the chart ends on the figure written above it
 * rather than on yesterday's close.
 */
export function buildStrata(
  transactions: Transaction[],
  market: MarketHistory,
  live?: { date: string; layers: Layers }
): StrataPoint[] {
  const byDate = new Map<string, Partial<Layers>>()
  for (const { id } of ASSET_CLASSES) {
    const own = transactions.filter((tx) => classOf(tx.account) === id)
    for (const { date, total } of buildWealthSeries(own, market)) {
      byDate.set(date, { ...byDate.get(date), [id]: total })
    }
  }

  let last = NOTHING
  const series = [...byDate.keys()].sort().map((date) => {
    // A class says nothing on a day only another one moved: it keeps its value.
    last = { ...last, ...byDate.get(date) }
    return { date, layers: last, total: totalOf(last) }
  })
  if (!live) return series
  return [
    ...series.filter((p) => p.date < live.date),
    { date: live.date, layers: live.layers, total: totalOf(live.layers) },
  ]
}

export type Span = '1M' | '6M' | 'YTD' | '1Y' | '5Y' | 'ALL'

export const SPANS: { id: Span; label: string; since: string }[] = [
  { id: '1M', label: '1 mois', since: 'en un mois' },
  { id: '6M', label: '6 mois', since: 'en six mois' },
  { id: 'YTD', label: String(new Date().getFullYear()), since: 'depuis le 1er janvier' },
  { id: '1Y', label: '1 an', since: 'en un an' },
  { id: '5Y', label: '5 ans', since: 'en cinq ans' },
  { id: 'ALL', label: 'Tout', since: 'depuis le début' },
]

/** First day of the span; an empty string for the whole history. */
export function spanStart(span: Span, now = new Date()): string {
  const d = new Date(now)
  if (span === 'ALL') return ''
  if (span === 'YTD') return `${now.getFullYear()}-01-01`
  if (span === '1M' || span === '6M') {
    const day = d.getDate()
    d.setDate(1)
    d.setMonth(d.getMonth() - (span === '1M' ? 1 : 6))
    // 31 March minus a month is the end of February, not early March.
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  } else {
    d.setFullYear(d.getFullYear() - (span === '1Y' ? 1 : 5))
  }
  return toLocalISODate(d)
}

export interface SpanSummary {
  points: StrataPoint[]
  change: number
  /** Money put in over the span, withdrawals and sales taken off. */
  contributed: number
  /** What the markets and the interest did: the change that was not paid in. */
  gain: number
}

/**
 * What moved over the span, and why. The starting point is the last value
 * known before it, so the first day's own move is counted.
 */
export function summariseSpan(
  series: StrataPoint[],
  transactions: Transaction[],
  start: string
): SpanSummary | null {
  if (!series.length) return null
  const before = series.filter((p) => p.date < start)
  const base = before[before.length - 1]
  const points = base ? [base, ...series.slice(before.length)] : series
  const change = points[points.length - 1].total - (base?.total ?? 0)
  const contributed = transactions
    .filter((tx) => !base || tx.date > base.date)
    .reduce((s, tx) => s + costOf(tx), 0)
  return { points, change, contributed, gain: change - contributed }
}
