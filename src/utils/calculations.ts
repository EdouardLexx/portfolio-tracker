import type {
  Transaction,
  Position,
  PortfolioSummary,
  StockQuote,
  AccountKind,
} from '../types'
import { SAVINGS_KINDS } from '../types'
import { costOf } from './cost'
import { DUST, chronological, isSale, stampOf } from './order'
import { annualPercentOf, type CashFlow } from './projection'
import { symbolKey, type SymbolMap } from './symbols'

export type FxRates = Record<string, number>

/**
 * Converts an amount from `currency` into EUR. Rates are units per 1 EUR.
 * Null when the rate is unknown: a zero would pass for a worthless holding.
 */
export function toEur(
  amount: number,
  currency: string,
  rates: FxRates
): number | null {
  if (currency === 'EUR') return amount
  const rate = rates[currency]
  return rate && Number.isFinite(rate) ? amount / rate : null
}

export function currenciesUsed(txs: Transaction[]): string[] {
  return [...new Set(txs.map((t) => t.currency))]
}

export function filterByAccount(
  txs: Transaction[],
  account: AccountKind | 'all'
): Transaction[] {
  return account === 'all' ? txs : txs.filter((t) => t.account === account)
}

/**
 * Line a transaction belongs to: symbol first (crypto and manual assets have
 * no ISIN), then ISIN, never the product name while either exists — a fund
 * keeps its line when its issuer renames it.
 */
export function positionKey(tx: Transaction): string {
  return tx.symbol || tx.isin || tx.productName
}

interface Bucket {
  isin: string
  symbolKey: string
  directSymbol?: string
  name: string
  accounts: Set<AccountKind>
  quantity: number
  costEUR: number
  grossLocal: number
  currency: string
  /** Bought in more than one currency: `grossLocal` adds apples and pears. */
  mixedCurrency: boolean
  /** Net proceeds of sales minus the average cost of what was sold. */
  realizedEUR: number
  brokerFees: number
  fxFees: number
  orderRefs: Set<string>
  /** Money in and out since the line was last empty. */
  flows: CashFlow[]
  firstDate: string
  lastDate: string
}

function buy(b: Bucket, tx: Transaction) {
  // Bought again after selling everything: the holding starts over.
  if (b.quantity <= DUST) {
    b.firstDate = tx.date
    b.flows = []
  }
  b.quantity += tx.quantity
  b.costEUR += costOf(tx)
  b.grossLocal += tx.grossLocal
  b.flows.push({ date: tx.date, amount: costOf(tx) })
}

function sell(b: Bucket, tx: Transaction) {
  // A sale beyond what the imports show (its buys predate the export) takes
  // out everything known, no more.
  const share = b.quantity > DUST ? Math.min(-tx.quantity / b.quantity, 1) : 0
  const costOut = b.costEUR * share
  b.realizedEUR += -costOf(tx) - costOut
  b.costEUR -= costOut
  b.grossLocal -= b.grossLocal * share
  b.quantity = Math.max(0, b.quantity + tx.quantity)
  b.flows.push({ date: tx.date, amount: costOf(tx) })
  if (b.quantity <= DUST) {
    b.quantity = 0
    b.costEUR = 0
    b.grossLocal = 0
  }
}

/**
 * Every line (symbol, then ISIN) replayed in order: what is still held, at
 * what cost, and what its sales realised. Sales take shares out at the line's
 * weighted average cost, so the order of operations matters.
 */
function replayLines(txs: Transaction[]): Map<string, Bucket> {
  const buckets = new Map<string, Bucket>()
  const bucketOf = (tx: Transaction) => {
    const key = positionKey(tx)
    let b = buckets.get(key)
    if (!b) {
      b = {
        isin: tx.isin,
        symbolKey: symbolKey(tx),
        directSymbol: tx.symbol,
        name: tx.productName,
        accounts: new Set(),
        quantity: 0,
        costEUR: 0,
        grossLocal: 0,
        currency: tx.currency,
        mixedCurrency: false,
        realizedEUR: 0,
        brokerFees: 0,
        fxFees: 0,
        orderRefs: new Set(),
        flows: [],
        firstDate: tx.date,
        lastDate: tx.date,
      }
      buckets.set(key, b)
    }
    return b
  }

  const ordered = chronological(txs)
  for (let i = 0; i < ordered.length; ) {
    let end = i
    while (end < ordered.length && stampOf(ordered[end]) === stampOf(ordered[i])) end++
    // Within one instant, a sale of more than is held waits for the purchases
    // listed beside it: nobody sells shares they have yet to buy.
    const waiting: Transaction[] = []
    for (const tx of ordered.slice(i, end)) {
      const b = bucketOf(tx)
      b.accounts.add(tx.account)
      if (tx.currency !== b.currency) b.mixedCurrency = true
      b.brokerFees += tx.brokerFeesEUR
      b.fxFees += tx.fxFeesEUR
      b.orderRefs.add(tx.orderRef)
      if (!isSale(tx)) buy(b, tx)
      else if (-tx.quantity > b.quantity + DUST) waiting.push(tx)
      else sell(b, tx)
      // Keep the most recent product name: issuers rename funds over time.
      if (tx.date >= b.lastDate) {
        b.lastDate = tx.date
        b.name = tx.productName
      }
    }
    for (const tx of waiting) sell(bucketOf(tx), tx)
    i = end
  }
  return buckets
}

/** Gains realised by every sale, net of their fees. */
export function realizedGainsEUR(txs: Transaction[]): number {
  let total = 0
  for (const b of replayLines(txs).values()) total += b.realizedEUR
  return total
}

/** Lines still held. Transactions come in today's shares (`applySplits`). */
export function buildPositions(
  txs: Transaction[],
  symbols: SymbolMap,
  quotes: StockQuote[],
  rates: FxRates
): Position[] {
  const quoteBySymbol = new Map(quotes.map((q) => [q.symbol, q]))
  const positions: Position[] = []

  for (const [key, b] of replayLines(txs)) {
    if (b.quantity <= DUST) continue
    const info = symbols[b.symbolKey]
    const ticker = info?.symbol ?? b.directSymbol ?? ''
    const quote = quoteBySymbol.get(ticker)
    const currency = quote?.currency || info?.currency || b.currency

    const currentPriceLocal = quote?.price ?? 0
    const priceEUR = currentPriceLocal > 0 ? toEur(currentPriceLocal, currency, rates) : null
    const priced = priceEUR != null
    const currentPriceEUR = priceEUR ?? 0
    const currentValueEUR = b.quantity * currentPriceEUR
    const pnlEUR = priced ? currentValueEUR - b.costEUR : 0

    const accounts = [...b.accounts]

    positions.push({
      key,
      isin: b.isin,
      ticker,
      name: quote?.name || info?.name || b.name,
      account: accounts[0],
      accounts,
      currency,
      quantity: b.quantity,
      totalCostEUR: b.costEUR,
      avgCostEUR: b.costEUR / b.quantity,
      // A US share bought in euros (Trade Republic) has no cost in dollars:
      // the euro cost is shown at today's rate instead.
      avgCostLocal:
        b.mixedCurrency || b.currency !== currency
          ? (b.costEUR / b.quantity) * (rates[currency] ?? 1)
          : b.grossLocal / b.quantity,
      currentPriceLocal,
      currentPriceEUR,
      currentValueEUR,
      pnlEUR,
      pnlPercent: priced && b.costEUR > 0 ? (pnlEUR / b.costEUR) * 100 : 0,
      weight: 0,
      firstBuyDate: b.firstDate,
      annualPercent: priced ? annualPercentOf(b.flows, currentValueEUR) : null,
      feesEUR: b.brokerFees + b.fxFees,
      brokerFeesEUR: b.brokerFees,
      fxFeesEUR: b.fxFees,
      orderCount: b.orderRefs.size,
      priced,
    })
  }

  const total = positions.reduce((s, p) => s + p.currentValueEUR, 0)
  for (const p of positions) {
    p.weight = total > 0 ? (p.currentValueEUR / total) * 100 : 0
  }

  return positions.sort((a, b) => b.currentValueEUR - a.currentValueEUR)
}

const sum = <T>(list: T[], pick: (item: T) => number) =>
  list.reduce((total, item) => total + pick(item), 0)

/** Transactions of the lines that can be valued, sold ones included. */
export function withoutUnpriced(txs: Transaction[], positions: Position[]): Transaction[] {
  // An emptied pot of cash is worth nothing, which is not the same as unknown.
  const unpriced = new Set(
    positions.filter((p) => !p.priced && !SAVINGS_KINDS.includes(p.account)).map((p) => p.key)
  )
  return unpriced.size ? txs.filter((tx) => !unpriced.has(positionKey(tx))) : txs
}

export function buildSummary(
  positions: Position[],
  txs: Transaction[]
): PortfolioSummary {
  const totalValueEUR = sum(positions, (p) => p.currentValueEUR)
  const totalCostEUR = sum(positions.filter((p) => p.priced), (p) => p.totalCostEUR)
  const unpricedCostEUR = sum(positions.filter((p) => !p.priced), (p) => p.totalCostEUR)
  // The gain counts what sales already cashed in. Measured against every buy
  // ever made: remaining cost plus the cost of what was sold.
  const realizedPnlEUR = realizedGainsEUR(txs)
  const paidEUR = sum(txs.filter((t) => !isSale(t)), costOf)
  const boughtEUR = paidEUR - unpricedCostEUR
  const totalPnlEUR = totalValueEUR - totalCostEUR + realizedPnlEUR

  const brokerFeesEUR = sum(txs, (t) => t.brokerFeesEUR)
  const fxFeesEUR = sum(txs, (t) => t.fxFeesEUR)
  const totalFeesEUR = brokerFeesEUR + fxFeesEUR

  return {
    totalValueEUR,
    totalCostEUR,
    unpricedCostEUR,
    realizedPnlEUR,
    totalFeesEUR,
    brokerFeesEUR,
    fxFeesEUR,
    feesPercentOfInvested: paidEUR > 0 ? (totalFeesEUR / paidEUR) * 100 : 0,
    orderCount: new Set(txs.map((t) => t.orderRef)).size,
    totalPnlEUR,
    totalPnlPercent: boughtEUR > 0 ? (totalPnlEUR / boughtEUR) * 100 : 0,
    annualPercent: annualPercentOf(
      withoutUnpriced(txs, positions).map((t) => ({ date: t.date, amount: costOf(t) })),
      totalValueEUR
    ),
    firstDate: txs.map((t) => t.date).sort()[0] ?? '',
  }
}

export interface AccountTotals {
  account: AccountKind
  valueEUR: number
  /** Net amount put in: buys minus sale proceeds. */
  costEUR: number
  /** Every buy, sold since or not: what a gain is measured against. */
  boughtEUR: number
}

/**
 * Per-account totals for the combined view. Value minus `costEUR` is the gain,
 * realised part included. A line without a price is left out on both sides.
 */
export function summarisePerAccount(
  txs: Transaction[],
  positions: Position[]
): AccountTotals[] {
  const totals = new Map<AccountKind, AccountTotals>()
  const totalsOf = (account: AccountKind) => {
    let t = totals.get(account)
    if (!t) totals.set(account, (t = { account, valueEUR: 0, costEUR: 0, boughtEUR: 0 }))
    return t
  }

  for (const tx of txs) {
    const t = totalsOf(tx.account)
    t.costEUR += costOf(tx)
    // Money taken out of savings is not a sale: it was simply never kept.
    if (!isSale(tx) || SAVINGS_KINDS.includes(tx.account)) t.boughtEUR += costOf(tx)
  }

  // A position can span accounts only if the same ISIN is held in both; it is
  // then split pro-rata to the shares each account still holds.
  for (const p of positions) {
    const held = p.accounts.map((account) =>
      p.accounts.length === 1
        ? 1
        : Math.max(
            0,
            sum(
              txs.filter((t) => t.account === account && positionKey(t) === p.key),
              (t) => t.quantity
            )
          )
    )
    const totalHeld = sum(held, (q) => q)
    p.accounts.forEach((account, i) => {
      const share = totalHeld > 0 ? held[i] / totalHeld : 0
      const t = totalsOf(account)
      t.valueEUR += p.currentValueEUR * share
      if (!p.priced) {
        t.costEUR -= p.totalCostEUR * share
        t.boughtEUR -= p.totalCostEUR * share
      }
    })
  }

  return [...totals.values()]
}
