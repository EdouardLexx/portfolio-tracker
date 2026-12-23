import type { PortfolioSummary, Position } from '../types'
import { formatEUR, formatNumber } from '../utils/formatters'
import { Fact, Facts, Section } from './ui/Section'

/** What brokers and currency exchange took, and on which lines. */
export function FeesCard({
  summary,
  positions,
}: {
  summary: PortfolioSummary
  positions: Position[]
}) {
  const rows = positions.filter((p) => p.feesEUR > 0).sort((a, b) => b.feesEUR - a.feesEUR)

  return (
    <Section title="Frais payés">
      <Facts className="md:grid-cols-2! lg:grid-cols-3!">
        <Fact
          label="Au total"
          value={formatEUR(summary.totalFeesEUR)}
          note={`${formatNumber(summary.feesPercentOfInvested)} % des achats`}
        />
        <Fact
          label="Courtage"
          value={formatEUR(summary.brokerFeesEUR)}
          note={`sur ${summary.orderCount} ordre${summary.orderCount > 1 ? 's' : ''}`}
        />
        <Fact label="Change" value={formatEUR(summary.fxFeesEUR)} note="achats en devises" />
      </Facts>
      {rows.length > 0 && (
        <details className="group mt-5">
          <summary className="link list-none">Voir les frais par titre</summary>
          <div className="overflow-x-auto mt-4">
            <table className="data">
              <thead>
                <tr>
                  <th>Titre</th>
                  <th className="num">Ordres</th>
                  <th className="num">Courtage</th>
                  <th className="num">Change</th>
                  <th className="num">Total</th>
                  <th className="num">Part du coût</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.key}>
                    <td className="font-medium max-w-48 truncate">{p.name}</td>
                    <td className="num">{p.orderCount}</td>
                    <td className="num">{formatEUR(p.brokerFeesEUR)}</td>
                    <td className="num">{formatEUR(p.fxFeesEUR)}</td>
                    <td className="num font-medium">{formatEUR(p.feesEUR)}</td>
                    <td className="num">
                      {p.totalCostEUR > 0
                        ? `${formatNumber((p.feesEUR / p.totalCostEUR) * 100)} %`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </Section>
  )
}
