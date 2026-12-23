import { useMemo, useState } from 'react'
import type { Transaction } from '../../types'
import { useIsNarrow } from '../../hooks/useIsNarrow'
import { formatEUR, formatRoundEUR, formatSignedRoundEUR } from '../../utils/formatters'
import { SPANS, spanStart, summariseSpan, type Span, type StrataPoint } from '../../utils/strata'
import { Hero, Pill } from '../ui/Hero'
import { Segmented } from '../ui/Segmented'
import { SmoothChart } from '../ui/SmoothChart'

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

/** The total and its curve. A finger on the curve reads any day, up there. */
export function WealthCard({
  total,
  series,
  transactions,
}: {
  total: number
  series: StrataPoint[]
  transactions: Transaction[]
}) {
  const narrow = useIsNarrow()
  const [span, setSpan] = useState<Span>('1Y')
  const [cursor, setCursor] = useState<number | null>(null)

  const summary = useMemo(
    () => summariseSpan(series, transactions, spanStart(span)),
    [series, transactions, span]
  )
  const points = summary?.points
  const lines = useMemo(
    () => [
      {
        id: 'total',
        values: points?.map((p) => p.total) ?? [],
        color: 'var(--color-accent)',
        width: 3,
        fill: true,
      },
    ],
    [points]
  )
  const read = cursor != null ? points?.[cursor] : undefined
  const since = SPANS.find((s) => s.id === span)!.since

  return (
    <section className="card overflow-hidden flex flex-col">
      <Hero
        label={read ? longDate(read.date) : 'Patrimoine'}
        value={read?.total ?? total}
        still={!!read}
      >
        {summary && (
          // Hidden, not removed: the curve must not move under the finger.
          <span
            className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 ${read ? 'invisible' : ''}`}
          >
            <Pill tone={summary.gain}>{formatSignedRoundEUR(summary.gain)}</Pill>
            <span className="text-[0.9375rem] text-muted">
              {summary.gain < 0 ? 'de pertes' : 'gagnés'} {since}
              {Math.abs(summary.contributed) >= 1 &&
                `, ${formatRoundEUR(Math.abs(summary.contributed))} ${summary.contributed < 0 ? 'retirés' : 'versés'}`}
            </span>
          </span>
        )}
      </Hero>
      {points && points.length > 1 && (
        <div className="mt-auto pt-4 -mx-5 sm:-mx-6">
          <SmoothChart
            label="Patrimoine au fil du temps"
            lines={lines}
            height={narrow ? 220 : 290}
            cursor={cursor}
            onCursor={setCursor}
            describe={(i) => `${longDate(points[i].date)} : ${formatEUR(points[i].total)}`}
            soft
            bleed
          />
        </div>
      )}
      <Segmented
        label="Période"
        options={SPANS}
        value={span}
        onChange={(next) => {
          setCursor(null)
          setSpan(next)
        }}
        className="mt-4"
      />
    </section>
  )
}
