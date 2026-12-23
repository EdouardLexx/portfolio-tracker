import { useEffect, useRef, useState } from 'react'
import { formatEUR } from '../../utils/formatters'

const COUNT_MS = 600

/**
 * The one figure of a page. It counts to a new value when the value itself
 * changes, and follows at once while a chart is being read.
 */
export function BigEUR({ value, still = false }: { value: number; still?: boolean }) {
  const [shown, setShown] = useState(value)
  const current = useRef(value)

  useEffect(() => {
    const from = current.current
    const jump =
      still ||
      from === value ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const t = jump ? 1 : Math.min(1, (now - start) / COUNT_MS)
      const next = t >= 1 ? value : from + (value - from) * (1 - (1 - t) ** 4)
      current.current = next
      setShown(next)
      if (t < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, still])

  const text = formatEUR(still ? value : shown)
  const comma = text.lastIndexOf(',')
  return (
    <span className="text-[clamp(2.5rem,11.5vw,3.5rem)] font-semibold leading-none tracking-[-0.045em] whitespace-nowrap">
      {comma < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, comma)}
          <span className="text-muted text-[0.55em] tracking-[-0.03em]">{text.slice(comma)}</span>
        </>
      )}
    </span>
  )
}
