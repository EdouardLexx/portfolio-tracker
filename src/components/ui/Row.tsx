import type { ReactNode } from 'react'
import { classColor, type AssetClass } from '../../utils/assetClass'
import { Icon, type IconName } from './Icon'

/** Two letters on the soft colour of what the line is. */
export function Monogram({
  name,
  kind,
  color = classColor(kind),
}: {
  name: string
  kind: AssetClass
  /** Its colour on the ring of shares, where the two are seen together. */
  color?: string
}) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/)
  const letters = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)).toUpperCase()
  return (
    <span
      aria-hidden
      className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[0.8125rem] font-semibold"
      style={{ backgroundColor: `color-mix(in oklab, ${color} 22%, var(--color-surface))` }}
    >
      {letters}
    </span>
  )
}

export function IconDisc({ name, color }: { name: IconName; color?: string }) {
  return (
    <span
      aria-hidden
      className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center bg-sunken"
      style={
        color ? { backgroundColor: `color-mix(in oklab, ${color} 20%, var(--color-surface))` } : undefined
      }
    >
      <Icon name={name} />
    </span>
  )
}

interface RowProps {
  lead?: ReactNode
  title: ReactNode
  note?: ReactNode
  value?: ReactNode
  valueNote?: ReactNode
  /** Opens something: the row then answers a tap, and says so. */
  onClick?: () => void
  chevron?: boolean
}

/** The one list row of the app: what it is on the left, what it is worth on the right. */
export function Row({ lead, title, note, value, valueNote, onClick, chevron }: RowProps) {
  const content = (
    <>
      {lead}
      <span className="flex-1 min-w-0">
        <span className="block font-medium truncate">{title}</span>
        {note && <span className="block text-[0.9375rem] text-muted truncate">{note}</span>}
      </span>
      {(value != null || valueNote != null) && (
        <span className="text-right whitespace-nowrap">
          <span className="block font-medium">{value}</span>
          {valueNote != null && <span className="block text-[0.9375rem] text-muted">{valueNote}</span>}
        </span>
      )}
      {chevron && <Icon name="chevron" className="w-4 h-4 text-muted opacity-70" />}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="row">
      {content}
    </button>
  ) : (
    <div className="row">{content}</div>
  )
}
