import { useId, type CSSProperties } from 'react'

/** A value to try out: its name, what it says now, and a thumb to slide. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  text,
  note,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  /** The value in words, also read aloud. */
  text: string
  /** Beside it: what changed. */
  note?: string
  onChange: (value: number) => void
}) {
  const id = useId()
  const fill = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-muted">
          {label}
        </label>
        <span className="text-right">
          {note && <span className="text-[0.9375rem] text-accent font-medium mr-2">{note}</span>}
          <span className="text-lg font-semibold whitespace-nowrap">{text}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        // The thumb stops half its width before each end.
        style={{ '--fill': `calc(${fill * 100}% + ${(0.5 - fill) * 1.75}rem)` } as CSSProperties}
      />
    </div>
  )
}
