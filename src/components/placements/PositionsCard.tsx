import { useMemo, useState } from 'react'
import type { Position } from '../../types'
import { classOf } from '../../utils/assetClass'
import {
  formatEUR,
  formatQuantity,
  formatSignedEUR,
  formatSignedPercent,
} from '../../utils/formatters'
import { toneOf } from '../../utils/tone'
import { Monogram, Row } from '../ui/Row'
import { Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'
import { PortfolioMap } from './PortfolioMap'

type Sort = 'value' | 'gain' | 'percent' | 'day' | 'name'

const SORTS: { id: Sort; label: string }[] = [
  { id: 'value', label: 'Les plus gros' },
  { id: 'gain', label: 'Gain en euros' },
  { id: 'percent', label: 'Gain en %' },
  { id: 'day', label: 'Dernière séance' },
  { id: 'name', label: 'De A à Z' },
]

/** Every line held, as a list or as a map. The rest is on the line's own sheet. */
export function PositionsCard({
  positions,
  dayPercent,
  onSelect,
}: {
  positions: Position[]
  /** Change of the last session by position, in percent. */
  dayPercent: Map<string, number>
  onSelect: (position: Position) => void
}) {
  const [view, setView] = useState<'list' | 'map'>('list')
  const [sort, setSort] = useState<Sort>('value')

  const rows = useMemo(() => {
    const keyOf = (p: Position): number => {
      if (sort === 'day') return dayPercent.get(p.key) ?? -Infinity
      if (!p.priced) return -Infinity
      return sort === 'gain' ? p.pnlEUR : sort === 'percent' ? p.pnlPercent : p.currentValueEUR
    }
    return [...positions].sort((a, b) =>
      sort === 'name' ? a.name.localeCompare(b.name) : keyOf(b) - keyOf(a) || 0
    )
  }, [positions, sort, dayPercent])

  return (
    <Section
      title="Tes titres"
      aside={
        <Segmented
          label="Présentation"
          options={[
            { id: 'list', label: 'Liste' },
            { id: 'map', label: 'Carte' },
          ]}
          value={view}
          onChange={setView}
        />
      }
    >
      {view === 'map' ? (
        <PortfolioMap positions={positions} onSelect={onSelect} />
      ) : (
        <div className="appear">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Trier les titres"
            className="bg-transparent text-[0.9375rem] font-medium text-muted min-h-9 -ml-1 rounded-lg"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          {rows.map((p) => {
            const day = dayPercent.get(p.key)
            return (
              <Row
                key={p.key}
                lead={<Monogram name={p.name} kind={classOf(p.account)} />}
                title={p.name}
                note={`${formatQuantity(p.quantity)} × ${
                  p.priced ? formatEUR(p.currentPriceEUR) : formatEUR(p.avgCostEUR)
                }`}
                value={p.priced ? formatEUR(p.currentValueEUR) : 'Sans cours'}
                valueNote={
                  !p.priced ? (
                    'à corriger'
                  ) : sort === 'day' ? (
                    <span className={toneOf(day ?? 0)}>
                      {day == null ? '—' : `${formatSignedPercent(day)} à la séance`}
                    </span>
                  ) : (
                    <span className={toneOf(p.pnlEUR)}>
                      {sort === 'gain' ? formatSignedEUR(p.pnlEUR) : formatSignedPercent(p.pnlPercent, 1)}
                    </span>
                  )
                }
                onClick={() => onSelect(p)}
              />
            )
          })}
        </div>
      )}
    </Section>
  )
}
