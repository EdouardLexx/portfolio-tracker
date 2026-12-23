import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useWidth } from '../../hooks/useWidth'
import { smoothPath, type Pt } from '../../utils/smoothPath'

export interface ChartLine {
  id: string
  /** One value per position; null where the line has nothing to say. */
  values: (number | null)[]
  color: string
  width?: number
  dash?: string
  /** Soft wash under the line. */
  fill?: boolean
}

interface SmoothChartProps {
  lines: ChartLine[]
  height: number
  /** Position being read, null when none. */
  cursor?: number | null
  onCursor?: (index: number | null) => void
  /** What the chart is, then what the position read says: both read aloud. */
  label: string
  describe?: (index: number) => string
  /** Dotted level to compare with. */
  baseline?: number
  /** Area between two values per position. */
  band?: { low: number[]; high: number[]; color: string }
  markers?: { index: number; value: number; hollow?: boolean }[]
  /** Words under the curve, spread from its first to its last day. */
  axis?: string[]
  /** The values start from zero: true for amounts that shrink to nothing. */
  fromZero?: boolean
  /** Eases the steps of a value that jumps with every payment. */
  soft?: boolean
  /** Runs to the edges of its card. */
  bleed?: boolean
}

/** Every line is redrawn on this many points, so any two can morph. */
const STEPS = 96
/** Fewer of them melt the stairs that payments cut into a curve. */
const SOFT_STEPS = 30
const MORPH_MS = 520
const PAD = 14

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Reads a line at even positions; gaps stay gaps. */
function resample(values: (number | null)[], steps: number): (number | null)[] {
  if (values.length < 2) return values.length ? Array(steps).fill(values[0]) : []
  return Array.from({ length: steps }, (_, i) => {
    const at = (i / (steps - 1)) * (values.length - 1)
    const low = Math.floor(at)
    const [a, b] = [values[low], values[Math.min(values.length - 1, low + 1)]]
    if (a == null || b == null) return a ?? b
    return a + (b - a) * (at - low)
  })
}

/** Each point leans on its neighbours; both ends stay where they are. */
function ease(values: (number | null)[]): (number | null)[] {
  return values.map((v, i) => {
    const [before, after] = [values[i - 1], values[i + 1]]
    return v == null || before == null || after == null ? v : (before + 2 * v + after) / 4
  })
}

/** From one shape to the next, settling softly. */
function useMorph(target: Record<string, (number | null)[]>): Record<string, (number | null)[]> {
  // The first drawing rises out of a flat line.
  const [shown, setShown] = useState(() =>
    calm()
      ? target
      : Object.fromEntries(
          Object.entries(target).map(([id, values]) => {
            const level = values.find((v) => v != null) ?? 0.5
            return [id, values.map((v) => (v == null ? null : level))]
          })
        )
  )
  const current = useRef(shown)

  useEffect(() => {
    const from = current.current
    const show = (next: typeof target) => {
      current.current = next
      setShown(next)
    }
    if (calm()) {
      const frame = requestAnimationFrame(() => show(target))
      return () => cancelAnimationFrame(frame)
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / MORPH_MS)
      const eased = 1 - (1 - t) ** 4
      if (t >= 1) return show(target)
      show(
        Object.fromEntries(
          Object.entries(target).map(([id, values]) => [
            id,
            values.map((v, i) => {
              const before = from[id]?.[i]
              return v == null || before == null ? v : before + (v - before) * eased
            }),
          ])
        )
      )
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target])

  return shown
}

/**
 * The one chart of the app: a soft curve, nothing around it that is not
 * asked for, and a finger or a mouse to read any point. The page writes the
 * figures of the point read in its own text.
 */
export function SmoothChart({
  lines,
  height,
  cursor = null,
  onCursor,
  label,
  describe,
  baseline,
  band,
  markers = [],
  axis,
  fromZero = false,
  soft = false,
  bleed = false,
}: SmoothChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const id = useId()
  const steps = soft ? SOFT_STEPS : STEPS
  const count = lines[0]?.values.length ?? 0
  const left = bleed ? 0 : 4
  const plot = Math.max(0, width - 2 * left)

  // Heights as shares of the frame: a morph then moves between shapes, not
  // between amounts a hundred times apart.
  const scale = useMemo(() => {
    const all = [
      ...lines.flatMap((l) => l.values),
      ...(band ? [...band.low, ...band.high] : []),
      ...(baseline != null ? [baseline] : []),
      ...(fromZero ? [0] : []),
    ].filter((v): v is number => v != null)
    const low = Math.min(...all)
    const high = Math.max(...all)
    const room = high - low || Math.abs(high) || 1
    return (v: number) => (high === low ? 0.5 : (v - low) / room)
  }, [lines, band, baseline, fromZero])

  const target = useMemo(
    () =>
      Object.fromEntries([
        ...lines.map((l) => {
          const drawn = resample(l.values.map((v) => (v == null ? null : scale(v))), steps)
          return [l.id, soft ? ease(drawn) : drawn]
        }),
        ...(band
          ? [
              ['band-low', resample(band.low.map(scale), steps)],
              ['band-high', resample(band.high.map(scale), steps)],
            ]
          : []),
      ]) as Record<string, (number | null)[]>,
    [lines, band, scale, steps, soft]
  )
  const shape = useMorph(target)

  const y = (share: number) => PAD + (1 - share) * (height - 2 * PAD)
  const xOf = (index: number) => left + (count > 1 ? (index / (count - 1)) * plot : plot / 2)
  const pointsOf = (values: (number | null)[] = []): Pt[] =>
    values.flatMap((v, i): Pt[] =>
      v == null ? [] : [[left + (i / (values.length - 1 || 1)) * plot, y(v)]]
    )

  const read = (clientX: number, box: DOMRect) => {
    if (!onCursor || !plot || count < 2) return
    const share = (clientX - box.left - left) / plot
    onCursor(Math.round(Math.max(0, Math.min(1, share)) * (count - 1)))
  }

  const interactive = !!onCursor && count > 1
  const at = cursor ?? count - 1
  const main = lines[0]
  const mainValue = cursor != null ? main?.values[cursor] : null
  // The dot rides on the curve as drawn; the page writes the exact figure.
  const dotShare = (() => {
    if (cursor == null || mainValue == null) return null
    const drawn = shape[main.id]
    const place = (cursor / (count - 1)) * (drawn.length - 1)
    const before = drawn[Math.floor(place)]
    const after = drawn[Math.ceil(place)]
    if (before == null || after == null) return scale(mainValue)
    return before + (after - before) * (place - Math.floor(place))
  })()

  return (
    <div>
      <div
        ref={ref}
        {...(interactive
          ? {
              role: 'slider',
              tabIndex: 0,
              'aria-label': `${label}. Flèches gauche et droite pour lire un autre point.`,
              'aria-valuemin': 0,
              'aria-valuemax': count - 1,
              'aria-valuenow': at,
              'aria-valuetext': describe?.(at),
              onPointerDown: (e: React.PointerEvent) =>
                read(e.clientX, e.currentTarget.getBoundingClientRect()),
              onPointerMove: (e: React.PointerEvent) =>
                read(e.clientX, e.currentTarget.getBoundingClientRect()),
              onPointerLeave: () => onCursor(null),
              onPointerCancel: () => onCursor(null),
              onPointerUp: (e: React.PointerEvent) =>
                e.pointerType !== 'mouse' && onCursor(null),
              onBlur: () => onCursor(null),
              onKeyDown: (e: React.KeyboardEvent) => {
                const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
                if (!step) return
                e.preventDefault()
                const jump = Math.max(1, Math.round(count / 60))
                onCursor(Math.max(0, Math.min(count - 1, at + step * jump)))
              },
            }
          : { role: 'img', 'aria-label': label })}
        className={`relative touch-pan-y select-none rounded-xl ${interactive ? 'cursor-crosshair' : ''}`}
        style={{ height }}
      >
        {width > 0 && count > 0 && (
          <svg width={width} height={height} className="block overflow-visible" aria-hidden>
            <defs>
              {lines
                .filter((l) => l.fill)
                .map((l) => (
                  <linearGradient key={l.id} id={`${id}-${l.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={l.color} stopOpacity={0.24} />
                    <stop offset="0.55" stopColor={l.color} stopOpacity={0.08} />
                    <stop offset="1" stopColor={l.color} stopOpacity={0} />
                  </linearGradient>
                ))}
            </defs>

            {band && (
              <path
                d={`${smoothPath(pointsOf(shape['band-high']))}L${smoothPath(
                  pointsOf(shape['band-low']).reverse()
                ).slice(1)}Z`}
                fill={band.color}
                fillOpacity={0.14}
              />
            )}
            {lines
              .filter((l) => l.fill)
              .map((l) => {
                const points = pointsOf(shape[l.id])
                if (points.length < 2) return null
                const [first, last] = [points[0][0], points[points.length - 1][0]]
                return (
                  <path
                    key={l.id}
                    d={`${smoothPath(points)}L${last},${height}L${first},${height}Z`}
                    fill={`url(#${id}-${l.id})`}
                  />
                )
              })}
            {baseline != null && (
              <line
                x1={left}
                x2={left + plot}
                y1={y(scale(baseline))}
                y2={y(scale(baseline))}
                stroke="var(--color-muted)"
                strokeOpacity={0.6}
                strokeWidth={1.5}
                strokeDasharray="1 6"
                strokeLinecap="round"
              />
            )}
            {[...lines].reverse().map((l) => (
              <path
                key={l.id}
                d={smoothPath(pointsOf(shape[l.id]))}
                fill="none"
                stroke={l.color}
                strokeWidth={l.width ?? 2.5}
                strokeDasharray={l.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {markers.map((m) => (
              <circle
                key={`${m.index}-${m.hollow}`}
                cx={xOf(m.index)}
                cy={y(scale(m.value))}
                r={5}
                fill={m.hollow ? 'var(--color-surface)' : 'var(--color-ink)'}
                stroke={m.hollow ? 'var(--color-ink)' : 'var(--color-surface)'}
                strokeWidth={2}
              />
            ))}

            {cursor != null && (
              <g>
                <line
                  x1={xOf(cursor)}
                  x2={xOf(cursor)}
                  y1={0}
                  y2={height}
                  stroke="var(--color-muted)"
                  strokeOpacity={0.45}
                  strokeWidth={1.5}
                />
                {dotShare != null && (
                  <circle
                    cx={xOf(cursor)}
                    cy={y(dotShare)}
                    r={7}
                    fill={main.color}
                    stroke="var(--color-surface)"
                    strokeWidth={3}
                  />
                )}
              </g>
            )}
          </svg>
        )}
      </div>
      {axis && (
        <div
          className="flex justify-between text-[0.8125rem] text-muted mt-2"
          aria-hidden
        >
          {axis.map((text, i) => (
            <span key={i}>{text}</span>
          ))}
        </div>
      )}
    </div>
  )
}
