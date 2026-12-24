import { useMemo } from 'react'
import type { Loan, Position, Transaction } from '../types'
import { DayCard } from '../components/home/DayCard'
import { GoalCard } from '../components/home/GoalCard'
import { ProjectionCard } from '../components/home/ProjectionCard'
import { RecapCard } from '../components/home/RecapCard'
import { SplitCard } from '../components/home/SplitCard'
import { WealthCard } from '../components/home/WealthCard'
import type { Page } from '../hooks/useRoute'
import { classOf } from '../utils/assetClass'
import { summarisePerAccount, withoutUnpriced } from '../utils/calculations'
import { localToday } from '../utils/dates'
import { buildLoanSchedule, totalDebtOn } from '../utils/loans'
import { buildStrata, type Layers } from '../utils/strata'
import type { DayMoves } from '../utils/today'
import type { MarketHistory } from '../utils/valuation'

interface WealthPageProps {
  transactions: Transaction[]
  positions: Position[]
  market: MarketHistory
  /** Colour of each line on the ring of shares. */
  colors: Map<string, string>
  loans: Loan[]
  day: DayMoves | null
  goal: number | null
  setGoal: (goal: number | null) => void
  onSelect: (position: Position) => void
  go: (page: Page) => void
}

export function WealthPage({
  transactions,
  positions,
  market,
  colors,
  loans,
  day,
  goal,
  setGoal,
  onSelect,
  go,
}: WealthPageProps) {
  const counted = useMemo(
    () => withoutUnpriced(transactions, positions),
    [transactions, positions]
  )
  const layers = useMemo(() => {
    const now: Layers = { savings: 0, gold: 0, stocks: 0, crypto: 0 }
    for (const a of summarisePerAccount(transactions, positions)) {
      now[classOf(a.account)] += a.valueEUR
    }
    return now
  }, [transactions, positions])
  const total = Object.values(layers).reduce((s, v) => s + v, 0)

  const series = useMemo(
    () => buildStrata(counted, market, { date: localToday(), layers }),
    [counted, market, layers]
  )
  const debt = useMemo(
    () =>
      loans.length
        ? totalDebtOn(
            loans.map((loan) => ({ loan, schedule: buildLoanSchedule(loan) })),
            localToday()
          )
        : null,
    [loans]
  )

  // Four cards two by two; without a session to tell, three in a row.
  const half = `${day ? 'lg:col-span-3' : 'lg:col-span-2'} min-w-0 grid`

  return (
    <div className="grid lg:grid-cols-6 gap-4 lg:gap-5">
      <div className="lg:col-span-4 min-w-0 grid">
        <WealthCard total={total} series={series} transactions={counted} />
      </div>
      <div className="lg:col-span-2 min-w-0 grid">
        <SplitCard
          layers={layers}
          positions={positions}
          colors={colors}
          debt={debt}
          onSelect={onSelect}
          go={go}
        />
      </div>
      {day && (
        <div className={half}>
          <DayCard day={day} onSelect={onSelect} />
        </div>
      )}
      <div className={half}>
        <RecapCard
          transactions={counted}
          positions={positions}
          series={series}
          market={market}
          onSelect={onSelect}
        />
      </div>
      <div className={half}>
        <GoalCard goal={goal} setGoal={setGoal} value={total} transactions={counted} />
      </div>
      <div className={half}>
        <ProjectionCard transactions={counted} currentValue={total} goal={goal} />
      </div>
    </div>
  )
}
