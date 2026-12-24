import type { FundProfile, Position } from '../types'
import { classOf } from './assetClass'
import { indexOf, type Weights } from './marketIndexes'
import type { Slice } from './shares'

export const OTHERS = 'others'
/** What no source details: shown as such, never spread over the rest. */
export const UNKNOWN = 'unknown'

export interface Part {
  id: string
  label: string
  value: number
  /** Of all the shares and funds, in percent. */
  percent: number
}

export interface CompanyPart {
  id: string
  name: string
  percent: number
  directPercent: number
  fundPercent: number
  /** Funds of the portfolio where it is among the first holdings. */
  funds: number
  /** The line held directly, when there is one. */
  position?: Position
}

export interface Exposure {
  totalEUR: number
  countries: Part[]
  sectors: Part[]
  currencies: Part[]
  companies: CompanyPart[]
  hasFunds: boolean
}

export type Profiles = Map<string, FundProfile>

const COUNTRY_CODES: Record<string, string> = {
  'united states': 'US', france: 'FR', germany: 'DE', netherlands: 'NL', 'united kingdom': 'GB',
  switzerland: 'CH', japan: 'JP', canada: 'CA', china: 'CN', 'hong kong': 'HK', taiwan: 'TW',
  'south korea': 'KR', india: 'IN', brazil: 'BR', australia: 'AU', spain: 'ES', italy: 'IT',
  belgium: 'BE', luxembourg: 'LU', ireland: 'IE', portugal: 'PT', austria: 'AT', finland: 'FI',
  greece: 'GR', denmark: 'DK', sweden: 'SE', norway: 'NO', poland: 'PL', israel: 'IL',
  singapore: 'SG', 'south africa': 'ZA', mexico: 'MX', argentina: 'AR', indonesia: 'ID',
  turkey: 'TR', 'saudi arabia': 'SA', 'united arab emirates': 'AE', 'new zealand': 'NZ',
  bermuda: 'BM', 'cayman islands': 'KY', uruguay: 'UY', monaco: 'MC', chile: 'CL', thailand: 'TH',
}

const EURO = ['FR', 'DE', 'NL', 'ES', 'IT', 'BE', 'LU', 'IE', 'PT', 'AT', 'FI', 'GR', 'MC']
const CURRENCY_OF: Record<string, string> = {
  ...Object.fromEntries(EURO.map((code) => [code, 'EUR'])),
  US: 'USD', GB: 'GBP', CH: 'CHF', JP: 'JPY', CA: 'CAD', CN: 'CNY', HK: 'HKD', TW: 'TWD',
  KR: 'KRW', IN: 'INR', BR: 'BRL', AU: 'AUD', DK: 'DKK', SE: 'SEK', NO: 'NOK', PL: 'PLN',
  IL: 'ILS', SG: 'SGD', ZA: 'ZAR', MX: 'MXN', NZ: 'NZD', TR: 'TRY', ID: 'IDR',
}

const SECTORS: Record<string, string> = {
  technology: 'Technologie',
  financialservices: 'Finance',
  healthcare: 'Santé',
  consumercyclical: 'Consommation',
  consumerdefensive: 'Produits du quotidien',
  industrials: 'Industrie',
  communicationservices: 'Médias et télécoms',
  energy: 'Énergie',
  utilities: 'Eau, gaz, électricité',
  basicmaterials: 'Matériaux',
  realestate: 'Immobilier',
}

const CURRENCIES: Record<string, string> = {
  USD: 'Dollar américain', EUR: 'Euro', GBP: 'Livre sterling', JPY: 'Yen', CHF: 'Franc suisse',
  CAD: 'Dollar canadien', AUD: 'Dollar australien', CNY: 'Yuan', TWD: 'Dollar taïwanais',
  KRW: 'Won', INR: 'Roupie indienne', BRL: 'Réal', DKK: 'Couronne danoise', SEK: 'Couronne suédoise',
}

const named = (type: 'region' | 'currency') => {
  const names = new Intl.DisplayNames('fr', { type })
  return (code: string) => names.of(code) ?? code
}
const regionName = named('region')
const currencyName = named('currency')
const sectorId = (key: string) => key.toLowerCase().replace(/[^a-z]/g, '')

/** Words that say what a share is, not whose. */
const NOT_THE_NAME =
  /\b(inc|incorporated|corp|corporation|company|co|ltd|limited|plc|sa|se|nv|ag|spa|ab|asa|oyj|llc|holdings?|group|societe europeenne|societe anonyme|class [a-z]|cl [a-z]|ordinary|registered|regd|shares?|shs|new|adr|pfd|non voting|act cat a|the)\b/g

/** One company under all its listings: names are the only thing they share. */
export function companyId(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(NOT_THE_NAME, ' ')
    .replace(/ +/g, ' ')
    .trim()
}

/** `NVIDIA Corp` reads NVIDIA; the first words are enough for a list. */
const shortName = (name: string) =>
  name
    .replace(/,? (Inc|Corp|Corporation|Co|Company|Ltd|Limited|PLC|plc|SA|SE|NV|N\.V\.|S\.A\.|AG)\b\.?.*$/, '')
    .replace(/ Class [A-Z]$/, '')

const isFund = (p: FundProfile) => p.type === 'ETF' || p.type === 'MUTUALFUND'
/** The bank takes the exchange rate on itself: only the euro is left. */
const isHedged = (name: string) => /hedged|couvert/i.test(name) && !/unhedged/i.test(name)

const nameOf = (position: Position, profile: FundProfile) => `${profile.name} ${position.name}`

export const exposed = (positions: Position[]) =>
  positions.filter((p) => p.currentValueEUR > 0 && classOf(p.account) === 'stocks')

/** Funds to look at in place of those whose holdings Yahoo does not have. */
export function proxiesFor(positions: Position[], profiles: Profiles): string[] {
  const wanted = exposed(positions).flatMap((position) => {
    const profile = profiles.get(position.ticker)
    if (!profile || !isFund(profile) || profile.holdings.length) return []
    return indexOf(nameOf(position, profile))?.proxy ?? []
  })
  return [...new Set(wanted)]
}

/** Adds `value` over `weights`; what they leave out of 100 is not known. */
function spread(sums: Map<string, number>, value: number, weights: Weights | undefined) {
  let left = 100
  for (const [id, weight] of Object.entries(weights ?? {})) {
    sums.set(id, (sums.get(id) ?? 0) + (value * weight) / 100)
    left -= weight
  }
  // Rounded weights do not add up to exactly 100.
  if (left > 1) sums.set(UNKNOWN, (sums.get(UNKNOWN) ?? 0) + (value * left) / 100)
}

function toParts(sums: Map<string, number>, total: number, label: (id: string) => string): Part[] {
  const rank = (id: string) => (id === UNKNOWN ? 2 : id === OTHERS ? 1 : 0)
  const sum = [...sums.values()].reduce((s, v) => s + v, 0)
  return [...sums]
    .map(([id, value]) => ({
      id,
      label: label(id),
      value: (value / sum) * total,
      percent: (value / sum) * 100,
    }))
    .sort((a, b) => rank(a.id) - rank(b.id) || b.value - a.value)
}

const toCurrencies = (countries: Weights): Weights => {
  const weights: Weights = {}
  for (const [code, weight] of Object.entries(countries)) {
    const currency = CURRENCY_OF[code] ?? OTHERS
    weights[currency] = (weights[currency] ?? 0) + weight
  }
  return weights
}

/**
 * What the shares and funds really hold: each fund is opened and its content
 * added to what is owned directly. The currency is that of the company's
 * country, not of the listing: a World fund quoted in euros is mostly dollars.
 */
export function buildExposure(positions: Position[], profiles: Profiles): Exposure | null {
  const held = exposed(positions)
  const totalEUR = held.reduce((s, p) => s + p.currentValueEUR, 0)
  if (!totalEUR) return null

  const countries = new Map<string, number>()
  const sectors = new Map<string, number>()
  const currencies = new Map<string, number>()
  const companies = new Map<
    string,
    { name: string; direct: number; viaFunds: number; funds: Set<string>; position?: Position }
  >()
  const company = (name: string) => {
    const id = companyId(name)
    let entry = companies.get(id)
    if (!entry) companies.set(id, (entry = { name: shortName(name), direct: 0, viaFunds: 0, funds: new Set() }))
    return entry
  }

  for (const position of held) {
    const value = position.currentValueEUR
    const profile = profiles.get(position.ticker)

    if (profile && isFund(profile)) {
      const name = nameOf(position, profile)
      const index = indexOf(name)
      spread(countries, value, index?.countries)
      spread(
        sectors,
        value,
        Object.fromEntries(Object.entries(profile.sectors).map(([k, w]) => [sectorId(k), w]))
      )
      const currency = isHedged(name) ? 'EUR' : index?.currency
      spread(
        currencies,
        value,
        currency ? { [currency]: 100 } : index?.countries && toCurrencies(index.countries)
      )
      const source = profile.holdings.length ? profile : profiles.get(index?.proxy ?? '')
      for (const holding of source?.holdings ?? []) {
        const entry = company(holding.name)
        entry.viaFunds += (value * holding.percent) / 100
        entry.funds.add(position.key)
      }
      continue
    }

    const code = profile?.country ? (COUNTRY_CODES[profile.country.toLowerCase()] ?? OTHERS) : null
    spread(countries, value, code ? { [code]: 100 } : undefined)
    spread(currencies, value, code ? toCurrencies({ [code]: 100 }) : undefined)
    spread(sectors, value, profile?.sector ? { [sectorId(profile.sector)]: 100 } : undefined)
    if (profile?.type === 'EQUITY') {
      const entry = company(profile.name)
      entry.direct += value
      entry.position = position
    }
  }

  return {
    totalEUR,
    countries: toParts(countries, totalEUR, (id) =>
      id === UNKNOWN ? 'Non détaillé' : id === OTHERS ? 'Autres pays' : regionName(id)
    ),
    sectors: toParts(sectors, totalEUR, (id) =>
      id === UNKNOWN ? 'Non détaillé' : (SECTORS[id] ?? 'Autres secteurs')
    ),
    currencies: toParts(currencies, totalEUR, (id) =>
      id === UNKNOWN
        ? 'Non détaillé'
        : id === OTHERS
          ? 'Autres monnaies'
          : (CURRENCIES[id] ?? currencyName(id))
    ),
    companies: [...companies]
      .map(([id, c]) => ({
        id,
        name: c.name,
        percent: ((c.direct + c.viaFunds) / totalEUR) * 100,
        directPercent: (c.direct / totalEUR) * 100,
        fundPercent: (c.viaFunds / totalEUR) * 100,
        funds: c.funds.size,
        position: c.position,
      }))
      .sort((a, b) => b.percent - a.percent),
    hasFunds: held.some((p) => {
      const profile = profiles.get(p.ticker)
      return !!profile && isFund(profile)
    }),
  }
}

const NAMED = 7
const OTHERS_COLOR = 'var(--color-share-others)'
const UNKNOWN_COLOR = 'color-mix(in oklab, var(--color-share-others) 45%, var(--color-surface))'

/** Parts as ring slices: the first seven in colour, the rest in one grey. */
export function slicesOfParts(parts: Part[], othersLabel: string): Slice[] {
  const known = parts.filter((p) => p.id !== UNKNOWN && p.id !== OTHERS)
  const slices: Slice[] = known
    .slice(0, NAMED)
    .map((p, i) => ({ ...p, color: `var(--color-share-${i + 1})` }))
  const rest = [...known.slice(NAMED), ...parts.filter((p) => p.id === OTHERS)]
  if (rest.length) {
    slices.push({
      id: OTHERS,
      label: rest.length === 1 ? rest[0].label : othersLabel,
      value: rest.reduce((s, p) => s + p.value, 0),
      percent: rest.reduce((s, p) => s + p.percent, 0),
      color: OTHERS_COLOR,
    })
  }
  const unknown = parts.find((p) => p.id === UNKNOWN)
  return unknown ? [...slices, { ...unknown, color: UNKNOWN_COLOR }] : slices
}
