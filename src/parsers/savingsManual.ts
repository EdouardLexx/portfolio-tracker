import type { AccountKind, Transaction, StockQuote } from '../types'
import {
  ACCOUNTS,
  CASH_SYMBOL,
  MANUAL_SOURCE,
  OPENING_SOURCE,
  SAVINGS_SYMBOL,
  brokerCashSymbol,
} from '../types'
import { makeTransactionId } from './shared'
import { toLocalISODate } from '../utils/dates'

/** The balance copied from the bank, and the moment it was typed. */
export interface SavingsBalance {
  balanceEUR: number
  updatedAt: string
  /**
   * Movements dated that day or later which were already recorded, and so
   * already part of the balance. Absent from balances typed in older versions.
   */
  includedEUR?: number
}

const paidIn = (rows: Transaction[]) => rows.reduce((s, t) => s + t.amountEUR, 0)
const dayTyped = (typed: SavingsBalance) => toLocalISODate(new Date(typed.updatedAt))

export function typeBalance(
  transactions: Transaction[],
  balanceEUR: number,
  now = new Date()
): SavingsBalance {
  const day = toLocalISODate(now)
  return {
    balanceEUR,
    updatedAt: now.toISOString(),
    includedEUR: paidIn(
      transactions.filter((t) => t.account === 'savings' && t.date >= day)
    ),
  }
}

/** What has moved since the balance was typed, which it cannot know about. */
function movedSince(rows: Transaction[], typed: SavingsBalance): number {
  const day = dayTyped(typed)
  return typed.includedEUR == null
    ? paidIn(rows.filter((t) => t.date > day))
    : paidIn(rows.filter((t) => t.date >= day)) - typed.includedEUR
}

/**
 * `opening` records the balance the account held when tracking began: it is
 * counted as paid in, and interest is measured from there. Its own reference
 * keeps it apart from a deposit of the same amount on the same day.
 */
export function buildSavingsDeposit(
  date: string,
  amountEUR: number,
  kind: 'deposit' | 'opening' = 'deposit'
): Transaction {
  const ref = kind === 'opening' ? `${SAVINGS_SYMBOL}-OPENING` : SAVINGS_SYMBOL
  return {
    id: makeTransactionId({
      account: 'savings',
      orderRef: `${ref}-${date}`,
      date,
      time: '00:00:00',
      isin: SAVINGS_SYMBOL,
      quantity: amountEUR,
      price: 1,
      amountEUR,
    }),
    account: 'savings',
    date,
    time: '00:00:00',
    isin: '',
    symbol: SAVINGS_SYMBOL,
    productName: 'Livret A',
    // One unit: the position is valued from the declared balance, not from a
    // quantity times a price.
    quantity: 1,
    price: amountEUR,
    currency: 'EUR',
    grossLocal: amountEUR,
    amountEUR,
    brokerFeesEUR: 0,
    fxFeesEUR: 0,
    feesEUR: 0,
    orderRef: `${ref}-${date}-${amountEUR}`,
    source: kind === 'opening' ? OPENING_SOURCE : MANUAL_SOURCE,
  }
}

export function isOpeningBalance(tx: Transaction): boolean {
  return tx.account === 'savings' && tx.source === OPENING_SOURCE
}

/**
 * A balance typed before any movement used to count only on its own page:
 * without a movement there is no position, so neither Patrimoine nor Données
 * saw it. It becomes the opening movement it stands for, dated the day it was
 * typed. Returns null when there is nothing to migrate.
 */
export function migrateOrphanBalance(
  transactions: Transaction[],
  balance: SavingsBalance | null
): Transaction[] | null {
  if (!balance || !(balance.balanceEUR > 0)) return null
  if (transactions.some((t) => t.account === 'savings')) return null
  const date = toLocalISODate(new Date(balance.updatedAt))
  return [...transactions, buildSavingsDeposit(date, balance.balanceEUR, 'opening')]
}

/**
 * Livret A balance. Interest lines come from a statement, so they beat a
 * hand-typed balance; with neither, the balance is what was paid in. A typed
 * balance moves with every deposit recorded after it.
 */
export function savingsBalance(
  transactions: Transaction[],
  typed: SavingsBalance | null
): { paidInEUR: number; interestEUR: number; balanceEUR: number } {
  const rows = transactions.filter((t) => t.account === 'savings')
  const paidInEUR = paidIn(rows)
  const booked = rows.reduce((s, t) => s + (t.interestEUR ?? 0), 0)
  const balanceEUR = booked
    ? paidInEUR + booked
    : typed
      ? typed.balanceEUR + movedSince(rows, typed)
      : paidInEUR
  return { paidInEUR, interestEUR: balanceEUR - paidInEUR, balanceEUR }
}

/**
 * The interest a typed balance implies, as a line dated the day it was typed:
 * no movement carries it, so a curve built from the lines alone would end
 * below the balance shown beside it.
 */
export function typedInterest(
  transactions: Transaction[],
  typed: SavingsBalance | null
): Transaction | null {
  if (!typed || transactions.some((t) => t.account === 'savings' && t.interestEUR)) return null
  const { interestEUR } = savingsBalance(transactions, typed)
  if (Math.abs(interestEUR) < 0.005) return null
  return {
    ...buildSavingsDeposit(dayTyped(typed), 0),
    quantity: 0,
    interestEUR,
  }
}

export interface SavingsImport {
  /** Stored lines, minus the hand-typed ones the statement covers. */
  kept: Transaction[]
  /** Balance held before the statement begins, when it does not go back far enough. */
  opening: Transaction | null
  replaced: number
}

/**
 * A statement takes over from the movements typed by hand over the period it
 * covers: both describe the same money, and kept together they count it twice.
 * A starting balance is worth more than the movements listed when the
 * statement does not go back to the opening of the account: the difference
 * then stays, dated the day before the statement begins.
 */
export function replaceTypedSavings(
  stored: Transaction[],
  statement: Transaction[]
): SavingsImport {
  if (!statement.length) return { kept: stored, opening: null, replaced: 0 }
  const dates = statement.map((t) => t.date).sort()
  const [from, to] = [dates[0], dates[dates.length - 1]]
  const today = toLocalISODate(new Date())

  const typed = (t: Transaction) =>
    t.account === 'savings' && (t.source === MANUAL_SOURCE || isOpeningBalance(t))
  // A starting balance dated after the last operation still describes it.
  const covered = stored.filter(
    (t) => typed(t) && t.date >= from && (t.date <= to || (isOpeningBalance(t) && t.date <= today))
  )
  const kept = stored.filter((t) => !covered.includes(t))

  let opening: Transaction | null = null
  if (covered.some(isOpeningBalance)) {
    const until = covered.map((t) => t.date).sort()[covered.length - 1]
    const listed = statement
      .filter((t) => t.date <= until)
      .reduce((s, t) => s + t.amountEUR + (t.interestEUR ?? 0), 0)
    const before = Math.round((paidIn(covered) - listed) * 100) / 100
    // Under a euro is rounding, not a forgotten balance.
    if (before >= 1) {
      const eve = new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10)
      opening = buildSavingsDeposit(eve, before, 'opening')
    }
  }
  return { kept, opening, replaced: covered.length }
}

/**
 * The declared balance divided across the deposits, so the position's single
 * unit carries the whole balance whatever the number of movements.
 */
export function savingsQuote(
  balanceEUR: number,
  depositCount: number
): StockQuote {
  return {
    symbol: SAVINGS_SYMBOL,
    price: depositCount > 0 ? balanceEUR / depositCount : balanceEUR,
    currency: 'EUR',
    change: 0,
    changePercent: 0,
    marketCap: 0,
    name: 'Livret A',
  }
}


interface CashPot {
  symbol: string
  name: string
}
const NOTES: CashPot = { symbol: CASH_SYMBOL, name: 'Cash (billets)' }

/**
 * Cash in hand. No interest and no market price: the amount held is exactly
 * what was put in, so value and cost basis are the same figure.
 */
export function buildCashMovement(
  date: string,
  amountEUR: number,
  { symbol, name }: CashPot = NOTES
): Transaction {
  return {
    id: makeTransactionId({
      account: 'cash',
      orderRef: `${symbol}-${date}`,
      date,
      time: '00:00:00',
      isin: symbol,
      quantity: amountEUR,
      price: 1,
      amountEUR,
    }),
    account: 'cash',
    date,
    time: '00:00:00',
    isin: '',
    symbol,
    productName: name,
    quantity: 1,
    price: amountEUR,
    currency: 'EUR',
    grossLocal: amountEUR,
    amountEUR,
    brokerFeesEUR: 0,
    fxFeesEUR: 0,
    feesEUR: 0,
    orderRef: `${symbol}-${date}-${amountEUR}`,
    source: MANUAL_SOURCE,
  }
}

/** One quote for each pot of cash: the notes, and each broker's. */
export function cashQuotes(transactions: Transaction[]): StockQuote[] {
  const pots = new Map<string, Transaction[]>()
  for (const tx of transactions) {
    if (tx.account !== 'cash') continue
    const symbol = tx.symbol ?? CASH_SYMBOL
    pots.set(symbol, [...(pots.get(symbol) ?? []), tx])
  }
  return [...pots].map(([symbol, moves]) => ({
    symbol,
    price: paidIn(moves) / moves.length,
    currency: 'EUR',
    change: 0,
    changePercent: 0,
    marketCap: 0,
    name: moves[0].productName,
  }))
}

export interface BrokerCash {
  broker: AccountKind
  label: string
  /** Null when never typed. */
  balanceEUR: number | null
  /** Day of the last change. */
  date: string | null
  /** Bought or sold since: the balance has moved, and only the broker knows. */
  stale: boolean
}

const brokerLabel = (broker: AccountKind) =>
  ACCOUNTS.find((a) => a.kind === broker)?.shortLabel ?? broker

export function brokerCash(transactions: Transaction[], broker: AccountKind): BrokerCash {
  const moves = transactions.filter((t) => t.symbol === brokerCashSymbol(broker))
  const date = moves.map((t) => t.date).sort().pop() ?? null
  return {
    broker,
    label: brokerLabel(broker),
    balanceEUR: moves.length ? Math.round(paidIn(moves) * 100) / 100 : null,
    date,
    stale: !!date && transactions.some((t) => t.account === broker && t.date > date),
  }
}

/**
 * The movement that brings a broker's cash to the balance typed: money used
 * for a purchase leaves the cash as it enters the shares, so a new balance
 * never reads as a gain or a loss. Null when nothing changed.
 */
export function brokerCashMovement(
  transactions: Transaction[],
  broker: AccountKind,
  balanceEUR: number,
  date = toLocalISODate(new Date())
): Transaction | null {
  const now = brokerCash(transactions, broker).balanceEUR
  const change = Math.round((balanceEUR - (now ?? 0)) * 100) / 100
  if (!change && now != null) return null
  return buildCashMovement(date, change, {
    symbol: brokerCashSymbol(broker),
    name: `Espèces ${brokerLabel(broker)}`,
  })
}
