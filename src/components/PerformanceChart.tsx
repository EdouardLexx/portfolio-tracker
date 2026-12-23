import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { HistoricalPrice, Transaction } from '../types'
import { computePerformance } from '../utils/performance'
import { formatSignedPercent } from '../utils/formatters'
import { SPANS, spanStart, type Span } from '../utils/strata'
import type { MarketHistory } from '../utils/valuation'
import { chartTheme } from '../hooks/useTheme'
import { Section } from './ui/Section'
import { toneOf } from '../utils/tone'
import { Segmented } from './ui/Segmented'

/** One bold line, two quiet ones: it is his portfolio that is being read. */
const SERIES = [
  { id: 'portfolio', label: 'Ton portefeuille', colour: 'var(--color-ink)', dash: undefined },
  { id: 'sp500', label: 'S&P 500', colour: 'var(--color-stocks)', dash: '6 4' },
  { id: 'nasdaq100', label: 'Nasdaq 100', colour: 'var(--color-crypto)', dash: '2 3' },
] as const

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

export function PerformanceChart({
  transactions,
  market,
  spHistory,
  ndxHistory,
}: {
  transactions: Transaction[]
  market: MarketHistory
  spHistory: HistoricalPrice[]
  ndxHistory: HistoricalPrice[]
}) {
  const [span, setSpan] = useState<Span>('ALL')

  const data = useMemo(
    () =>
      computePerformance({
        ...market,
        transactions,
        spHistory,
        ndxHistory,
        startDate: spanStart(span) || '1900-01-01',
      }).series,
    [market, spHistory, ndxHistory, transactions, span]
  )
  const last = data[data.length - 1]

  return (
    <Section
      title="Face aux indices"
      aside={
        <Segmented
          label="Période"
          options={SPANS}
          value={span}
          onChange={setSpan}
          className="w-full sm:w-auto"
        />
      }
    >
      {!last ? (
        <p className="text-muted">Pas encore assez de cours pour tracer cette période.</p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-8 gap-y-2 mb-4">
            {SERIES.map((s) => {
              const value = last[s.id]
              return value == null ? null : (
                <li key={s.id} className="flex items-center gap-2.5">
                  <svg width="22" height="3" aria-hidden>
                    <line
                      x2="22"
                      y1="1.5"
                      y2="1.5"
                      stroke={s.colour}
                      strokeWidth="3"
                      strokeDasharray={s.dash}
                    />
                  </svg>
                  {s.label}
                  <span className={`font-semibold ${toneOf(value)}`}>
                    {formatSignedPercent(value, 1)}
                  </span>
                </li>
              )
            })}
          </ul>
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <ReferenceLine y={0} stroke={chartTheme.muted} />
              <XAxis
                dataKey="date"
                tick={chartTheme.tick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) =>
                  new Date(v).toLocaleDateString(
                    'fr-FR',
                    span === '1M'
                      ? { day: 'numeric', month: 'short' }
                      : { month: 'short', year: '2-digit' }
                  )
                }
                minTickGap={56}
              />
              <YAxis
                tick={chartTheme.tick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v} %`}
                width={56}
              />
              <Tooltip
                labelFormatter={(v) => longDate(String(v))}
                formatter={(value: number, name: string) => [
                  formatSignedPercent(value),
                  SERIES.find((s) => s.id === name)?.label ?? name,
                ]}
                contentStyle={chartTheme.tooltip}
                itemStyle={chartTheme.tooltipItem}
                cursor={chartTheme.cursor}
              />
              {[...SERIES].reverse().map((s) => (
                <Line
                  key={s.id}
                  dataKey={s.id}
                  stroke={s.colour}
                  strokeWidth={s.id === 'portfolio' ? 3 : 2}
                  strokeDasharray={s.dash}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <p className="text-[0.9375rem] text-muted mt-3 max-w-prose">
            Indices convertis en euros, sans dividendes. Tes versements ne comptent pas comme un
            gain ; tes frais sont déduits.
          </p>
        </>
      )}
    </Section>
  )
}
