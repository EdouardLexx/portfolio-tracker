import { ACCOUNTS } from '../../types'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import { readableTextOn } from '../../utils/formatters'

export function Card({
  title,
  aside,
  children,
}: {
  title: string
  aside?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-5 shadow-sm">
      <div className="flex items-baseline justify-between mb-4 gap-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  )
}

/** `label` and `color` stand in for sources that are not accounts (loans). */
export function AccountBadge({
  kind,
  label,
  color,
}: {
  kind: string
  label?: string
  color?: string
}) {
  const found = ACCOUNTS.find((m) => m.kind === kind)
  const meta = label ? { shortLabel: label, color } : found
  const background = meta?.color ?? '#9ca3af'
  return (
    <span
      className="text-xs px-2 py-0.5 rounded-full whitespace-nowrap"
      style={{ backgroundColor: background, color: readableTextOn(background) }}
    >
      {meta?.shortLabel ?? kind}
    </span>
  )
}

export function OutcomeBanner({ outcome }: { outcome: ImportOutcome }) {
  return (
    <p
      className={`mt-4 rounded-lg px-4 py-3 text-sm ${
        outcome.ok
          ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
          : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300'
      }`}
    >
      {outcome.message}
    </p>
  )
}
