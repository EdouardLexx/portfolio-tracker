/** Weights in percent, by ISO country code; `others` is what is not told. */
export type Weights = Record<string, number>

export interface MarketIndex {
  id: string
  match: RegExp
  /** Variants whose countries are not those of the plain index. */
  not?: RegExp
  /** Undefined when only the currency is known for sure. */
  countries?: Weights
  /** When every company of the index trades in the same currency. */
  currency?: string
  /** A fund on this index that Yahoo details down to its first holdings. */
  proxy?: string
}

/** Printed in the app: a split by country moves slowly, but it does move. */
export const WEIGHTS_AS_OF = '2026-11-30'

/**
 * Yahoo gives the sectors of a fund, never its countries. These come from the
 * index factsheets (MSCI, 30 November 2026; EURO STOXX 50 summed from its 50
 * components, December 2026; Nasdaq-100 from Invesco's EQQQ). MSCI prints five
 * countries: the smaller ones of MSCI World are read from its Europe and
 * World ex Europe factsheets, whose shares give back the printed ones.
 */
const WORLD: Weights = {
  US: 72.9, JP: 5.7, GB: 3.5, CA: 3.4, CH: 2.4, FR: 2.3, DE: 2.1, AU: 1.5, NL: 1.2, others: 5,
}
const EMERGING: Weights = { TW: 27.2, CN: 20.3, KR: 18.1, IN: 13.9, BR: 4.1, others: 16.4 }
const EUROPE: Weights = { GB: 22.9, CH: 15.4, FR: 14.9, DE: 13.5, NL: 7.9, others: 25.4 }
const EURO_50: Weights = { FR: 31.5, DE: 29.9, NL: 13.7, ES: 11.7, IT: 8.9, BE: 2.9, FI: 1.4 }
const NASDAQ: Weights = { US: 96.4, others: 3.6 }

/** What emerging countries weigh in MSCI ACWI, as its own factsheet confirms. */
const EMERGING_IN_ACWI = 0.112
const ACWI: Weights = Object.fromEntries(
  [...new Set([...Object.keys(WORLD), ...Object.keys(EMERGING)])].map((code) => [
    code,
    (WORLD[code] ?? 0) * (1 - EMERGING_IN_ACWI) + (EMERGING[code] ?? 0) * EMERGING_IN_ACWI,
  ])
)

/** A slice of an index does not hold what the index holds. */
const SLICE =
  /\bex\b|small|\bmid\b|equal|momentum|\bvalue\b|quality|minimum|volatility|dividend|sector|information|technology|health|energy|financial|consumer|industrials|materials|utilities|communication|real estate|leverag|\b[23]x\b|short|inverse/i
const REGION = /asia|asie|latin|latam|europe|pacific|china|chine|india|\binde\b/i

/** First match wins: the broad names come before the ones they contain. */
const INDEXES: MarketIndex[] = [
  { id: 'acwi', match: /\bacwi\b|all[- ]country|all[- ]world/i, not: SLICE, countries: ACWI, proxy: 'ACWI' },
  { id: 'world', match: /msci world|ftse developed world/i, not: SLICE, countries: WORLD, proxy: 'URTH' },
  {
    id: 'emerging',
    match: /emerging|[ée]mergent/i,
    not: new RegExp(`${SLICE.source}|${REGION.source}`, 'i'),
    countries: EMERGING,
    proxy: 'EEM',
  },
  { id: 'euro50', match: /euro stoxx 50/i, countries: EURO_50, currency: 'EUR', proxy: 'FEZ' },
  { id: 'euro', match: /euro stoxx|msci emu|eurozone/i, currency: 'EUR' },
  {
    id: 'europe',
    match: /stoxx europe 600|msci europe|ftse developed europe/i,
    not: SLICE,
    countries: EUROPE,
    proxy: 'IEUR',
  },
  { id: 'nasdaq100', match: /nasdaq[- ]?100/i, countries: NASDAQ, proxy: 'QQQ' },
  { id: 'us', match: /s&p ?500|\bsp ?500\b/i, countries: { US: 100 }, proxy: 'SPY' },
  { id: 'us-other', match: /msci usa|russell [123]000|dow jones industrial|s&p ?(100|400|600)\b/i, countries: { US: 100 } },
  { id: 'france', match: /cac ?40|msci france/i, countries: { FR: 100 }, proxy: 'EWQ' },
  { id: 'germany', match: /\bm?dax\b|msci germany/i, countries: { DE: 100 }, proxy: 'EWG' },
  { id: 'uk', match: /ftse (100|250)\b|msci (uk|united kingdom)/i, countries: { GB: 100 }, proxy: 'EWU' },
  { id: 'japan', match: /msci japan|topix|nikkei/i, countries: { JP: 100 }, proxy: 'EWJ' },
  { id: 'china', match: /msci china|csi 300/i, countries: { CN: 100 } },
  { id: 'india', match: /msci india|nifty/i, countries: { IN: 100 } },
  { id: 'korea', match: /msci korea/i, countries: { KR: 100 } },
]

export interface FundIndex {
  countries?: Weights
  currency?: string
  proxy?: string
}

/** The index a fund follows, read from its name. Null when it is not said. */
export function indexOf(name: string): FundIndex | null {
  const index = INDEXES.find((i) => i.match.test(name))
  if (!index || index.not?.test(name)) return null
  // One country stays the only one in a slice of it; its first holdings do not.
  return {
    countries: index.countries,
    currency: index.currency,
    proxy: SLICE.test(name) ? undefined : index.proxy,
  }
}
