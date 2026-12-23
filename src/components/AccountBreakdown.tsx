import type { AccountKind, Position, Transaction } from '../types'
import { ACCOUNTS } from '../types'
import { classColor, classOf } from '../utils/assetClass'
import { summarisePerAccount } from '../utils/calculations'
import { formatEUR, formatNumber, formatSignedEUR, formatSignedPercent } from '../utils/formatters'
import { Section } from './ui/Section'
import { toneOf } from '../utils/tone'

/** What sits where, and what it earned there. A tap filters the page. */
export function AccountBreakdown({
  transactions,
  positions,
  onSelect,
}: {
  transactions: Transaction[]
  positions: Position[]
  onSelect: (account: AccountKind) => void
}) {
  const rows = summarisePerAccount(transactions, positions).sort((a, b) => b.valueEUR - a.valueEUR)
  if (rows.length < 2) return null
  const total = rows.reduce((s, r) => s + r.valueEUR, 0)

  return (
    <Section title="Par compte">
      <ul className="-mt-2 divide-y divide-line">
        {rows.map((r) => {
          const gain = r.valueEUR - r.costEUR
          const share = total > 0 ? (r.valueEUR / total) * 100 : 0
          return (
            <li key={r.account}>
              <button
                onClick={() => onSelect(r.account)}
                className="group w-full grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3 text-left"
              >
                <span className="font-medium truncate group-hover:underline underline-offset-4">
                  {ACCOUNTS.find((m) => m.kind === r.account)?.label ?? r.account}
                </span>
                <span className="text-right font-semibold whitespace-nowrap">
                  {formatEUR(r.valueEUR)}
                </span>
                <span className="flex items-center gap-3 text-[0.9375rem] text-muted">
                  <span className="flex-1 h-1.5 rounded-full bg-sunken overflow-hidden" aria-hidden>
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${share}%`, backgroundColor: classColor(classOf(r.account)) }}
                    />
                  </span>
                  <span className="w-10 text-right">{formatNumber(share, 0)} %</span>
                </span>
                <span className={`text-right text-[0.9375rem] whitespace-nowrap ${toneOf(gain)}`}>
                  {formatSignedEUR(gain)}
                  {r.boughtEUR > 0 && `, ${formatSignedPercent((gain / r.boughtEUR) * 100, 1)}`}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
