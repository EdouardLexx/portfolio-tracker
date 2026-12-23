import { useMemo, useState } from 'react'
import type { Position } from '../../types'
import { useWidth } from '../../hooks/useWidth'
import { formatEUR, formatNumber, formatSignedPercent } from '../../utils/formatters'
import type { DayMoves } from '../../utils/today'
import { treemap } from '../../utils/treemap'
import { Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'

type Mode = 'day' | 'total'

/** Change that gets the full colour: a big day, or a big gain since purchase. */
const FULL: Record<Mode, number> = { day: 4, total: 60 }

function tint(change: number | undefined, mode: Mode): string {
  if (change == null) return 'var(--color-sunken)'
  const strength = Math.round(14 + 50 * Math.min(1, Math.abs(change) / FULL[mode]))
  const pole = change >= 0 ? 'gain' : 'loss'
  return Math.abs(change) < 0.005
    ? 'var(--color-sunken)'
    : `color-mix(in oklab, var(--color-${pole}) ${strength}%, var(--color-ground))`
}

/**
 * Every line held, as large as its weight and as green or red as its change:
 * what matters and how it goes, in one look.
 */
export function PortfolioMap({
  positions,
  day,
  onSelect,
}: {
  positions: Position[]
  day: DayMoves | null
  onSelect: (position: Position) => void
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [chosen, setMode] = useState<Mode>('total')
  const mode = day ? chosen : 'total'
  const height = width < 640 ? 340 : 400

  const tiles = useMemo(
    () =>
      treemap(
        positions
          .filter((p) => p.currentValueEUR > 0)
          .sort((a, b) => b.currentValueEUR - a.currentValueEUR)
          .map((position) => ({ position, value: position.currentValueEUR })),
        width,
        height
      ),
    [positions, width, height]
  )
  if (!positions.some((p) => p.currentValueEUR > 0)) return null

  const dayOf = new Map(day?.moves.map((m) => [m.position.key, m.changePercent]))

  return (
    <Section
      title="Carte du portefeuille"
      aside={
        day && (
          <Segmented
            label="Couleur de la carte"
            options={[
              { id: 'total', label: "Depuis l'achat" },
              { id: 'day', label: day.isToday ? "Aujourd'hui" : 'Dernière séance' },
            ]}
            value={mode}
            onChange={setMode}
          />
        )
      }
    >
      <div ref={ref} className="relative" style={{ height }}>
        {tiles.map(({ item: { position: p }, x, y, width: w, height: h }) => {
          const change = mode === 'day' ? dayOf.get(p.key) : p.pnlPercent
          const text = change == null ? 'pas de séance' : formatSignedPercent(change, 1)
          const large = w > 150 && h > 96
          return (
            <button
              key={p.key}
              onClick={() => onSelect(p)}
              title={`${p.name} : ${formatEUR(p.currentValueEUR)}, ${text}`}
              aria-label={`${p.name}, ${formatNumber(p.weight, 1)} % du portefeuille, ${text}`}
              className="absolute overflow-hidden rounded-[5px] text-left align-top hover:outline-2 hover:-outline-offset-2 hover:outline-ink"
              style={{
                left: x + 1,
                top: y + 1,
                width: Math.max(0, w - 2),
                height: Math.max(0, h - 2),
                backgroundColor: tint(change, mode),
              }}
            >
              {w > 58 && h > 44 && (
                <span
                  className={`absolute inset-0 leading-tight ${large ? 'p-3' : 'px-2 py-1.5 text-[0.9375rem]'}`}
                >
                  <span className={`block font-semibold truncate ${large ? 'text-lg' : ''}`}>
                    {large || p.account === 'gold' ? p.name : p.ticker || p.name}
                  </span>
                  <span className="block truncate">{text}</span>
                  {large && (
                    <span className="absolute left-3 bottom-2.5 text-[0.9375rem]">
                      {formatNumber(p.weight, 1)} %
                    </span>
                  )}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Section>
  )
}
