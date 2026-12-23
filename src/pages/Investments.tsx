import { useCallback, useState } from 'react'
import type {
  PortfolioSummary,
  Position,
  HistoricalPrice,
  Transaction,
  SymbolInfo,
  AccountKind,
} from '../types'
import type { Scope } from '../hooks/usePortfolio'
import { ValueCard } from '../components/ValueCard'
import { PerformanceChart } from '../components/PerformanceChart'
import { WealthChart } from '../components/WealthChart'
import { AllocationChart } from '../components/AllocationChart'
import { AccountBreakdown } from '../components/AccountBreakdown'
import { PerformanceDistribution } from '../components/PerformanceDistribution'
import { PositionsTable } from '../components/PositionsTable'
import { InstrumentDetail } from '../components/InstrumentDetail'
import { FeesCard } from '../components/FeesCard'
import { formatEUR, formatNumber } from '../utils/formatters'

interface InvestmentsPageProps {
  scope: Scope
  summary: PortfolioSummary
  positions: Position[]
  history: Record<string, HistoricalPrice[]>
  spHistory: HistoricalPrice[]
  ndxHistory: HistoricalPrice[]
  fxHistory: Record<string, HistoricalPrice[]>
  rates: Record<string, number>
  symbols: Record<string, SymbolInfo>
  transactions: Transaction[]
  onSelectAccount: (account: AccountKind) => void
}

export function InvestmentsPage({
  scope,
  summary,
  positions,
  history,
  spHistory,
  ndxHistory,
  fxHistory,
  rates,
  symbols,
  transactions,
  onSelectAccount,
}: InvestmentsPageProps) {
  const [detail, setDetail] = useState<Position | null>(null)
  // Stable, so the detail view does not re-bind its keys on every render.
  const closeDetail = useCallback(() => setDetail(null), [])

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ValueCard
          title="Valeur totale"
          mainValue={formatEUR(summary.totalValueEUR)}
          subtitle={`sur ${formatEUR(summary.totalCostEUR)} investis`}
        />
        <ValueCard
          title="Performance"
          mainValue={formatEUR(summary.totalPnlEUR)}
          mainColor={
            summary.totalPnlEUR >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-500 dark:text-red-400'
          }
          subtitle={
            summary.annualPercent == null
              ? `depuis le ${new Date(summary.firstDate).toLocaleDateString('fr-FR')}`
              : 'par an en moyenne'
          }
          subtitleValue={
            summary.annualPercent == null
              ? undefined
              : `${formatNumber(summary.annualPercent)}%`
          }
          subtitleColor="text-gray-500 dark:text-gray-400"
        />
        <ValueCard
          title={summary.realizedPnlEUR ? 'Plus-values' : 'Plus-values latentes'}
          mainValue={`${summary.totalPnlPercent >= 0 ? '+' : ''}${formatNumber(summary.totalPnlPercent)}%`}
          mainColor={
            summary.totalPnlPercent >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-500 dark:text-red-400'
          }
          subtitle={
            summary.realizedPnlEUR
              ? `dont ${formatEUR(summary.realizedPnlEUR)} réalisés · frais ${formatEUR(summary.totalFeesEUR)}`
              : `Frais totaux: ${formatEUR(summary.totalFeesEUR)}`
          }
        />
      </div>

      {scope === 'all' && (
        <AccountBreakdown
          transactions={transactions}
          positions={positions}
          onSelect={onSelectAccount}
        />
      )}

      {positions.length ? (
        <>
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-5 shadow-sm">
            <AllocationChart positions={positions} onSelect={setDetail} />
          </div>
          <PositionsTable
            positions={positions}
            showAccount={scope === 'all'}
            onSelect={setDetail}
          />
        </>
      ) : (
        <p className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-5 shadow-sm text-sm text-gray-600 dark:text-gray-400">
          Plus aucun titre détenu ici : tout a été vendu. Les chiffres ci-dessus sont ce que ces
          placements t'ont rapporté.
        </p>
      )}
      {detail && (
        <InstrumentDetail
          symbol={detail.ticker}
          name={detail.name}
          onClose={closeDetail}
        />
      )}

      {/* Performance and value always travel together: one is the return,
          the other what it weighs. */}
      <PerformanceChart
        history={history}
        spHistory={spHistory}
        ndxHistory={ndxHistory}
        fxHistory={fxHistory}
        rates={rates}
        symbols={symbols}
        transactions={transactions}
      />

      <WealthChart
        title="Valeur des investissements"
        transactions={transactions}
        history={history}
        fxHistory={fxHistory}
        rates={rates}
        symbols={symbols}
      />

      {positions.some((p) => p.priced) && <PerformanceDistribution positions={positions} />}

      <FeesCard summary={summary} positions={positions} />
    </div>
  )
}
