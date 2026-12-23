import { useMemo, useState } from 'react'
import type { Position } from '../../types'
import { formatCompactEUR, formatEUR, formatNumber } from '../../utils/formatters'
import { sharesOf, slicesOf } from '../../utils/shares'
import { Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'
import { ShareRing } from '../ui/ShareRing'
import { PortfolioMap } from './PortfolioMap'

/** How the money is spread over the lines held: a ring, or tiles to scale. */
export function SharesCard({
  positions,
  colors,
  onSelect,
}: {
  positions: Position[]
  colors: Map<string, string>
  onSelect: (position: Position) => void
}) {
  const [view, setView] = useState<'ring' | 'map'>('ring')
  const [picked, setPicked] = useState<string | null>(null)
  const [all, setAll] = useState(false)

  const shares = useMemo(() => sharesOf(positions, colors), [positions, colors])
  const slices = useMemo(() => slicesOf(shares), [shares])
  if (!shares.length) return null

  const slice = slices.find((s) => s.id === picked)
  const total = shares.reduce((s, x) => s + x.position.currentValueEUR, 0)
  const grouped = slices.some((s) => s.id === 'others')
  const listed = all || !grouped ? shares : shares.slice(0, slices.length - 1)

  return (
    <Section
      title="Répartition"
      aside={
        <Segmented
          label="Présentation"
          options={[
            { id: 'ring', label: 'Cercle' },
            { id: 'map', label: 'Carte' },
          ]}
          value={view}
          onChange={setView}
        />
      }
    >
      {view === 'map' ? (
        <PortfolioMap shares={shares} onSelect={onSelect} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-6 gap-y-3 appear">
          <ShareRing
            slices={slices}
            picked={slice ? picked : null}
            onPick={setPicked}
            label="Répartition de tes titres"
          >
            {slice ? (
              <>
                <span className="text-2xl font-semibold tracking-[-0.03em]">
                  {formatNumber(slice.percent, 1)} %
                </span>
                <span className="text-[0.8125rem] leading-tight text-muted line-clamp-2">
                  {slice.label}
                </span>
              </>
            ) : (
              <>
                <span className="text-xl font-semibold tracking-[-0.03em]">
                  {formatCompactEUR(total)}
                </span>
                <span className="text-[0.8125rem] text-muted">
                  {shares.length} titre{shares.length > 1 ? 's' : ''}
                </span>
              </>
            )}
          </ShareRing>
          <div className="min-w-0">
            {listed.map(({ position: p, percent, color }) => (
              <button
                key={p.key}
                type="button"
                onClick={() => onSelect(p)}
                onPointerEnter={(e) =>
                  e.pointerType === 'mouse' &&
                  setPicked(slices.some((s) => s.id === p.key) ? p.key : 'others')
                }
                onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
                title={formatEUR(p.currentValueEUR)}
                className="row gap-3! min-h-11! py-1!"
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="flex-1 min-w-0 truncate">{p.name}</span>
                <span className="font-semibold whitespace-nowrap">{formatNumber(percent, 1)} %</span>
              </button>
            ))}
            {grouped && (
              <button onClick={() => setAll(!all)} className="link min-h-11">
                {all ? 'Réduire' : `Voir les ${slices[slices.length - 1].label}`}
              </button>
            )}
          </div>
        </div>
      )}
    </Section>
  )
}
