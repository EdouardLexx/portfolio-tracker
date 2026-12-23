import { useMemo } from 'react'
import type { Position } from '../../types'
import { useWidth } from '../../hooks/useWidth'
import { formatEUR, formatNumber, formatSignedPercent } from '../../utils/formatters'
import type { Share } from '../../utils/shares'
import { treemap } from '../../utils/treemap'

/** Gain that gets the full tint. */
const FULL_PERCENT = 60

function tint(gain: number): string {
  if (Math.abs(gain) < 0.05) return 'var(--color-sunken)'
  const strength = Math.round(12 + 34 * Math.min(1, Math.abs(gain) / FULL_PERCENT))
  return `color-mix(in oklab, var(--color-${gain > 0 ? 'gain' : 'loss'}) ${strength}%, var(--color-surface))`
}

/** Every line to scale, its weight written on it, green or red as its gain. */
export function PortfolioMap({
  shares,
  onSelect,
}: {
  shares: Share[]
  onSelect: (position: Position) => void
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const height = width < 480 ? 380 : 420
  const tiles = useMemo(
    () =>
      treemap(
        shares.map((share) => ({ ...share, value: share.position.currentValueEUR })),
        width,
        height
      ),
    [shares, width, height]
  )

  return (
    <div ref={ref} className="relative appear" style={{ height }}>
      {tiles.map(({ item: { position: p, percent }, x, y, width: w, height: h }) => {
        const gain = formatSignedPercent(p.pnlPercent, 1)
        const large = w > 130 && h > 90
        return (
          <button
            key={p.key}
            onClick={() => onSelect(p)}
            title={`${p.name} : ${formatEUR(p.currentValueEUR)}, ${gain}`}
            aria-label={`${p.name}, ${formatNumber(percent, 1)} % des titres affichés, ${gain}`}
            className="absolute overflow-hidden rounded-2xl text-left transition-transform duration-300 ease-soft hover:scale-[0.985] active:scale-95"
            style={{
              left: x + 2,
              top: y + 2,
              width: Math.max(0, w - 4),
              height: Math.max(0, h - 4),
              backgroundColor: tint(p.pnlPercent),
            }}
          >
            {w > 46 && h > 44 && (
              <span
                className={`absolute inset-0 leading-snug ${large ? 'p-3.5' : w > 72 ? 'px-2.5 py-2 text-[0.875rem]' : 'px-2 py-1.5 text-[0.75rem]'}`}
              >
                <span className="block font-semibold truncate">{w > 72 ? p.name : (p.ticker || p.name).split(/[.-]/)[0]}</span>
                <span className={`block ${large ? 'text-2xl font-semibold tracking-[-0.03em]' : ''}`}>
                  {formatNumber(percent, large ? 1 : 0)} %
                </span>
                {large && h > 116 && <span className="absolute bottom-3 left-3.5">{gain}</span>}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
