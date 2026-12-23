import { useMemo } from 'react'
import type {
  AccountKind,
  HistoricalPrice,
  PortfolioSummary,
  Position,
  Transaction,
} from '../types'
import type { Scope } from '../hooks/usePortfolio'
import { AccountBreakdown } from '../components/AccountBreakdown'
import { FeesCard } from '../components/FeesCard'
import { PerformanceChart } from '../components/PerformanceChart'
import { PositionsTable } from '../components/PositionsTable'
import { PortfolioMap } from '../components/placements/PortfolioMap'
import { BigEUR } from '../components/ui/BigEUR'
import { toneOf } from '../utils/tone'
import { Segmented } from '../components/ui/Segmented'
import { formatDate } from '../utils/dates'
import {
  formatRoundEUR,
  formatSignedEUR,
  formatSignedPercent,
} from '../utils/formatters'
import type { DayMoves } from '../utils/today'
import type { MarketHistory } from '../utils/valuation'

interface InvestmentsPageProps {
  scope: Scope
  scopes: { id: Scope; label: string }[]
  onScope: (scope: Scope) => void
  summary: PortfolioSummary
  positions: Position[]
  transactions: Transaction[]
  market: MarketHistory
  spHistory: HistoricalPrice[]
  ndxHistory: HistoricalPrice[]
  day: DayMoves | null
  onSelect: (position: Position) => void
}

export function InvestmentsPage({
  scope,
  scopes,
  onScope,
  summary,
  positions,
  transactions,
  market,
  spHistory,
  ndxHistory,
  day,
  onSelect,
}: InvestmentsPageProps) {
  const dayPercent = useMemo(
    () => new Map(day?.moves.map((m) => [m.position.key, m.changePercent])),
    [day]
  )

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 mb-10">
        <div>
          <h1 className="text-lg text-muted mb-1.5">Placements</h1>
          <p>
            <BigEUR value={summary.totalValueEUR} />
          </p>
          <div className="mt-3 leading-snug">
            {day && (
              <p>
                <span className={`font-semibold ${toneOf(day.totalEUR)}`}>
                  {formatSignedEUR(day.totalEUR)} ({formatSignedPercent(day.percent)})
                </span>{' '}
                {day.isToday ? "aujourd'hui" : 'à la dernière séance'}
              </p>
            )}
            <p>
              <span className={`font-semibold ${toneOf(summary.totalPnlEUR)}`}>
                {formatSignedEUR(summary.totalPnlEUR)} (
                {formatSignedPercent(summary.totalPnlPercent)})
              </span>{' '}
              depuis le {formatDate(summary.firstDate)}
              {summary.realizedPnlEUR !== 0 && `, dont ${formatSignedEUR(summary.realizedPnlEUR)} de ventes`}
            </p>
            {summary.annualPercent != null && (
              <p>
                <span className={`font-semibold ${toneOf(summary.annualPercent)}`}>
                  {formatSignedPercent(summary.annualPercent)}
                </span>{' '}
                par an en moyenne, sur {formatRoundEUR(summary.totalCostEUR)} investis
              </p>
            )}
          </div>
        </div>
        {scopes.length > 2 && (
          <Segmented
            label="Compte affiché"
            options={scopes}
            value={scope}
            onChange={onScope}
            className="w-full lg:w-auto"
          />
        )}
      </div>

      <div className="space-y-10">
        {positions.length ? (
          <>
            <PortfolioMap positions={positions} day={day} onSelect={onSelect} />
            <PositionsTable
              positions={positions}
              showAccount={scope === 'all'}
              dayPercent={dayPercent}
              onSelect={onSelect}
            />
          </>
        ) : (
          <p className="note">
            Plus aucun titre détenu ici : tout a été vendu. Les chiffres ci-dessus sont ce que ces
            placements t'ont rapporté.
          </p>
        )}

        <PerformanceChart
          transactions={transactions}
          market={market}
          spHistory={spHistory}
          ndxHistory={ndxHistory}
        />

        <div className="grid lg:grid-cols-2 gap-x-12 gap-y-10">
          {scope === 'all' && (
            <AccountBreakdown
              transactions={transactions}
              positions={positions}
              onSelect={(account: AccountKind) => {
                onScope(account)
                window.scrollTo(0, 0)
              }}
            />
          )}
          <FeesCard summary={summary} positions={positions} />
        </div>
      </div>
    </>
  )
}
