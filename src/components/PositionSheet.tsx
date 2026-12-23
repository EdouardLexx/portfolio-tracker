import { useMemo, useState } from 'react'
import type { ChartRange, Position, Transaction } from '../types'
import { ACCOUNTS } from '../types'
import { useInstrument } from '../hooks/useInstrument'
import { classOf } from '../utils/assetClass'
import { positionKey } from '../utils/calculations'
import { costOf } from '../utils/cost'
import { formatDate } from '../utils/dates'
import {
  CHART_RANGES,
  hasMarketChart,
  prepareChart,
  rangeChange,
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
import { toneOf } from '../utils/tone'
import { Pill } from './ui/Hero'
import { Monogram, Row } from './ui/Row'
import { Fact, Facts } from './ui/Section'
import { Segmented } from './ui/Segmented'
import { CloseButton, Sheet } from './ui/Sheet'
import { SmoothChart, type ChartLine } from './ui/SmoothChart'

/** Ranges where a purchase, known to the day, has a place on the curve. */
const DAILY: ChartRange[] = ['1mo', '6mo', 'ytd', '1y', '5y', 'max']
const SHOWN = 4

export function PositionSheet({
  position: p,
  transactions,
  onClose,
}: {
  position: Position
  /** Every line of the portfolio, in today's shares. */
  transactions: Transaction[]
  onClose: () => void
}) {
  const [all, setAll] = useState(false)
  const lines = useMemo(
    () => transactions.filter((tx) => positionKey(tx) === p.key),
    [transactions, p.key]
  )
  const accounts = p.accounts
    .map((a) => ACCOUNTS.find((m) => m.kind === a)?.shortLabel ?? a)
    .join(', ')
  const listed = hasMarketChart(p.ticker)

  return (
    <Sheet title={p.name} onClose={onClose} wide bare>
      <div className="flex items-center gap-3.5">
        <Monogram name={p.name} kind={classOf(p.account)} />
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-semibold tracking-tight leading-tight truncate">{p.name}</h2>
          <p className="text-[0.9375rem] text-muted truncate">
            {listed ? `${p.ticker}, ${accounts}` : accounts}
          </p>
        </div>
        <CloseButton />
      </div>

      {listed && <Market symbol={p.ticker} lines={lines} />}

      <div className="rounded-3xl bg-ground dark:bg-sunken p-5 mt-6">
        <h3 className="card-title mb-3">Ta position</h3>
        <Facts>
          <Fact label="Valeur" value={p.priced ? formatEUR(p.currentValueEUR) : 'Sans cours'} />
          <Fact
            label="Gain"
            value={p.priced ? formatSignedEUR(p.pnlEUR) : '—'}
            tone={p.priced ? toneOf(p.pnlEUR) : 'text-muted'}
            note={p.priced ? formatSignedPercent(p.pnlPercent) : undefined}
          />
          <Fact label="Quantité" value={formatQuantity(p.quantity)} />
          <Fact label="Prix d'achat moyen" value={formatEUR(p.avgCostEUR)} note="frais compris" />
          {p.annualPercent != null && (
            <Fact label="Par an" value={formatSignedPercent(p.annualPercent, 1)} />
          )}
          {p.priced && <Fact label="Part du patrimoine" value={`${formatNumber(p.weight, 1)} %`} />}
        </Facts>
      </div>

      <h3 className="card-title mt-7 mb-1">Opérations</h3>
      {(all ? lines : lines.slice(0, SHOWN)).map((tx, i) => (
        <Row
          key={`${tx.id}-${i}`}
          title={tx.quantity < 0 ? 'Vente' : 'Achat'}
          note={formatDate(tx.date)}
          value={tx.quantity < 0 ? `+${formatEUR(-costOf(tx))}` : formatEUR(costOf(tx))}
          valueNote={`${formatQuantity(Math.abs(tx.quantity))} × ${formatMoney(tx.price, tx.currency)}`}
        />
      ))}
      {lines.length > SHOWN && (
        <button onClick={() => setAll(!all)} className="link min-h-11">
          {all ? 'Réduire' : `Tout voir (${lines.length})`}
        </button>
      )}
    </Sheet>
  )
}

/** Point of the curve where a purchase or a sale of that day goes. */
function markersOf(data: ChartPoint[], lines: Transaction[]) {
  if (data.length < 2) return []
  const byPoint = new Map<number, number>()
  for (const tx of lines) {
    const day = Date.parse(`${tx.date}T23:59:59Z`)
    if (day < data[0].t) continue
    // The last point of that day, or the last one before it.
    let index = 0
    while (index + 1 < data.length && data[index + 1].t <= day) index++
    byPoint.set(index, (byPoint.get(index) ?? 0) + tx.quantity)
  }
  return [...byPoint].map(([index, bought]) => ({
    index,
    value: data[index].close,
    hollow: bought < 0,
  }))
}

/**
 * Price and curve over eight ranges, after-hours in grey for "1 j". Prices are
 * public, so discreet mode leaves them.
 */
function Market({ symbol, lines }: { symbol: string; lines: Transaction[] }) {
  const [range, setRange] = useState<ChartRange>('1y')
  const [cursor, setCursor] = useState<number | null>(null)
  const { info, infoError, chart, chartError, chartLoading } = useInstrument(symbol, range)

  const crypto = chart?.instrumentType === 'CRYPTOCURRENCY' || info?.quoteType === 'CRYPTOCURRENCY'
  const timeZone = chart?.timezone ?? info?.timezone ?? 'UTC'
  const currency = info?.currency ?? 'EUR'
  const data = useMemo(() => (chart ? prepareChart(chart, range) : []), [chart, range])
  const move = info ? rangeChange(data, range, info, crypto) : null
  const up = (move?.change ?? 0) >= 0
  const markers = useMemo(
    () => (DAILY.includes(range) ? markersOf(data, lines) : []),
    [data, lines, range]
  )
  const drawn = useMemo<ChartLine[]>(
    () => [
      {
        id: 'price',
        values: data.map((p) => p.regular),
        color: up ? 'var(--color-gain)' : 'var(--color-loss)',
        width: 3,
        fill: true,
      },
      {
        id: 'after',
        values: data.map((p) => p.extended),
        color: 'var(--color-muted)',
        width: 2,
      },
    ],
    [data, up]
  )

  const money = (v: number | null) => (v == null ? '—' : formatMoney(v, currency))
  const period = CHART_RANGES.find((r) => r.range === range)?.period ?? ''
  const at = cursor != null ? data[cursor] : undefined
  const open = info?.marketState === 'REGULAR'
  const when = tooltipFormatter(range, timeZone)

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
        ['Dividende', info.dividendYield ? `${formatNumber(info.dividendYield)} %` : '—'],
      ]
    : []

  const message = (text: string) => (
    <p className="h-[220px] flex items-center justify-center text-center text-muted">{text}</p>
  )

  return (
    <>
      <div className="mt-5 min-h-22">
        {infoError ? (
          <p className="note note-bad">{infoError}</p>
        ) : (
          info && (
            <div className="appear">
              <p className="text-4xl font-semibold tracking-[-0.04em]">
                {at ? money(at.close) : move ? formatMoney(move.price, currency) : money(info.price)}
              </p>
              <div className="flex items-center gap-2.5 mt-2.5 min-h-8">
                {at ? (
                  <span className="text-muted">{when(at.t)}</span>
                ) : (
                  move && (
                    <>
                      <Pill tone={move.change}>{formatSignedPercent(move.percent)}</Pill>
                      <span className="text-[0.9375rem] text-muted">
                        {period}
                        {!open && !crypto && ', marché fermé'}
                      </span>
                    </>
                  )
                )}
              </div>
            </div>
          )
        )}
      </div>

      <div
        className={`mt-3 -mx-5 sm:-mx-7 transition-opacity duration-300 ${chartLoading && data.length ? 'opacity-50' : ''}`}
      >
        {chartError ? (
          message('Graphique indisponible pour cette période.')
        ) : !data.length ? (
          message(chartLoading ? 'Lecture du graphique…' : 'Aucune cotation sur cette période.')
        ) : (
          <SmoothChart
            label={`Cours, ${period}`}
            lines={drawn}
            height={220}
            baseline={range === '1d' && !crypto ? move?.base : undefined}
            markers={markers}
            cursor={cursor}
            onCursor={setCursor}
            describe={(i) => `${when(data[i].t)} : ${money(data[i].close)}`}
            bleed
          />
        )}
      </div>
      <Segmented
        label="Période"
        options={CHART_RANGES.map((r) => ({ id: r.range, label: r.label }))}
        value={range}
        onChange={(next) => {
          setCursor(null)
          setRange(next)
        }}
        className="mt-3"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 mt-2">
        <p className="text-[0.875rem] text-muted">
          {markers.length > 0 &&
            `Points : tes achats${markers.some((m) => m.hollow) ? ', en creux tes ventes' : ''}`}
        </p>
        {stats.length > 0 && (
          <details className="group w-full">
            <summary className="link list-none w-fit min-h-9 flex items-center">
              Chiffres du titre
            </summary>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-4 mt-2 appear">
              {stats.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[0.9375rem] text-muted">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
    </>
  )
}
