import { useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Transaction } from '../types'
import { wealthStats, project } from '../utils/projection'
import { formatCompactEUR, formatEUR, formatNumber, formatRoundEUR, formatSignedEUR } from '../utils/formatters'
import { formatDate } from '../utils/dates'
import { chartTheme } from '../hooks/useTheme'
import { Fact, Facts, Section } from './ui/Section'
import { toneOf } from '../utils/tone'
import { Segmented } from './ui/Segmented'

/** Used when the history gives no return of its own. */
const DEFAULT_RATE = 0.04
const PRESETS = [0.02, 0.04, 0.06, 0.08]

const SERIES_LABELS: Record<string, string> = {
  central: 'Projection',
  contributed: 'Versements seuls',
}

const key = (colour: string, label: string, dashed = false) => (
  <span className="flex items-center gap-2">
    <span
      className="w-5 border-t-2"
      style={{ borderColor: colour, borderStyle: dashed ? 'dashed' : 'solid' }}
    />
    {label}
  </span>
)

export function WealthProjection({
  transactions,
  currentValue,
}: {
  transactions: Transaction[]
  currentValue: number
}) {
  const stats = useMemo(
    () => wealthStats(transactions, currentValue),
    [transactions, currentValue]
  )
  const [chosen, setChosen] = useState<string | null>(null)

  const own = stats?.pace?.annualReturn ?? null
  const choice = chosen ?? (own == null ? String(DEFAULT_RATE) : 'own')
  const rate = choice === 'own' ? (own ?? DEFAULT_RATE) : Number(choice)
  const data = useMemo(() => {
    if (!stats?.pace) return []
    return project(stats.currentValue, stats.pace.contributedPerYear, rate).map((p) => ({
      ...p,
      // Recharts stacks an area from a [low, high] pair, which draws the
      // uncertainty band without a second filled series hiding the line.
      band: [p.low, p.high] as [number, number],
    }))
  }, [stats, rate])

  if (!stats) return null

  const { pace } = stats
  if (!pace) {
    return (
      <Section title="Dans dix ans">
        <p className="max-w-prose">
          Depuis le {formatDate(stats.firstDate)}, tu as versé {formatEUR(stats.contributedTotal)}{' '}
          et gagné {formatSignedEUR(stats.gain)}.
        </p>
        <p className="text-muted mt-2 max-w-prose">
          La projection à dix ans apparaîtra après un an d'historique. Avant, prolonger quelques
          mois donnerait des chiffres sans aucun sens.
        </p>
      </Section>
    )
  }

  const last = data[data.length - 1]

  return (
    <Section
      title="Dans dix ans"
      aside={
        <Segmented
          label="Rendement retenu"
          options={[
            ...(own != null ? [{ id: 'own', label: `Le tien, ${formatNumber(own * 100, 1)} %` }] : []),
            ...PRESETS.map((r) => ({ id: String(r), label: `${formatNumber(r * 100, 0)} %` })),
          ]}
          value={choice}
          onChange={setChosen}
          className="w-full sm:w-auto"
        />
      }
    >
      <div className="grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-x-12 gap-y-6">
        <Facts className="lg:grid-cols-1! content-start">
          <Fact
            label={`En ${last.label}`}
            value={formatRoundEUR(last.central)}
            note={`entre ${formatCompactEUR(last.low)} et ${formatCompactEUR(last.high)}`}
          />
          <Fact
            label="Dont gagné par les marchés"
            value={formatRoundEUR(last.central - last.contributed)}
            note="le reste vient de tes versements"
          />
          <Fact label="Tes versements, par an" value={formatRoundEUR(pace.contributedPerYear)} />
          <Fact
            label="Ton rendement, par an"
            value={own == null ? '—' : `${formatNumber(own * 100)} %`}
            tone={own == null ? '' : toneOf(own)}
            note="selon la date de chaque versement"
          />
        </Facts>

        <div className="min-w-0">
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="label"
                tick={chartTheme.tick}
                tickLine={false}
                axisLine={{ stroke: chartTheme.grid }}
                minTickGap={16}
              />
              <YAxis
                tick={chartTheme.tick}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => formatCompactEUR(v)}
                width={72}
              />
              <Tooltip
                formatter={(value: number | [number, number], name: string) =>
                  Array.isArray(value)
                    ? [`${formatRoundEUR(value[0])} à ${formatRoundEUR(value[1])}`, 'Fourchette']
                    : [formatRoundEUR(value), SERIES_LABELS[name] ?? name]
                }
                contentStyle={chartTheme.tooltip}
                itemStyle={chartTheme.tooltipItem}
                cursor={chartTheme.cursor}
              />
              <Area
                dataKey="band"
                stroke="none"
                fill="var(--color-ink)"
                fillOpacity={0.1}
                isAnimationActive={false}
              />
              <Line
                dataKey="contributed"
                stroke={chartTheme.muted}
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="central"
                stroke="var(--color-ink)"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-[0.9375rem] text-muted">
            {key('var(--color-ink)', 'Projection, avec 2 points de rendement en plus ou en moins')}
            {key('var(--color-muted)', 'Versements seuls', true)}
          </div>
        </div>
      </div>
      <p className="text-[0.9375rem] text-muted mt-4 max-w-prose">
        Ce n'est pas une prévision : la courbe suppose que ton rythme et ce rendement se répètent
        chaque année, sans inflation ni impôts.
      </p>
    </Section>
  )
}
