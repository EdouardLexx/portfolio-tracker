import type { AccountTotals } from '../../utils/calculations'
import { ACCOUNTS } from '../../types'
import { ASSET_CLASSES, classColor, type AssetClass } from '../../utils/assetClass'
import { formatEUR, formatNumber, formatSignedEUR } from '../../utils/formatters'
import type { Layers } from '../../utils/strata'
import { toneOf } from '../../utils/tone'

/** Legend of the layers and their figures: today's, or those of the day read. */
export function ClassRow({
  layers,
  accounts,
  past,
  onOpen,
}: {
  layers: Layers
  accounts: AccountTotals[]
  /** Another day is being read: gains and accounts only exist for today. */
  past: boolean
  onOpen: (id: AssetClass) => void
}) {
  const total = Object.values(layers).reduce((s, v) => s + v, 0)
  const rows = ASSET_CLASSES.map((c) => {
    const own = accounts.filter((a) => c.accounts.includes(a.account))
    return {
      ...c,
      value: layers[c.id],
      gain: own.reduce((s, a) => s + a.valueEUR - a.costEUR, 0),
      names: own.map((a) => ACCOUNTS.find((m) => m.kind === a.account)?.shortLabel).join(', '),
      used: own.length > 0,
    }
  })
    .filter((r) => r.used)
    .reverse()

  return (
    <ul className="grid sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(0,1fr))] lg:grid-flow-col gap-x-8 divide-y divide-line sm:divide-y-0">
      {rows.map((r) => (
        <li key={r.id} className="min-w-0">
          <button
            onClick={() => onOpen(r.id)}
            className="group w-full text-left grid grid-cols-[auto_1fr_auto] lg:grid-cols-[auto_1fr] items-baseline gap-x-2.5 py-3"
          >
            <span
              className="w-3 h-3 rounded-[3px]"
              style={{ backgroundColor: classColor(r.id) }}
            />
            <span className="font-medium group-hover:underline underline-offset-4">
              {r.label}{' '}
              <span className="text-muted font-normal">
                {formatNumber(total > 0 ? (r.value / total) * 100 : 0, 0)} %
              </span>
            </span>
            <span className="lg:col-start-2 text-lg font-semibold whitespace-nowrap text-right lg:text-left">
              {formatEUR(r.value)}
            </span>
            <span
              className={`col-start-2 lg:row-start-3 flex-wrap gap-x-2 text-[0.9375rem] text-muted min-w-0 truncate ${past ? 'invisible' : ''}`}
            >
              {r.names === r.label ? '' : r.names}
            </span>
            <span
              className={`col-start-3 lg:col-start-2 text-[0.9375rem] text-right lg:text-left whitespace-nowrap ${toneOf(r.gain)} ${past ? 'invisible' : ''}`}
            >
              {formatSignedEUR(r.gain)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
