import { useMemo } from 'react'
import { useWidth } from '../../hooks/useWidth'
import { ASSET_CLASSES, classColor } from '../../utils/assetClass'
import { formatCompactEUR, formatEUR } from '../../utils/formatters'
import { niceTicks } from '../../utils/instrumentChart'
import type { StrataPoint } from '../../utils/strata'

const TOP = 28
const AXIS = 26

const shortDate = (iso: string, days: number) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(
    'fr-FR',
    days > 200 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }
  )

/** Two points a pixel would be drawn on top of each other: keep one in n. */
function thin<T>(points: T[], max: number): T[] {
  if (points.length <= max) return points
  const step = (points.length - 1) / (max - 1)
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)])
}

/**
 * The portfolio as layers of ground, edge to edge: savings at the bottom,
 * then gold, stocks and crypto. A finger or a mouse reads any day; the page
 * shows that day's figures in its own text, so the chart needs no tooltip.
 */
export function StrataChart({
  points: all,
  debtOn,
  cursor,
  onCursor,
}: {
  points: StrataPoint[]
  /** What was still owed on a day; draws the net line. */
  debtOn?: (date: string) => number
  cursor: string | null
  onCursor: (date: string | null) => void
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const height = width < 640 ? 280 : 360

  const points = useMemo(() => thin(all, Math.max(2, Math.floor(width / 2))), [all, width])
  const net = useMemo(
    () => (debtOn ? points.map((p) => p.total - debtOn(p.date)) : null),
    [points, debtOn]
  )

  const drawing = useMemo(() => {
    if (!width || points.length < 2) return null
    const ticks = niceTicks(
      Math.min(0, ...(net ?? [])),
      Math.max(1, ...points.map((p) => p.total)),
      width < 640 ? 4 : 5
    )
    const [low, high] = [ticks[0], Math.max(...points.map((p) => p.total), 1)]
    const first = Date.parse(points[0].date)
    const span = Date.parse(points[points.length - 1].date) - first || 1
    const x = (date: string) => ((Date.parse(date) - first) / span) * width
    const y = (value: number) =>
      TOP + (1 - (value - low) / (high - low)) * (height - TOP - AXIS)

    const xs = points.map((p) => x(p.date))
    let floor = points.map(() => 0)
    const layers = ASSET_CLASSES.flatMap(({ id }) => {
      if (points.every((p) => p.layers[id] <= 0)) return []
      const roof = points.map((p, i) => floor[i] + Math.max(0, p.layers[id]))
      const up = roof.map((v, i) => `${xs[i].toFixed(1)},${y(v).toFixed(1)}`)
      const down = floor.map((v, i) => `${xs[i].toFixed(1)},${y(v).toFixed(1)}`).reverse()
      floor = roof
      return [{ id, area: `M${up.join('L')}L${down.join('L')}Z`, edge: `M${up.join('L')}` }]
    })
    const labels = Math.max(2, Math.min(6, Math.floor(width / 150)))
    return {
      xs,
      y,
      layers,
      ticks: ticks.filter((t) => t !== 0 && t <= high),
      net: net && `M${net.map((v, i) => `${xs[i].toFixed(1)},${y(v).toFixed(1)}`).join('L')}`,
      dates: Array.from({ length: labels }, (_, i) => {
        const at = (i / (labels - 1)) * width
        const date = new Date(first + (at / width) * span).toISOString().slice(0, 10)
        return { at, text: shortDate(date, span / 86_400_000) }
      }),
    }
  }, [points, net, width, height])

  const at = cursor ? points.findIndex((p) => p.date === cursor) : -1

  const read = (clientX: number, box: DOMRect) => {
    if (!drawing) return
    const wanted = clientX - box.left
    let best = 0
    drawing.xs.forEach((x, i) => {
      if (Math.abs(x - wanted) < Math.abs(drawing.xs[best] - wanted)) best = i
    })
    onCursor(points[best].date)
  }

  const last = points[points.length - 1]
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Patrimoine au fil du temps. Flèches gauche et droite pour lire un autre jour."
      aria-valuemin={0}
      aria-valuemax={points.length - 1}
      aria-valuenow={at < 0 ? points.length - 1 : at}
      aria-valuetext={
        last ? `${(points[at] ?? last).date} : ${formatEUR((points[at] ?? last).total)}` : undefined
      }
      onPointerDown={(e) => read(e.clientX, e.currentTarget.getBoundingClientRect())}
      onPointerMove={(e) => read(e.clientX, e.currentTarget.getBoundingClientRect())}
      onPointerLeave={() => onCursor(null)}
      onPointerCancel={() => onCursor(null)}
      onPointerUp={(e) => e.pointerType !== 'mouse' && onCursor(null)}
      onBlur={() => onCursor(null)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
        if (!step) return
        e.preventDefault()
        const from = at < 0 ? points.length - 1 : at
        const jump = Math.max(1, Math.round(points.length / 60))
        onCursor(points[Math.min(points.length - 1, Math.max(0, from + step * jump))].date)
      }}
      className="relative w-full touch-pan-y select-none cursor-crosshair"
      style={{ height }}
    >
      {drawing && (
        <svg width={width} height={height} className="block" aria-hidden>
          {drawing.layers.map((l) => (
            <path key={l.id} d={l.area} fill={classColor(l.id)} />
          ))}
          {/* The ground shows between two layers: they stay apart without colour. */}
          {drawing.layers.map((l) => (
            <path key={l.id} d={l.edge} fill="none" stroke="var(--color-ground)" strokeWidth={2} />
          ))}
          {drawing.ticks.map((t) => (
            <g key={t}>
              <line
                x2={width}
                y1={drawing.y(t)}
                y2={drawing.y(t)}
                stroke="var(--color-ink)"
                strokeOpacity={0.14}
              />
              <text
                x={width < 640 ? 16 : 24}
                y={drawing.y(t) - 5}
                fontSize={13}
                fill="var(--color-ink)"
                stroke="var(--color-ground)"
                strokeWidth={5}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {formatCompactEUR(t)}
              </text>
            </g>
          ))}
          {drawing.net && (
            <>
              <path d={drawing.net} fill="none" stroke="var(--color-ground)" strokeWidth={5} />
              <path d={drawing.net} fill="none" stroke="var(--color-ink)" strokeWidth={2} />
            </>
          )}
          {drawing.dates.map((d, i) => (
            <text
              key={d.at}
              x={i === 0 ? (width < 640 ? 16 : 24) : i === drawing.dates.length - 1 ? width - (width < 640 ? 16 : 24) : d.at}
              y={height - 7}
              textAnchor={i === 0 ? 'start' : i === drawing.dates.length - 1 ? 'end' : 'middle'}
              fontSize={13}
              fill="var(--color-muted)"
            >
              {d.text}
            </text>
          ))}
          {at >= 0 && (
            <line
              x1={drawing.xs[at]}
              x2={drawing.xs[at]}
              y1={4}
              y2={height - AXIS}
              stroke="var(--color-ink)"
              strokeWidth={1.5}
            />
          )}
        </svg>
      )}
    </div>
  )
}
