import type { Page } from '../../hooks/useRoute'
import { ASSET_CLASSES, classColor, type AssetClass } from '../../utils/assetClass'
import { formatEUR, formatNumber } from '../../utils/formatters'
import type { Layers } from '../../utils/strata'
import type { IconName } from '../ui/Icon'
import { IconDisc, Row } from '../ui/Row'
import { Section } from '../ui/Section'

const LOOK: Record<AssetClass, { icon: IconName; page: Page }> = {
  stocks: { icon: 'investments', page: 'placements' },
  gold: { icon: 'gold', page: 'or' },
  crypto: { icon: 'crypto', page: 'placements' },
  savings: { icon: 'savings', page: 'epargne' },
}

/** What the total is made of, and what is still owed on it. */
export function SplitCard({
  layers,
  debt,
  go,
}: {
  layers: Layers
  /** Null without a loan. */
  debt: number | null
  go: (page: Page) => void
}) {
  const total = Object.values(layers).reduce((s, v) => s + v, 0)
  const rows = ASSET_CLASSES.filter((c) => layers[c.id] > 0)

  return (
    <Section title="Répartition">
      <div className="flex gap-1 h-3 mb-3" aria-hidden>
        {rows.map((r) => (
          <span
            key={r.id}
            className="rounded-full min-w-3 transition-[flex-grow] duration-700 ease-soft"
            style={{ flex: `${layers[r.id] / total} 1 0`, backgroundColor: classColor(r.id) }}
          />
        ))}
      </div>
      {rows.map((r) => (
        <Row
          key={r.id}
          lead={<IconDisc name={LOOK[r.id].icon} color={classColor(r.id)} />}
          title={r.label}
          note={`${formatNumber((layers[r.id] / total) * 100, 0)} %`}
          value={formatEUR(layers[r.id])}
          onClick={() => go(LOOK[r.id].page)}
        />
      ))}
      {debt != null && debt > 0 && (
        <>
          <Row
            lead={<IconDisc name="loans" />}
            title="Emprunts"
            note="à rembourser"
            value={`−${formatEUR(debt)}`}
            onClick={() => go('emprunts')}
          />
          <p className="flex justify-between gap-4 mt-2 pt-3.5 border-t border-line font-semibold">
            <span>Patrimoine net</span>
            <span>{formatEUR(total - debt)}</span>
          </p>
        </>
      )}
    </Section>
  )
}
