import type { PortfolioSummary, Position } from '../../types'
import { classOf } from '../../utils/assetClass'
import { formatEUR, formatNumber } from '../../utils/formatters'
import { Monogram, Row } from '../ui/Row'
import { Fact, Facts } from '../ui/Section'
import { Sheet } from '../ui/Sheet'

/** What brokers and currency exchange took, and on which lines. */
export function FeesSheet({
  summary,
  positions,
  onClose,
}: {
  summary: PortfolioSummary
  positions: Position[]
  onClose: () => void
}) {
  const rows = positions.filter((p) => p.feesEUR > 0).sort((a, b) => b.feesEUR - a.feesEUR)
  return (
    <Sheet title="Frais payés" onClose={onClose}>
      <p className="text-4xl font-semibold tracking-[-0.04em]">{formatEUR(summary.totalFeesEUR)}</p>
      <p className="text-muted mt-1 mb-5">
        {formatNumber(summary.feesPercentOfInvested)} % de tes achats, sur {summary.orderCount}{' '}
        ordre{summary.orderCount > 1 ? 's' : ''}
      </p>
      <Facts className="mb-4">
        <Fact label="Courtage" value={formatEUR(summary.brokerFeesEUR)} />
        <Fact label="Change" value={formatEUR(summary.fxFeesEUR)} />
      </Facts>
      {rows.map((p) => (
        <Row
          key={p.key}
          lead={<Monogram name={p.name} kind={classOf(p.account)} />}
          title={p.name}
          note={`${p.orderCount} ordre${p.orderCount > 1 ? 's' : ''}`}
          value={formatEUR(p.feesEUR)}
          valueNote={
            p.totalCostEUR > 0 ? `${formatNumber((p.feesEUR / p.totalCostEUR) * 100)} %` : undefined
          }
        />
      ))}
    </Sheet>
  )
}
