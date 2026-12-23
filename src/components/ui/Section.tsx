import type { ReactNode, Ref } from 'react'

/** A card: one subject, its title, and little else. */
export function Section({
  title,
  aside,
  children,
  className = '',
  ref,
}: {
  title?: string
  aside?: ReactNode
  children: ReactNode
  className?: string
  ref?: Ref<HTMLElement>
}) {
  return (
    <section ref={ref} className={`card scroll-mt-24 ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-4 mb-3 min-h-9">
          <h2 className="card-title">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}

/** A figure and what it is. Several sit side by side in a `Facts`. */
export function Fact({
  label,
  value,
  note,
  tone = '',
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  tone?: string
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.9375rem] text-muted">{label}</dt>
      <dd className={`text-lg font-semibold leading-snug ${tone}`}>{value}</dd>
      {note && <dd className="text-[0.9375rem] text-muted">{note}</dd>}
    </div>
  )
}

export function Facts({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <dl className={`grid grid-cols-2 gap-x-5 gap-y-5 ${className}`}>{children}</dl>
}
