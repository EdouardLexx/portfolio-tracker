import { useMemo, useState } from 'react'
import type { Position, Transaction } from '../../types'
import { formatRoundEUR, formatSignedEUR, formatSignedPercent, formatSignedRoundEUR } from '../../utils/formatters'
import { monthLines, monthTotals, monthsOf, type MonthLine } from '../../utils/recap'
import type { StrataPoint } from '../../utils/strata'
import { toneOf } from '../../utils/tone'
import type { MarketHistory } from '../../utils/valuation'
import { Icon } from '../ui/Icon'
import { Row } from '../ui/Row'
import { Fact, Facts, Section } from '../ui/Section'
import { Sheet } from '../ui/Sheet'
import { MonthBars } from './MonthBars'

/** Months side by side in the panel. */
const YEAR = 12

const monthName = (month: string, options: Intl.DateTimeFormatOptions) =>
  new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString('fr-FR', options)
const title = (month: string) => {
  const name = monthName(month, { month: 'long', year: 'numeric' })
  return name[0].toUpperCase() + name.slice(1)
}

/** One month told on one page: paid in, earned, and the lines that made it. */
export function RecapCard({
  transactions,
  positions,
  series,
  market,
  onSelect,
}: {
  transactions: Transaction[]
  positions: Position[]
  series: StrataPoint[]
  market: MarketHistory
  onSelect: (position: Position) => void
}) {
  const months = useMemo(() => monthsOf(transactions), [transactions])
  const totals = useMemo(() => monthTotals(months, series, transactions), [months, series, transactions])
  /** Counted back from the current month, which a new day may change. */
  const [back, setBack] = useState(0)
  const [open, setOpen] = useState(false)

  const at = Math.max(0, months.length - 1 - back)
  const month = months[at]
  const lines = useMemo(
    () => (month ? monthLines(month, transactions, positions, market) : []),
    [month, transactions, positions, market]
  )
  if (!month) return null

  const total = totals[at]
  const best = lines[0]
  const worst = lines.length > 1 ? lines[lines.length - 1] : undefined
  const window = Math.max(0, Math.min(at - YEAR + 1, months.length - YEAR))
  const go = (index: number) => setBack(months.length - 1 - index)

  const line = (l: MonthLine, note?: string) => (
    <Row
      key={l.key}
      title={l.name}
      note={note}
      value={<span className={toneOf(l.percent)}>{formatSignedPercent(l.percent, 1)}</span>}
      valueNote={formatSignedEUR(l.gainEUR)}
      onClick={l.position ? () => onSelect(l.position!) : undefined}
    />
  )
  const arrows = (
    <div className="flex -mr-2">
      <button
        onClick={() => go(at - 1)}
        disabled={at === 0}
        aria-label="Mois précédent"
        className="btn btn-quiet btn-icon"
      >
        <Icon name="chevron" className="w-4.5 h-4.5 rotate-180" />
      </button>
      <button
        onClick={() => go(at + 1)}
        disabled={at === months.length - 1}
        aria-label="Mois suivant"
        className="btn btn-quiet btn-icon"
      >
        <Icon name="chevron" className="w-4.5 h-4.5" />
      </button>
    </div>
  )
  const headline = (
    <>
      <p aria-live="polite" className={`text-3xl font-semibold tracking-[-0.035em] ${toneOf(total.gain)}`}>
        {formatSignedRoundEUR(total.gain)}
      </p>
      <p className="text-muted mt-0.5">
        {total.gain < 0 ? 'perdus' : 'gagnés'}{' '}
        {at === months.length - 1 ? 'depuis le début du mois' : 'dans le mois'}
      </p>
    </>
  )
  const facts = (
    <Facts className="mt-4">
      <Fact
        label={total.contributed < -0.5 ? 'Retiré' : 'Versé'}
        value={formatRoundEUR(Math.abs(total.contributed))}
      />
      <Fact
        label={at === months.length - 1 ? 'Patrimoine' : 'En fin de mois'}
        value={formatRoundEUR(total.value)}
      />
    </Facts>
  )

  return (
    <Section title={title(month)} aside={arrows}>
      {headline}
      {facts}
      {best && (
        <div className="mt-3">
          {line(best, worst ? 'Meilleur titre' : 'Ton seul titre')}
          {worst && line(worst, 'Moins bon titre')}
        </div>
      )}
      <button onClick={() => setOpen(true)} className="link min-h-11 -mb-2">
        Voir le mois en détail
      </button>

      {open && (
        <Sheet title={title(month)} onClose={() => setOpen(false)}>
          {headline}
          <MonthBars
            months={totals.slice(window, window + YEAR).map((t) => ({
              id: t.month,
              label: monthName(t.month, { month: 'narrow' }),
              name: title(t.month),
              value: t.gain,
            }))}
            picked={month}
            onPick={(id) => go(months.indexOf(id))}
          />
          {facts}
          {lines.length > 0 && (
            <>
              <h3 className="card-title mt-7 mb-1">Tes titres ce mois-là</h3>
              {lines.map((l) => line(l))}
            </>
          )}
          <p className="text-[0.9375rem] text-muted mt-4">
            Gagné : ce que les cours et les intérêts ont ajouté, versements mis à part. Le
            pourcentage d'un titre se rapporte à sa valeur en début de mois et à tes achats du mois.
          </p>
        </Sheet>
      )}
    </Section>
  )
}
