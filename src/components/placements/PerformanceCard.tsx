import { useMemo, useState } from 'react'
import type { HistoricalPrice, Transaction } from '../../types'
import { formatSignedPercent } from '../../utils/formatters'
import { computePerformance } from '../../utils/performance'
import { SPANS, spanStart, type Span } from '../../utils/strata'
import { toneOf } from '../../utils/tone'
import type { MarketHistory } from '../../utils/valuation'
import { Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'
import { SmoothChart } from '../ui/SmoothChart'

/** One line leads, two whisper: it is the portfolio that is being read. */
const SERIES = [
  { id: 'portfolio', label: 'Toi', color: 'var(--color-accent)', width: 3 },
  { id: 'sp500', label: 'S&P 500', color: 'var(--color-gold)', width: 1.75 },
  { id: 'nasdaq100', label: 'Nasdaq 100', color: 'var(--color-crypto)', width: 1.75 },
] as const

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

/** The return, payments set aside, against the two indices everyone quotes. */
export function PerformanceCard({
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
  const [span, setSpan] = useState<Span>('1Y')
  const [cursor, setCursor] = useState<number | null>(null)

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
  const lines = useMemo(
    () =>
      SERIES.map((s) => ({
        id: s.id,
        color: s.color,
        width: s.width,
        values: data.map((p) => p[s.id]),
      })),
    [data]
  )
  const shown = data[cursor ?? data.length - 1]

  return (
    <Section title="Performance">
      {!shown ? (
        <p className="text-muted">Pas encore assez de cours pour cette période.</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3 mb-3">
            {SERIES.map((s) => {
              const value = shown[s.id]
              return (
                <div key={s.id} className="min-w-0">
                  <dt className="flex items-center gap-1.5 text-[0.9375rem] text-muted whitespace-nowrap">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}
                  </dt>
                  <dd
                    className={`font-semibold ${s.id === 'portfolio' ? 'text-xl' : 'text-lg'} ${toneOf(value ?? 0)}`}
                  >
                    {value == null ? '—' : formatSignedPercent(value, 1)}
                  </dd>
                </div>
              )
            })}
          </dl>
          <SmoothChart
            label="Performance face aux indices"
            lines={lines}
            height={180}
            baseline={0}
            cursor={cursor}
            onCursor={setCursor}
            describe={(i) =>
              `${longDate(data[i].date)} : ${SERIES.map((s) => {
                const v = data[i][s.id]
                return v == null ? '' : `${s.label} ${formatSignedPercent(v, 1)}`
              }).join(', ')}`
            }
          />
          <p className="text-[0.875rem] text-muted mt-2 mb-3">
            {cursor != null
              ? longDate(shown.date)
              : 'En euros, sans dividendes, frais déduits. Tes versements ne comptent pas.'}
          </p>
        </>
      )}
      <Segmented
        label="Période"
        options={SPANS}
        value={span}
        onChange={(next) => {
          setCursor(null)
          setSpan(next)
        }}
      />
    </Section>
  )
}
