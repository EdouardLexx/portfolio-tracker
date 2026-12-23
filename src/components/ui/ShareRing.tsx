import type { ReactNode } from 'react'
import { formatNumber } from '../../utils/formatters'
import type { Slice } from '../../utils/shares'

const SIZE = 270
const R = 88
const WIDTH = 34
const LENGTH = 2 * Math.PI * R
/** Space between two slices, along the ring. */
const GAP = 4
/** Under this, the percentage would run into its neighbour's. */
const LABEL_PERCENT = 4.5

/**
 * Who weighs what, as a ring: the percentage sits beside each slice, and the
 * slice picked is told in the middle.
 */
export function ShareRing({
  slices,
  picked,
  onPick,
  label,
  children,
}: {
  slices: Slice[]
  picked: string | null
  onPick: (id: string | null) => void
  label: string
  /** Middle of the ring. */
  children: ReactNode
}) {
  const placed = slices.map((s, i) => ({
    ...s,
    start: slices.slice(0, i).reduce((sum, x) => sum + x.percent, 0) / 100,
    share: s.percent / 100,
  }))
  const gap = slices.length > 1 ? GAP : 0

  return (
    <div className="relative w-full max-w-72 aspect-square mx-auto">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`${label} : ${slices.map((s) => `${s.label} ${formatNumber(s.percent, 0)} %`).join(', ')}`}
        className="w-full h-full overflow-visible"
        onPointerLeave={(e) => e.pointerType === 'mouse' && onPick(null)}
      >
        <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
          {placed.map((s) => (
            <circle
              key={s.id}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth={s.id === picked ? WIDTH + 8 : WIDTH}
              strokeDasharray={`${Math.max(1.5, s.share * LENGTH - gap)} ${LENGTH}`}
              strokeDashoffset={-(s.start * LENGTH + gap / 2)}
              opacity={picked && s.id !== picked ? 0.35 : 1}
              pointerEvents="stroke"
              onPointerEnter={(e) => e.pointerType === 'mouse' && onPick(s.id)}
              onClick={() => onPick(s.id === picked ? null : s.id)}
              className="cursor-pointer transition-[stroke-dasharray,stroke-dashoffset,stroke-width,opacity] duration-500 ease-soft"
            />
          ))}
        </g>
        {placed.map((s) => {
          if (s.percent < LABEL_PERCENT) return null
          const angle = (s.start + s.share / 2) * 2 * Math.PI - Math.PI / 2
          const far = R + WIDTH / 2 + 18
          return (
            <text
              key={s.id}
              x={SIZE / 2 + far * Math.cos(angle)}
              y={SIZE / 2 + far * Math.sin(angle)}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={13}
              fontWeight={600}
              fill="var(--color-ink)"
              aria-hidden
              className="pointer-events-none"
            >
              {formatNumber(s.percent, 0)}%
            </text>
          )
        })}
      </svg>
      <div className="absolute inset-[29%] flex flex-col items-center justify-center text-center pointer-events-none">
        {children}
      </div>
    </div>
  )
}
