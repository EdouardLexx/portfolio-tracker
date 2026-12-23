import { useMemo, useState } from 'react'
import type { Transaction } from '../../types'
import { formatDate } from '../../utils/dates'
import {
  formatCompactEUR,
  formatNumber,
  formatRoundEUR,
  formatSignedRoundEUR,
} from '../../utils/formatters'
import { project, wealthStats } from '../../utils/projection'
import { toneOf } from '../../utils/tone'
import { Fact, Facts, Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'
import { Sheet } from '../ui/Sheet'
import { SmoothChart } from '../ui/SmoothChart'

/** Used when the history gives no return of its own. */
const DEFAULT_RATE = 0.04
const PRESETS = [0.02, 0.04, 0.06, 0.08]

export function ProjectionCard({
  transactions,
  currentValue,
}: {
  transactions: Transaction[]
  currentValue: number
}) {
  const stats = useMemo(() => wealthStats(transactions, currentValue), [transactions, currentValue])
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const [cursor, setCursor] = useState<number | null>(null)

  const own = stats?.pace?.annualReturn ?? null
  const choice = chosen ?? (own == null ? String(DEFAULT_RATE) : 'own')
  const rate = choice === 'own' ? (own ?? DEFAULT_RATE) : Number(choice)
  const data = useMemo(
    () => (stats?.pace ? project(stats.currentValue, stats.pace.contributedPerYear, rate) : []),
    [stats, rate]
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
  const { pace } = stats
  if (!pace) {
    return (
      <Section title="Dans dix ans">
        <p className="text-muted">
          La projection apparaîtra après un an d'historique. Depuis le {formatDate(stats.firstDate)}
          : {formatRoundEUR(stats.contributedTotal)} versés, {formatSignedRoundEUR(stats.gain)} de
          gain.
        </p>
      </Section>
    )
  }

  const last = data[data.length - 1]
  const shown = cursor != null ? data[cursor] : last

  return (
    <Section
      title="Dans dix ans"
      aside={
        <button onClick={() => setOpen(true)} className="link min-h-9">
          Détails
        </button>
      }
    >
      <p className="text-3xl font-semibold tracking-[-0.035em]">{formatRoundEUR(last.central)}</p>
      <p className="text-muted mt-0.5 mb-3">
        si tu gardes ton rythme, à {formatNumber(rate * 100, 1)} % par an
      </p>
      <SmoothChart label="Projection sur dix ans" lines={lines} band={band} height={88} />

      {open && (
        <Sheet
          title="Dans dix ans"
          wide
          onClose={() => {
            setOpen(false)
            setCursor(null)
          }}
        >
          <p className="text-muted">{cursor != null ? `En ${shown.label}` : `En ${last.label}`}</p>
          <p className="text-4xl font-semibold tracking-[-0.04em]">{formatRoundEUR(shown.central)}</p>
          <p className="text-muted mt-1 mb-4">
            entre {formatCompactEUR(shown.low)} et {formatCompactEUR(shown.high)}, dont{' '}
            {formatCompactEUR(shown.contributed)} de versements
          </p>
          <SmoothChart
            label="Projection sur dix ans"
            lines={lines}
            band={band}
            height={220}
            cursor={cursor}
            onCursor={setCursor}
            describe={(i) => `${data[i].label} : ${formatRoundEUR(data[i].central)}`}
            axis={[data[0].label, data[5].label, last.label]}
          />
          <p className="font-medium mt-6 mb-2">Rendement par an</p>
          <Segmented
            label="Rendement par an"
            options={[
              ...(own != null
                ? [{ id: 'own', label: `Le tien, ${formatNumber(own * 100, 1)} %` }]
                : []),
              ...PRESETS.map((r) => ({ id: String(r), label: `${formatNumber(r * 100, 0)} %` })),
            ]}
            value={choice}
            onChange={setChosen}
          />
          <Facts className="mt-6">
            <Fact label="Tes versements, par an" value={formatRoundEUR(pace.contributedPerYear)} />
            <Fact
              label="Ton rendement, par an"
              value={own == null ? '—' : `${formatNumber(own * 100)} %`}
              tone={own == null ? '' : toneOf(own)}
            />
          </Facts>
          <p className="text-[0.9375rem] text-muted mt-5">
            Ce n'est pas une prévision : la courbe suppose que ton rythme et ce rendement se
            répètent chaque année, sans inflation ni impôts. Le pointillé montre tes versements
            seuls, la zone claire deux points de rendement en plus ou en moins.
          </p>
        </Sheet>
      )}
    </Section>
  )
}
