import { useMemo, useState } from 'react'
import type {
  AccountKind,
  HistoricalPrice,
  PortfolioSummary,
  Position,
  Transaction,
} from '../types'
import { ACCOUNTS } from '../types'
import type { Scope } from '../hooks/usePortfolio'
import type { BrokerCash } from '../parsers/savingsManual'
import { BrokerCashRow, type SetBrokerCash } from '../components/BrokerCashSheet'
import { ExposureCard } from '../components/placements/ExposureCard'
import { FeesSheet } from '../components/placements/FeesSheet'
import { PerformanceCard } from '../components/placements/PerformanceCard'
import { PositionsCard } from '../components/placements/PositionsCard'
import { SharesCard } from '../components/placements/SharesCard'
import { Hero, Pill } from '../components/ui/Hero'
import { IconDisc, Row } from '../components/ui/Row'
import { Section } from '../components/ui/Section'
import { classColor, classOf } from '../utils/assetClass'
import { summarisePerAccount } from '../utils/calculations'
import { formatEUR, formatSignedEUR, formatSignedPercent } from '../utils/formatters'
import type { DayMoves } from '../utils/today'
import { toneOf } from '../utils/tone'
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
  /** Colour of each line on the ring of shares. */
  colors: Map<string, string>
  onSelect: (position: Position) => void
  /** Money waiting at the broker on screen; null for a view without one. */
  cash: BrokerCash | null
  setBrokerCash: SetBrokerCash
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
  colors,
  onSelect,
  cash,
  setBrokerCash,
}: InvestmentsPageProps) {
  const [fees, setFees] = useState(false)
  const dayPercent = useMemo(
    () => new Map(day?.moves.map((m) => [m.position.key, m.changePercent])),
    [day]
  )
  const accounts = useMemo(
    () =>
      summarisePerAccount(transactions, positions).sort((a, b) => b.valueEUR - a.valueEUR),
    [transactions, positions]
  )
  const pick = (account: AccountKind) => {
    onScope(account)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <div className="px-1 pt-1 mb-5">
        <Hero
          label={scope === 'all' ? 'Placements' : (scopes.find((s) => s.id === scope)?.label ?? '')}
          value={summary.totalValueEUR}
        >
          <Pill tone={summary.totalPnlEUR}>
            {formatSignedEUR(summary.totalPnlEUR)} ({formatSignedPercent(summary.totalPnlPercent, 1)})
          </Pill>
          {summary.annualPercent != null && (
            <span className="text-[0.9375rem] text-muted">
              {formatSignedPercent(summary.annualPercent, 1)} par an
            </span>
          )}
        </Hero>
      </div>

      {scopes.length > 2 && (
        <div
          role="group"
          aria-label="Compte affiché"
          className="no-scrollbar flex gap-2 overflow-x-auto mb-5 -mx-4 px-4 sm:mx-0 sm:px-0 py-0.5"
        >
          {scopes.map((s) => (
            <button
              key={s.id}
              aria-pressed={s.id === scope}
              onClick={() => onScope(s.id)}
              className={`btn btn-small min-h-11! shrink-0 ${
                s.id === scope ? 'bg-ink! text-ground' : 'bg-surface!'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-5 gap-4 lg:gap-5 items-start">
        <div className="lg:col-span-3 min-w-0 grid gap-4 lg:gap-5">
          {positions.length ? (
            <>
              <SharesCard positions={positions} colors={colors} onSelect={onSelect} />
              <ExposureCard positions={positions} onSelect={onSelect} />
              <PositionsCard
                positions={positions}
                colors={colors}
                dayPercent={dayPercent}
                onSelect={onSelect}
              />
            </>
          ) : (
            <p className="card">
              Plus aucun titre détenu ici : tout a été vendu. Le montant ci-dessus est ce que ces
              placements t'ont rapporté.
            </p>
          )}
        </div>
        <div className="lg:col-span-2 min-w-0 grid gap-4 lg:gap-5">
          <PerformanceCard
            transactions={transactions}
            market={market}
            spHistory={spHistory}
            ndxHistory={ndxHistory}
          />
          {cash && (
            <Section>
              <BrokerCashRow key={cash.broker} title="Espèces" cash={cash} setBrokerCash={setBrokerCash} />
              {cash.balanceEUR != null && (
                <Row
                  title="Total du compte"
                  note="Titres et espèces"
                  value={formatEUR(summary.totalValueEUR + cash.balanceEUR)}
                />
              )}
            </Section>
          )}
          {scope === 'all' && accounts.length > 1 && (
            <Section title="Par compte">
              {accounts.map((a) => {
                const gain = a.valueEUR - a.costEUR
                return (
                  <Row
                    key={a.account}
                    lead={
                      <IconDisc
                        name={
                          a.account === 'gold'
                            ? 'gold'
                            : a.account === 'ledger'
                              ? 'crypto'
                              : 'investments'
                        }
                        color={classColor(classOf(a.account))}
                      />
                    }
                    title={ACCOUNTS.find((m) => m.kind === a.account)?.shortLabel ?? a.account}
                    value={formatEUR(a.valueEUR)}
                    valueNote={<span className={toneOf(gain)}>{formatSignedEUR(gain)}</span>}
                    onClick={() => pick(a.account)}
                  />
                )
              })}
            </Section>
          )}
          {summary.totalFeesEUR > 0 && (
            <Section>
              <Row
                lead={<IconDisc name="fees" />}
                title="Frais payés"
                value={formatEUR(summary.totalFeesEUR)}
                onClick={() => setFees(true)}
                chevron
              />
            </Section>
          )}
        </div>
      </div>
      {fees && (
        <FeesSheet summary={summary} positions={positions} onClose={() => setFees(false)} />
      )}
    </>
  )
}
