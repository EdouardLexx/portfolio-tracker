import type { ReactNode, Ref } from 'react'

export function Section({
  title,
  aside,
  children,
  className = '',
  ref,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
  className?: string
  ref?: Ref<HTMLElement>
}) {
  return (
    <section ref={ref} className={`section scroll-mt-20 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4 min-h-9">
        <h2 className="section-title">{title}</h2>
        {aside}
      </div>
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
      <dt className="text-muted">{label}</dt>
      <dd className={`text-xl sm:text-2xl font-semibold leading-tight mt-0.5 ${tone}`}>{value}</dd>
      {note && <dd className="text-[0.9375rem] text-muted mt-1">{note}</dd>}
    </div>
  )
}

export function Facts({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-5 ${className}`}>{children}</dl>
  )
}

/** Title of a page, with whatever goes on its right. */
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-6">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {children}
    </header>
  )
}
