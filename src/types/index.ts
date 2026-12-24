/** Which broker/custodian a transaction belongs to. */
export type AccountKind =
  | 'pea'
  | 'degiro'
  | 'ledger'
  | 'traderepublic'
  | 'boursorama'
  | 'gold'
  | 'savings'
  | 'cash'

export interface AccountMeta {
  kind: AccountKind
  label: string
  shortLabel: string
}

export const ACCOUNTS: AccountMeta[] = [
  { kind: 'pea', label: 'PEA (Boursorama)', shortLabel: 'PEA' },
  { kind: 'degiro', label: 'CTO (DEGIRO)', shortLabel: 'DEGIRO' },
  { kind: 'traderepublic', label: 'CTO (Trade Republic)', shortLabel: 'Trade Republic' },
  { kind: 'boursorama', label: 'CTO (Boursorama)', shortLabel: 'CTO Boursorama' },
  { kind: 'ledger', label: 'Crypto (Ledger)', shortLabel: 'Ledger' },
  { kind: 'gold', label: 'Or physique', shortLabel: 'Or' },
  { kind: 'savings', label: 'Livret A', shortLabel: 'Livret A' },
  { kind: 'cash', label: 'Cash', shortLabel: 'Cash' },
]

/** Accounts that are savings rather than investments. */
export const SAVINGS_KINDS: AccountKind[] = ['savings', 'cash']

/** Manually tracked savings accounts. */
export const SAVINGS_SYMBOL = 'LIVRET-A'
export const CASH_SYMBOL = 'CASH'
/** Money waiting at a broker: one symbol each, `CASH-degiro`. Never rename. */
export const BROKER_KINDS: AccountKind[] = ['pea', 'degiro', 'traderepublic', 'boursorama']
export const brokerCashSymbol = (broker: AccountKind) => `${CASH_SYMBOL}-${broker}`

/** `source` of the line holding a savings balance reached before tracking began. */
export const OPENING_SOURCE = 'Solde de départ'
/** `source` of every other line typed by hand. */
export const MANUAL_SOURCE = 'Saisie manuelle'

export const TROY_OUNCE_GRAMS = 31.1034768

/**
 * Supported bullion coins. Fine gold content is what drives the melt value:
 * a Latin Monetary Union 20 francs weighs 6,45161 g at 900/1000, so 5,80645 g
 * of pure gold. Ids are persisted in saved entries: never rename one.
 */
export interface CoinSpec {
  id: string
  label: string
  fineGoldGrams: number
}

export const COIN_SPECS: CoinSpec[] = [
  {
    id: 'GOLD-20CHF',
    label: '20 francs Suisse (Helvetia / Vreneli)',
    fineGoldGrams: 5.80645,
  },
  {
    id: 'GOLD-20FRF',
    label: '20 francs Napoléon (Marianne / Coq)',
    fineGoldGrams: 5.80645,
  },
  {
    id: 'GOLD-KRUGERRAND',
    label: 'Krugerrand 1 once',
    fineGoldGrams: TROY_OUNCE_GRAMS,
  },
]

/**
 * One executed buy or sale, normalised across sources. Amounts in EUR are the real
 * historical figures from the broker document; `price`/`grossLocal` stay in
 * the instrument's own currency.
 */
export interface Transaction {
  id: string
  account: AccountKind
  date: string // ISO: YYYY-MM-DD
  time: string
  isin: string
  /**
   * Market symbol when the source already knows it (crypto has no ISIN).
   * When absent, the symbol is resolved from the ISIN.
   */
  symbol?: string
  productName: string
  quantity: number
  price: number
  currency: string
  grossLocal: number
  amountEUR: number
  brokerFeesEUR: number
  fxFeesEUR: number
  feesEUR: number
  /**
   * Interest credited by the bank. Kept apart from `amountEUR` so it raises
   * the balance without ever landing in the cost basis.
   */
  interestEUR?: number
  orderRef: string
  source: string
}

export interface ImportRecord {
  id: string
  fileName: string
  kind: 'csv' | 'pdf'
  account: AccountKind
  importedAt: string
  linesInFile: number
  added: number
  duplicates: number
}

export interface Position {
  key: string
  isin: string
  ticker: string
  name: string
  account: AccountKind
  accounts: AccountKind[]
  currency: string
  quantity: number
  totalCostEUR: number
  avgCostEUR: number
  avgCostLocal: number
  currentPriceLocal: number
  currentPriceEUR: number
  currentValueEUR: number
  pnlEUR: number
  pnlPercent: number
  weight: number
  firstBuyDate: string
  /** Yearly return weighted by the date of each buy and sale; null under a year. */
  annualPercent: number | null
  feesEUR: number
  brokerFeesEUR: number
  fxFeesEUR: number
  orderCount: number
  /**
   * False when no price (or no exchange rate) is known. Such a line has no
   * value and no gain to show: it is left out of every total, cost included,
   * rather than counted as worth nothing.
   */
  priced: boolean
}

export interface PortfolioSummary {
  totalValueEUR: number
  /** Cost of what is still held, lines without a price left out. */
  totalCostEUR: number
  /** Cost of the lines left out of the totals for want of a price. */
  unpricedCostEUR: number
  /** Net proceeds of sales minus the average cost of what was sold. */
  realizedPnlEUR: number
  totalFeesEUR: number
  brokerFeesEUR: number
  fxFeesEUR: number
  feesPercentOfInvested: number
  orderCount: number
  totalPnlEUR: number
  totalPnlPercent: number
  /** Yearly return weighted by the date of each buy and sale; null under a year. */
  annualPercent: number | null
  firstDate: string
}

export interface StockQuote {
  symbol: string
  price: number
  currency: string
  change: number
  changePercent: number
  marketCap: number
  name: string
  /** When the market last traded it; missing from an older server. */
  time?: string | null
}

/**
 * A fixed-rate loan. Liabilities have no market price and no position: they
 * follow a repayment schedule, so they live beside `Transaction`, not in it.
 */
export type LoanKind = 'student' | 'consumer' | 'car' | 'other'
export type LoanRepayment = 'amortizing' | 'bullet'
export type LoanDeferral = 'none' | 'partial' | 'total'

export interface Loan {
  id: string
  name: string
  kind: LoanKind
  lender: string
  principalEUR: number
  annualRatePercent: number
  /** Number of monthly due dates, deferral included. */
  durationMonths: number
  /** Day the funds arrived; due dates follow monthly from there. */
  startDate: string
  repayment: LoanRepayment
  deferral: LoanDeferral
  deferralMonths: number
  insuranceMonthlyEUR: number
  feesEUR: number
  /** Monthly payment stated by the lender, insurance excluded, to check the input. */
  bankPaymentEUR: number | null
}

export const LOAN_KINDS: { kind: LoanKind; label: string }[] = [
  { kind: 'student', label: 'Prêt étudiant' },
  { kind: 'consumer', label: 'Crédit à la consommation' },
  { kind: 'car', label: 'Crédit auto' },
  { kind: 'other', label: 'Autre prêt' },
]

/** Periods of the instrument detail chart, as the API names them. */
export type ChartRange = '1d' | '5d' | '1mo' | '6mo' | 'ytd' | '1y' | '5y' | 'max'

/** One instrument as the detail view shows it; null when Yahoo has no value. */
export interface InstrumentInfo {
  symbol: string
  name: string
  exchange: string | null
  timezone: string
  quoteType: string | null
  marketState: string | null
  currency: string
  price: number | null
  change: number | null
  changePercent: number | null
  time: string | null
  previousClose: number | null
  open: number | null
  dayHigh: number | null
  dayLow: number | null
  volume: number | null
  averageVolume: number | null
  marketCap: number | null
  trailingPE: number | null
  dividendYield: number | null
  fiftyTwoWeekHigh: number | null
  fiftyTwoWeekLow: number | null
  postMarketPrice: number | null
  postMarketChange: number | null
  postMarketChangePercent: number | null
  postMarketTime: string | null
}

export interface InstrumentChart {
  timezone: string
  instrumentType: string | null
  /** Exchange offset from UTC, in seconds. */
  gmtoffset: number
  /** Next session's hours: only their time of day matters. */
  regularStart: string | null
  regularEnd: string | null
  postEnd: string | null
  points: { t: number; close: number }[]
}

/** Closes are adjusted for every later split; see `src/utils/splits.ts`. */
export interface HistoricalPrice {
  date: string
  close: number
  adjClose: number
  /** New shares for one old one, on the first session a split applies to. */
  split?: number
}

/** A share split: `ratio` new shares for one old, from the session of `date`. */
export interface Split {
  date: string
  ratio: number
}

/**
 * ISIN → Yahoo symbol, resolved once then cached. A coin has no ISIN: its
 * entry is keyed by the name of its line (`UNI-EUR`).
 */
export interface SymbolInfo {
  isin: string
  symbol: string
  /** Null until Yahoo has quoted the symbol once. */
  currency: string | null
  name: string
  /** Matched on the product name, for want of the ISIN: a guess to check. */
  byName?: boolean
  /** Chosen by the user: never replaced by a lookup. */
  manual?: boolean
}

export interface ParseResult {
  transactions: Transaction[]
  warnings: string[]
  /**
   * Order references this file rewrites: stored lines of that account and
   * reference that the file no longer yields as they are (sold since, moved
   * between one's own wallets…) give way to the file's version.
   */
  supersedes?: { account: AccountKind; refs: string[] }
}

/** What stands behind a listing, as Yahoo tells it. Weights in percent. */
export interface FundProfile {
  symbol: string
  name: string
  /** Yahoo's own word: EQUITY, ETF, MUTUALFUND… */
  type: string | null
  country: string | null
  sector: string | null
  category: string | null
  /** Empty for a company. */
  sectors: Record<string, number>
  /** The first ten at most. */
  holdings: { symbol: string | null; name: string; percent: number }[]
}
