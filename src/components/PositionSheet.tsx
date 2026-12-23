import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ChartRange, Position, Transaction } from '../types'
import { ACCOUNTS } from '../types'
import { useInstrument } from '../hooks/useInstrument'
import { chartTheme } from '../hooks/useTheme'
import { positionKey } from '../utils/calculations'
import { costOf } from '../utils/cost'
import { formatDate } from '../utils/dates'
import {
  CHART_RANGES,
  axisFormatter,
  hasMarketChart,
  niceTicks,
  prepareChart,
  rangeChange,
  stepDecimals,
  timeTicks,
  tooltipFormatter,
  type ChartPoint,
} from '../utils/instrumentChart'
import {
  formatCompactNumber,
  formatEUR,
  formatMoney,
  formatNumber,
  formatQuantity,
  formatSignedEUR,
  formatSignedPercent,
} from '../utils/formatters'
import { Segmented } from './ui/Segmented'
import { Fact, Facts } from './ui/Section'
import { toneOf } from '../utils/tone'
import { CloseButton, Sheet } from './ui/Sheet'

/** Ranges where a purchase, known to the day, has a place on the curve. */
const DAILY: ChartRange[] = ['1mo', '6mo', 'ytd', '1y', '5y', 'max']

interface PositionSheetProps {
  position: Position
  /** Every line of the portfolio, in today's shares. */
  transactions: Transaction[]
  onClose: () => void
}

export function PositionSheet({ position: p, transactions, onClose }: PositionSheetProps) {
  const lines = useMemo(
    () => transactions.filter((tx) => positionKey(tx) === p.key),
    [transactions, p.key]
  )
  const names = p.accounts
    .map((a) => ACCOUNTS.find((m) => m.kind === a)?.shortLabel ?? a)
    .join(', ')

  return (
    <Sheet title={p.name} onClose={onClose} wide bare>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold leading-tight">{p.name}</h2>
          <p className="text-muted">
            {p.ticker || p.isin}, {names}
          </p>
        </div>
        <CloseButton onClick={onClose} />
      </div>

      {hasMarketChart(p.ticker) && <Market symbol={p.ticker} lines={lines} />}

      <h3 className="section section-title mt-8 mb-4">Ta position</h3>
      <Facts>
        <Fact
          label="Valeur"
          value={p.priced ? formatEUR(p.currentValueEUR) : 'sans cours'}
          note={p.priced ? `${formatNumber(p.weight, 1)} % de ton patrimoine` : undefined}
        />
        <Fact
          label="Gain"
          value={p.priced ? formatSignedEUR(p.pnlEUR) : '—'}
          note={
            p.priced
              ? `${formatSignedPercent(p.pnlPercent)}${
                  p.annualPercent != null ? `, ${formatSignedPercent(p.annualPercent, 1)} par an` : ''
                }`
              : undefined
          }
          tone={p.priced ? toneOf(p.pnlEUR) : 'text-muted'}
        />
        <Fact
          label="Quantité"
          value={formatQuantity(p.quantity)}
          note={`achetée ${formatEUR(p.avgCostEUR)} pièce, frais compris`}
        />
      </Facts>

      <h3 className="font-semibold mt-7 mb-1">
        {lines.length > 1 ? `Tes ${lines.length} opérations` : 'Ton opération'}
      </h3>
      <ul className="divide-y divide-line">
        {lines.slice(0, 30).map((tx, i) => (
          <li key={`${tx.id}-${i}`} className="flex justify-between gap-4 py-2">
            <span>
              {tx.quantity < 0 ? 'Vente' : 'Achat'} du {formatDate(tx.date)}
              <span className="block text-[0.9375rem] text-muted">
                {formatQuantity(Math.abs(tx.quantity))} × {formatMoney(tx.price, tx.currency)}
              </span>
            </span>
            <span className="font-medium whitespace-nowrap">
              {tx.quantity < 0 ? `+${formatEUR(-costOf(tx))}` : formatEUR(costOf(tx))}
            </span>
          </li>
        ))}
      </ul>
      {lines.length > 30 && (
        <p className="text-muted mt-2">
          Et {lines.length - 30} plus anciennes, à retrouver dans Données.
        </p>
      )}
    </Sheet>
  )
}

/** Point of the curve where a purchase or a sale of that day goes. */
function markersOf(data: ChartPoint[], lines: Transaction[]) {
  if (data.length < 2) return []
  const byPoint = new Map<number, { point: ChartPoint; bought: number }>()
  for (const tx of lines) {
    const day = Date.parse(`${tx.date}T23:59:59Z`)
    if (day < data[0].t) continue
    // The last point of that day, or the last one before it.
    let point = data[0]
    for (const candidate of data) {
      if (candidate.t > day) break
      point = candidate
    }
    const known = byPoint.get(point.t)
    byPoint.set(point.t, { point, bought: (known?.bought ?? 0) + tx.quantity })
  }
  return [...byPoint.values()]
}

/**
 * Price, curve over eight ranges (intraday with after-hours for "1 j") and the
 * day's key figures. Prices are public, so discreet mode leaves them.
 */
function Market({ symbol, lines }: { symbol: string; lines: Transaction[] }) {
  const [range, setRange] = useState<ChartRange>('1y')
  const { info, infoError, chart, chartError, chartLoading } = useInstrument(symbol, range)

  const crypto = chart?.instrumentType === 'CRYPTOCURRENCY' || info?.quoteType === 'CRYPTOCURRENCY'
  const timeZone = chart?.timezone ?? info?.timezone ?? 'UTC'
  const currency = info?.currency ?? 'EUR'
  const data = useMemo(() => (chart ? prepareChart(chart, range) : []), [chart, range])
  const move = info ? rangeChange(data, range, info, crypto) : null
  const color = (move?.change ?? 0) >= 0 ? 'var(--color-gain)' : 'var(--color-loss)'
  const period = CHART_RANGES.find((r) => r.range === range)?.period ?? ''
  const showBase = range === '1d' && !crypto && move != null
  const markers = useMemo(
    () => (DAILY.includes(range) ? markersOf(data, lines) : []),
    [data, lines, range]
  )

  const yTicks = useMemo(() => {
    const values = data.map((p) => p.close)
    if (showBase && move) values.push(move.base)
    if (!values.length) return [0, 1]
    return niceTicks(Math.min(...values), Math.max(...values))
  }, [data, showBase, move])
  const xTicks = useMemo(() => timeTicks(data, range, timeZone), [data, range, timeZone])

  const money = (v: number | null) => (v == null ? '—' : formatMoney(v, currency))
  const decimals = yTicks.length > 1 ? stepDecimals(yTicks[1] - yTicks[0]) : 2

  const closedAt =
    info?.time &&
    new Intl.DateTimeFormat('fr-FR', {
      timeZone,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(info.time))
  const open = info?.marketState === 'REGULAR'
  const afterHours =
    info && !open && !crypto && info.postMarketPrice != null && info.postMarketChangePercent != null

  const stats: [string, string][] = info
    ? [
        ['Ouverture', money(info.open)],
        ['Plus haut du jour', money(info.dayHigh)],
        ['Plus bas du jour', money(info.dayLow)],
        ['Plus haut sur un an', money(info.fiftyTwoWeekHigh)],
        ['Plus bas sur un an', money(info.fiftyTwoWeekLow)],
        ['Volume', info.volume ? formatCompactNumber(info.volume) : '—'],
        ['Capitalisation', info.marketCap ? formatCompactNumber(info.marketCap) : '—'],
        ['PER', info.trailingPE ? formatNumber(info.trailingPE) : '—'],
        ['Rendement du dividende', info.dividendYield ? `${formatNumber(info.dividendYield)} %` : '—'],
      ]
    : []

  const message = (text: string) => (
    <p className="h-[280px] flex items-center justify-center text-center text-muted">{text}</p>
  )

  return (
    <>
      <div className="mt-4 min-h-16">
        {infoError ? (
          <p className="note note-bad">{infoError}</p>
        ) : !info ? (
          <p className="text-muted">Lecture du cours…</p>
        ) : (
          <>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-4xl font-semibold tracking-tight">
                {move ? formatMoney(move.price, currency) : money(info.price)}
              </span>
              {move && (
                <span className={`font-semibold ${toneOf(move.change)}`}>
                  {formatSignedPercent(move.percent)}{' '}
                  <span className="text-muted font-normal">{period}</span>
                </span>
              )}
            </p>
            <p className="text-[0.9375rem] text-muted mt-1">
              {open || crypto ? 'Marché ouvert' : `Marché fermé, dernier cours le ${closedAt ?? '—'}`}
              {info.exchange ? ` (${info.exchange})` : ''}
              {afterHours &&
                `. Après la clôture : ${formatMoney(info.postMarketPrice!, currency)}, ${formatSignedPercent(info.postMarketChangePercent!)}`}
            </p>
          </>
        )}
      </div>

      <Segmented
        label="Période"
        options={CHART_RANGES.map((r) => ({ id: r.range, label: r.label }))}
        value={range}
        onChange={setRange}
        className="mt-4 mb-3"
      />

      <div className={chartLoading ? 'opacity-40' : ''}>
        {chartError ? (
          message('Graphique indisponible pour cette période.')
        ) : !data.length ? (
          message(chartLoading ? 'Lecture du graphique…' : 'Aucune cotation sur cette période.')
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={data} margin={{ top: 10, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="t"
                tick={chartTheme.tick}
                tickLine={false}
                axisLine={false}
                tickFormatter={axisFormatter(range, timeZone)}
                ticks={xTicks}
                interval={xTicks ? 0 : 'preserveEnd'}
                minTickGap={xTicks ? 0 : 50}
              />
              <YAxis
                domain={[yTicks[0], yTicks[yTicks.length - 1]]}
                ticks={yTicks}
                tick={chartTheme.tick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => formatNumber(v, decimals)}
                width={64}
                allowDataOverflow
              />
              <Tooltip
                labelFormatter={(t) => tooltipFormatter(range, timeZone)(Number(t))}
                formatter={(v: number, name: string) => [
                  formatMoney(v, currency),
                  name === 'extended' ? 'Après clôture' : 'Cours',
                ]}
                contentStyle={chartTheme.tooltip}
                itemStyle={chartTheme.tooltipItem}
                cursor={chartTheme.cursor}
              />
              {showBase && move && (
                <ReferenceLine
                  y={move.base}
                  stroke={chartTheme.muted}
                  strokeDasharray="2 4"
                  label={{
                    value: `Veille ${formatNumber(move.base)}`,
                    position: 'insideTopRight',
                    fill: chartTheme.muted,
                    fontSize: 13,
                  }}
                />
              )}
              <Area
                type="linear"
                dataKey="regular"
                stroke={color}
                strokeWidth={2}
                fill={color}
                fillOpacity={0.12}
                dot={false}
                isAnimationActive={false}
              />
              <Area
                type="linear"
                dataKey="extended"
                stroke={chartTheme.muted}
                strokeWidth={1.5}
                fill="none"
                dot={false}
                isAnimationActive={false}
              />
              {markers.map(({ point, bought }) => (
                <ReferenceDot
                  key={point.t}
                  x={point.t}
                  y={point.close}
                  r={6}
                  fill={bought >= 0 ? 'var(--color-ink)' : 'var(--color-surface)'}
                  stroke={bought >= 0 ? 'var(--color-surface)' : 'var(--color-ink)'}
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      {markers.length > 0 && (
        <p className="text-[0.9375rem] text-muted mt-1">
          Point plein : tes achats.
          {markers.some((m) => m.bought < 0) && ' Point vide : tes ventes.'}
        </p>
      )}

      {stats.length > 0 && (
        <details className="mt-4">
          <summary className="link list-none">Chiffres du titre</summary>
          <dl className="grid sm:grid-cols-2 gap-x-10 mt-2">
            {stats.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-line py-2">
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  )
}
