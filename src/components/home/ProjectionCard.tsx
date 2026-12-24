import { useMemo, useState } from 'react'
import type { Transaction } from '../../types'
import { formatDate } from '../../utils/dates'
import { formatNumber, formatRoundEUR, formatSignedRoundEUR } from '../../utils/formatters'
import { project, wealthStats } from '../../utils/projection'
import { Section } from '../ui/Section'
import { Sheet } from '../ui/Sheet'
import { SmoothChart } from '../ui/SmoothChart'
import { Simulator } from './Simulator'

/** Used when the history gives no return of its own. */
const DEFAULT_RATE = 0.04

export function ProjectionCard({
  transactions,
  currentValue,
  goal,
}: {
  transactions: Transaction[]
  currentValue: number
  goal: number | null
}) {
  const stats = useMemo(() => wealthStats(transactions, currentValue), [transactions, currentValue])
  const [open, setOpen] = useState(false)

  const pace = stats?.pace ?? null
  const rate = pace?.annualReturn ?? DEFAULT_RATE
  const data = useMemo(
    () => (pace ? project(currentValue, pace.contributedPerYear, rate) : []),
    [currentValue, pace, rate]
  )
  const lines = useMemo(
    () => [
      { id: 'central', values: data.map((p) => p.central), color: 'var(--color-accent)', width: 3 },
      {
        id: 'contributed',
        values: data.map((p) => p.contributed),
        color: 'var(--color-muted)',
        width: 2,
        dash: '1 7',
      },
    ],
    [data]
  )
  const band = useMemo(
    () => ({
      low: data.map((p) => p.low),
      high: data.map((p) => p.high),
      color: 'var(--color-accent)',
    }),
    [data]
  )

  if (!stats) return null

  return (
    <Section title="Dans dix ans">
      {pace ? (
        <>
          <p className="text-3xl font-semibold tracking-[-0.035em]">
            {formatRoundEUR(data[data.length - 1].central)}
          </p>
          <p className="text-muted mt-0.5 mb-3">
            si tu gardes ton rythme, à {formatNumber(rate * 100, 1)} % par an
          </p>
          <SmoothChart label="Projection sur dix ans" lines={lines} band={band} height={88} />
        </>
      ) : (
        <p className="text-muted">
          La projection à ton rythme apparaîtra après un an d'historique. Depuis le{' '}
          {formatDate(stats.firstDate)} : {formatRoundEUR(stats.contributedTotal)} versés,{' '}
          {formatSignedRoundEUR(stats.gain)} de gain.
        </p>
      )}
      <button onClick={() => setOpen(true)} className="btn mt-4">
        Et si je versais plus ?
      </button>

      {open && (
        <Sheet title="Et si…" wide onClose={() => setOpen(false)}>
          <Simulator
            currentValue={currentValue}
            perYear={pace?.contributedPerYear ?? null}
            ownRate={pace?.annualReturn ?? null}
            defaultRate={DEFAULT_RATE}
            goal={goal}
          />
        </Sheet>
      )}
    </Section>
  )
}
