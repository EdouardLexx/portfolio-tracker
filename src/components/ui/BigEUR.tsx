import { formatEUR } from '../../utils/formatters'

/** The one figure of a page. The cents are there, but they do not shout. */
export function BigEUR({ value }: { value: number }) {
  const text = formatEUR(value)
  const comma = text.lastIndexOf(',')
  return (
    <span className="text-[clamp(2.75rem,11vw,4.5rem)] font-semibold leading-none tracking-[-0.035em] whitespace-nowrap">
      {comma < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, comma)}
          <span className="text-[0.5em] tracking-[-0.01em] text-muted">{text.slice(comma)}</span>
        </>
      )}
    </span>
  )
}
