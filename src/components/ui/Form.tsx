import type { ReactNode } from 'react'
import type { ImportOutcome } from '../../hooks/usePortfolio'

export function Field({
  label,
  hint,
  className = '',
  children,
}: {
  label: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="block mb-1.5 text-[0.9375rem] font-medium">{label}</span>
      {children}
      {hint && <span className="block mt-1 text-[0.9375rem] text-muted">{hint}</span>}
    </label>
  )
}

/** What an action did, warnings included. */
export function Outcome({ outcome, className = '' }: { outcome: ImportOutcome; className?: string }) {
  return (
    <div role="status" className={`note ${outcome.ok ? (outcome.added === 0 ? '' : 'note-good') : 'note-bad'} ${className}`}>
      <p>{outcome.message}</p>
      {outcome.warnings
        .filter((w) => w !== outcome.message)
        .map((w) => (
          <p key={w} className="mt-1.5 text-warn">
            {w}
          </p>
        ))}
    </div>
  )
}
