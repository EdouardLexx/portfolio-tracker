import { useMemo, useState } from 'react'
import {
  formatCompactEUR,
  formatNumber,
  formatRoundEUR,
  formatSignedRoundEUR,
} from '../../utils/formatters'
import { monthIn, yearsToReach } from '../../utils/goal'
import { project } from '../../utils/projection'
import { Slider } from '../ui/Slider'
import { SmoothChart } from '../ui/SmoothChart'

const YEARS = 10
const MAX_YEARS = 30

/** Months of difference in words, « 2 ans et 3 mois ». */
function inWords(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [years && `${years} an${years > 1 ? 's' : ''}`, rest && `${rest} mois`]
    .filter(Boolean)
    .join(' et ')
}

/** Three things to change, and the curve that answers at once. */
export function Simulator({
  currentValue,
  perYear,
  ownRate,
  defaultRate,
  goal,
}: {
  currentValue: number
  /** Null under a year of history. */
  perYear: number | null
  ownRate: number | null
  defaultRate: number
  goal: number | null
}) {
  // The sliders show round figures; what they have not changed keeps its exact
  // value, so the curve starts on the very amount the card shows.
  const exactYear = perYear ?? 0
  const exactRate = ownRate ?? defaultRate
  const startMonthly = Math.round(exactYear / 120) * 10
  const startRate = Math.round(exactRate * 1000) / 10
  const [monthly, setMonthly] = useState(startMonthly)
  const [rate, setRate] = useState(startRate)
  const [years, setYears] = useState(YEARS)
  const [cursor, setCursor] = useState<number | null>(null)

  const step = startMonthly > 1500 ? 50 : 10
  const minMonthly = Math.min(0, Math.floor(startMonthly / 100) * 100)
  const maxMonthly = Math.max(1000, Math.ceil((Math.abs(startMonthly) * 3) / 500) * 500)
  const extra = monthly - startMonthly
  const wantedYear = exactYear + extra * 12
  const wantedRate = rate === startRate ? exactRate : rate / 100
  const changed = extra !== 0 || rate !== startRate || years !== YEARS

  const data = useMemo(
    () => project(currentValue, wantedYear, wantedRate, years),
    [currentValue, wantedYear, wantedRate, years]
  )
  const before = useMemo(
    () => project(currentValue, exactYear, exactRate, years),
    [currentValue, exactYear, exactRate, years]
  )
  const lines = useMemo(
    () => [
      { id: 'central', values: data.map((p) => p.central), color: 'var(--color-accent)', width: 3 },
      {
        id: 'before',
        values: before.map((p) => p.central),
        color: 'var(--color-muted)',
        width: 2,
        dash: '1 7',
      },
    ],
    [data, before]
  )
  const band = useMemo(
    () => ({
      low: data.map((p) => p.low),
      high: data.map((p) => p.high),
      color: 'var(--color-accent)',
    }),
    [data]
  )

  const at = Math.min(cursor ?? years, years)
  const point = data[at]
  const gap = point.central - before[at].central
  const usual = perYear == null ? "qu'en ne versant rien" : "qu'à ton rythme actuel"

  const reach = goal && goal > currentValue ? yearsToReach(currentValue, wantedYear, wantedRate, goal) : null
  const reachBefore =
    goal && goal > currentValue
      ? yearsToReach(currentValue, exactYear, exactRate, goal)
      : null
  const saved = reach != null && reachBefore != null ? Math.round((reachBefore - reach) * 12) : 0

  return (
    <>
      <p className="text-muted">En {point.label}</p>
      <p className="text-4xl font-semibold tracking-[-0.04em]">{formatRoundEUR(point.central)}</p>
      <p className="text-muted mt-1 mb-4 min-h-[2.8em] sm:min-h-0">
        {Math.abs(gap) < 1 ? (
          <>
            entre {formatCompactEUR(point.low)} et {formatCompactEUR(point.high)} selon les marchés
          </>
        ) : (
          <>
            <span className="font-medium text-ink">{formatRoundEUR(Math.abs(gap))}</span>{' '}
            {gap > 0 ? 'de plus' : 'de moins'} {usual}
          </>
        )}
      </p>
      <SmoothChart
        label={`Simulation sur ${years} ans`}
        lines={lines}
        band={band}
        height={200}
        cursor={cursor == null ? null : at}
        onCursor={setCursor}
        describe={(i) => `${data[i].label} : ${formatRoundEUR(data[i].central)}`}
        axis={[data[0].label, data[Math.round(years / 2)].label, data[years].label]}
      />

      <div className="mt-6 grid gap-2">
        <Slider
          label="Versement par mois"
          value={monthly}
          min={minMonthly}
          max={maxMonthly}
          step={step}
          text={formatRoundEUR(monthly)}
          note={extra ? formatSignedRoundEUR(extra) : undefined}
          onChange={setMonthly}
        />
        <Slider
          label="Rendement par an"
          value={rate}
          min={Math.min(0, Math.floor(startRate))}
          max={Math.max(12, Math.ceil(startRate))}
          step={0.5}
          text={`${formatNumber(rate, Number.isInteger(rate) ? 0 : 1)} %`}
          note={rate === startRate && ownRate != null ? 'le tien' : undefined}
          onChange={setRate}
        />
        <Slider
          label="Durée"
          value={years}
          min={5}
          max={MAX_YEARS}
          step={1}
          text={`${years} ans`}
          onChange={setYears}
        />
      </div>

      {goal != null && goal > currentValue && (
        <p className="note mt-4">
          {reach == null ? (
            <>Objectif de {formatRoundEUR(goal)} hors de portée à ce rythme.</>
          ) : (
            <>
              Objectif de {formatRoundEUR(goal)} atteint vers {monthIn(reach)}
              {saved ? `, ${inWords(Math.abs(saved))} plus ${saved > 0 ? 'tôt' : 'tard'}` : ''}.
            </>
          )}
        </p>
      )}
      {changed && (
        <button
          onClick={() => {
            setMonthly(startMonthly)
            setRate(startRate)
            setYears(YEARS)
          }}
          className="btn mt-4"
        >
          {perYear == null ? 'Tout remettre à zéro' : 'Revenir à mon rythme'}
        </button>
      )}
      <p className="text-[0.9375rem] text-muted mt-5">
        Ce n'est pas une prévision : le rendement choisi se répète chaque année, sans inflation ni
        impôts. Le pointillé est {perYear == null ? 'ce que tu as déjà, sans rien verser' : 'ton rythme actuel'}, la zone claire deux points de rendement en plus
        ou en moins.
      </p>
    </>
  )
}
