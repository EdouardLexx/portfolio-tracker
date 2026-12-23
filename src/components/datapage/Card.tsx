import { ACCOUNTS, type AccountKind } from '../../types'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import { classColor, classOf } from '../../utils/assetClass'
import { Outcome } from '../ui/Form'

export { Section as Card } from '../ui/Section'

/** The account's name beside the colour of what it holds. */
export function AccountBadge({ kind, label }: { kind: string; label?: string }) {
  const meta = ACCOUNTS.find((m) => m.kind === kind)
  return (
    <span className="tag inline-flex items-center gap-1.5">
      {meta && (
        <span
          className="w-2 h-2 rounded-[2px]"
          style={{ backgroundColor: classColor(classOf(kind as AccountKind)) }}
        />
      )}
      {label ?? meta?.shortLabel ?? kind}
    </span>
  )
}

export function OutcomeBanner({ outcome }: { outcome: ImportOutcome }) {
  return <Outcome outcome={outcome} className="mt-4" />
}
