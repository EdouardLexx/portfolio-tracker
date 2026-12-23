import { useMemo, useState } from 'react'
import type { Position } from '../../types'
import { SAVINGS_KINDS } from '../../types'
import type { Page } from '../../hooks/useRoute'
import { ASSET_CLASSES, classColor, type AssetClass } from '../../utils/assetClass'
import { formatCompactEUR, formatEUR, formatNumber } from '../../utils/formatters'
import { sharesOf, slicesOf, type Slice } from '../../utils/shares'
import type { Layers } from '../../utils/strata'
import { Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'
import { ShareRing } from '../ui/ShareRing'

const PAGE_OF: Record<AssetClass, Page> = {
  stocks: 'placements',
  gold: 'or',
  crypto: 'placements',
  savings: 'epargne',
}

/** What the total is made of, by kind of wealth or line by line. */
export function SplitCard({
  layers,
  positions,
  colors,
  debt,
  onSelect,
  go,
}: {
  layers: Layers
  positions: Position[]
  colors: Map<string, string>
  /** Null without a loan. */
  debt: number | null
  onSelect: (position: Position) => void
  go: (page: Page) => void
}) {
  const [view, setView] = useState<'kinds' | 'lines'>('kinds')
  const [picked, setPicked] = useState<string | null>(null)
  const total = Object.values(layers).reduce((s, v) => s + v, 0)

  const kinds = useMemo<Slice[]>(
    () =>
      ASSET_CLASSES.filter((c) => layers[c.id] > 0).map((c) => ({
        id: c.id,
        label: c.label,
        value: layers[c.id],
        percent: (layers[c.id] / total) * 100,
        color: classColor(c.id),
      })),
    [layers, total]
  )
  const lines = useMemo(
    () =>
      slicesOf(
        sharesOf(
          positions.filter((p) => !SAVINGS_KINDS.includes(p.account)),
          colors
        )
      ),
    [positions, colors]
  )
  const slices = view === 'kinds' ? kinds : lines
  const slice = slices.find((s) => s.id === picked)

  const open = (id: string) => {
    if (view === 'kinds') return go(PAGE_OF[id as AssetClass])
    const position = positions.find((p) => p.key === id)
    if (position) onSelect(position)
    else go('placements')
  }

  return (
    <Section
      title="Répartition"
      aside={
        lines.length > 0 && (
          <Segmented
            label="Répartition par"
            options={[
              { id: 'kinds', label: 'Types' },
              { id: 'lines', label: 'Titres' },
            ]}
            value={view}
            onChange={(next) => {
              setPicked(null)
              setView(next)
            }}
          />
        )
      }
    >
      <div className="max-w-60 mx-auto">
        <ShareRing
          slices={slices}
          picked={slice ? picked : null}
          onPick={setPicked}
          label="Répartition de ton patrimoine"
        >
          <span className="text-xl font-semibold tracking-[-0.03em]">
            {slice
              ? `${formatNumber(slice.percent, 1)} %`
              : formatCompactEUR(slices.reduce((s, x) => s + x.value, 0))}
          </span>
          <span className="text-[0.8125rem] leading-tight text-muted line-clamp-2">
            {slice?.label ?? (view === 'kinds' ? 'au total' : 'de titres')}
          </span>
        </ShareRing>
      </div>
      <div className="mt-1">
        {slices.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => open(s.id)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(s.id)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
            className="row gap-3! min-h-11! py-1!"
          >
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
            <span className="flex-1 min-w-0 truncate">{s.label}</span>
            <span className="text-[0.9375rem] text-muted whitespace-nowrap">{formatEUR(s.value)}</span>
            <span className="font-semibold whitespace-nowrap w-11 text-right">
              {formatNumber(s.percent, 0)} %
            </span>
          </button>
        ))}
      </div>
      {debt != null && debt > 0 && (
        <div className="mt-2 pt-3 border-t border-line">
          <button onClick={() => go('emprunts')} className="row min-h-11! py-1!">
            <span className="flex-1">Emprunts</span>
            <span className="text-muted">−{formatEUR(debt)}</span>
          </button>
          <p className="flex justify-between gap-4 mt-1 font-semibold">
            <span>Patrimoine net</span>
            <span>{formatEUR(total - debt)}</span>
          </p>
        </div>
      )}
    </Section>
  )
}
