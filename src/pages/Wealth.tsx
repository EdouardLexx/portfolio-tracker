import { useMemo, useState } from 'react'
import type { Loan, Position, Transaction } from '../types'
import { ClassRow } from '../components/home/ClassRow'
import { DayCard } from '../components/home/DayCard'
import { GoalCard } from '../components/home/GoalCard'
import { StrataChart } from '../components/home/StrataChart'
import { WealthProjection } from '../components/WealthProjection'
import { BigEUR } from '../components/ui/BigEUR'
import { Segmented } from '../components/ui/Segmented'
import { toneOf } from '../utils/tone'
import type { Page } from '../hooks/useRoute'
import { classOf, type AssetClass } from '../utils/assetClass'
import { summarisePerAccount, withoutUnpriced } from '../utils/calculations'
import { localToday } from '../utils/dates'
import {
  formatEUR,
  formatRoundEUR,
  formatSignedEUR,
  formatSignedPercent,
  formatSignedRoundEUR,
} from '../utils/formatters'
import { buildLoanSchedule, totalDebtOn } from '../utils/loans'
import {
  buildStrata,
  SPANS,
  spanStart,
  summariseSpan,
  type Layers,
  type Span,
} from '../utils/strata'
import type { DayMoves } from '../utils/today'
import type { MarketHistory } from '../utils/valuation'

interface WealthPageProps {
  transactions: Transaction[]
  positions: Position[]
  market: MarketHistory
  loans: Loan[]
  day: DayMoves | null
  goal: number | null
  setGoal: (goal: number | null) => void
  onSelect: (position: Position) => void
  go: (page: Page) => void
}

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

const PAGE_OF: Record<AssetClass, Page> = {
  savings: 'epargne',
  gold: 'or',
  stocks: 'placements',
  crypto: 'placements',
}

export function WealthPage({
  transactions,
  positions,
  market,
  loans,
  day,
  goal,
  setGoal,
  onSelect,
  go,
}: WealthPageProps) {
  const [span, setSpan] = useState<Span>('1Y')
  const [cursor, setCursor] = useState<string | null>(null)

  const accounts = useMemo(
    () => summarisePerAccount(transactions, positions),
    [transactions, positions]
  )
  const counted = useMemo(
    () => withoutUnpriced(transactions, positions),
    [transactions, positions]
  )
  const layers = useMemo(() => {
    const now: Layers = { savings: 0, gold: 0, stocks: 0, crypto: 0 }
    for (const a of accounts) now[classOf(a.account)] += a.valueEUR
    return now
  }, [accounts])
  const total = accounts.reduce((s, a) => s + a.valueEUR, 0)

  const series = useMemo(
    () => buildStrata(counted, market, { date: localToday(), layers }),
    [counted, market, layers]
  )
  const summary = useMemo(
    () => summariseSpan(series, counted, spanStart(span)),
    [series, counted, span]
  )

  const debtOn = useMemo(() => {
    if (!loans.length) return undefined
    const schedules = loans.map((loan) => ({ loan, schedule: buildLoanSchedule(loan) }))
    return (date: string) => totalDebtOn(schedules, date)
  }, [loans])

  // Against the total it is written under, savings included.
  const dayPercent = day && total > day.totalEUR ? (day.totalEUR / (total - day.totalEUR)) * 100 : 0

  const read = cursor ? series.find((p) => p.date === cursor) : undefined
  const shown = read?.total ?? total
  const spanText = SPANS.find((s) => s.id === span)!.since

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-lg text-muted mb-1.5">
            {read ? `Patrimoine le ${longDate(read.date)}` : 'Patrimoine'}
          </h1>
          <p>
            <BigEUR value={shown} />
          </p>
          <div className="mt-3 min-h-12 leading-snug">
            {debtOn && (
              <p>
                <span className="font-semibold">
                  {formatEUR(shown - debtOn(read?.date ?? localToday()))}
                </span>{' '}
                net de tes emprunts (le trait)
              </p>
            )}
            {!read && day && (
              <p>
                <span className={`font-semibold ${toneOf(day.totalEUR)}`}>
                  {formatSignedEUR(day.totalEUR)} ({formatSignedPercent(dayPercent)})
                </span>{' '}
                {day.isToday ? "aujourd'hui" : 'à la dernière séance'}
              </p>
            )}
            {!read && summary && (
              <p>
                <span className="font-semibold">{formatSignedRoundEUR(summary.change)}</span> {spanText} :{' '}
                {formatRoundEUR(Math.abs(summary.contributed))}{' '}
                {summary.contributed < 0 ? 'retirés' : 'versés'},{' '}
                <span className={`font-semibold ${toneOf(summary.gain)}`}>
                  {formatSignedRoundEUR(summary.gain)}
                </span>{' '}
                de {summary.gain < 0 ? 'pertes' : 'gains'}
              </p>
            )}
          </div>
        </div>
        <Segmented
          label="Période"
          options={SPANS}
          value={span}
          onChange={setSpan}
          className="w-full lg:w-auto"
        />
      </div>

      {summary && summary.points.length > 1 && (
        <div className="bleed mt-4">
          <StrataChart
            points={summary.points}
            debtOn={debtOn}
            cursor={cursor}
            onCursor={setCursor}
          />
        </div>
      )}

      <div className="mt-2 mb-10">
        <ClassRow
          layers={read?.layers ?? layers}
          accounts={accounts}
          past={!!read}
          onOpen={(id) => go(PAGE_OF[id])}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-x-12 gap-y-10">
        {day && <DayCard day={day} onSelect={onSelect} />}
        <GoalCard goal={goal} setGoal={setGoal} value={total} transactions={counted} />
        <div className="lg:col-span-2 min-w-0">
          <WealthProjection transactions={counted} currentValue={total} />
        </div>
      </div>
    </>
  )
}
