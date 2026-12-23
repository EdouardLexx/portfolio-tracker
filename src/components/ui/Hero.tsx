import type { ReactNode } from 'react'
import { BigEUR } from './BigEUR'

/** Top of a page: its name, its figure, and one line about it. */
export function Hero({
  label,
  value,
  still,
  children,
}: {
  label: string
  value: number
  still?: boolean
  children?: ReactNode
}) {
  return (
    <div className="min-w-0">
      <h1 className="text-muted font-medium mb-2">{label}</h1>
      <p>
        <BigEUR value={value} still={still} />
      </p>
      {children && (
        <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-h-8">{children}</div>
      )}
    </div>
  )
}

export function Pill({ tone, children }: { tone: number; children: ReactNode }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-[0.9375rem] font-semibold whitespace-nowrap ${
        tone > 0
          ? 'bg-gain-soft text-gain'
          : tone < 0
            ? 'bg-loss-soft text-loss'
            : 'bg-sunken text-muted'
      }`}
    >
      {children}
    </span>
  )
}
