import { describe, expect, it } from 'vitest'
import type { FundProfile, Position } from '../types'
import { buildExposure, companyId, proxiesFor, slicesOfParts, type Profiles } from './exposure'
import { indexOf } from './marketIndexes'

const position = (ticker: string, value: number, over: Partial<Position> = {}) =>
  ({
    key: ticker,
    ticker,
    name: ticker,
    account: 'pea',
    currentValueEUR: value,
    priced: true,
    ...over,
  }) as Position

const profile = (symbol: string, over: Partial<FundProfile>): FundProfile => ({
  symbol,
  name: symbol,
  type: 'ETF',
  country: null,
  sector: null,
  category: null,
  sectors: {},
  holdings: [],
  ...over,
})
const profiles = (...list: FundProfile[]): Profiles => new Map(list.map((p) => [p.symbol, p]))
const percent = (parts: { id: string; percent: number }[], id: string) =>
  parts.find((p) => p.id === id)?.percent ?? 0

const FUND = profile('F500.PA', {
  name: 'Exemple S&P 500 UCITS ETF',
  sectors: { technology: 40, financial_services: 60 },
  holdings: [{ symbol: 'FIC', name: 'Fictive Corp', percent: 10 }],
})
const COMPANY = profile('FIC.PA', {
  name: 'Fictive Corporation',
  type: 'EQUITY',
  country: 'United States',
  sector: 'technology',
})

describe('buildExposure', () => {
  it('adds what a fund holds to what is held directly', () => {
    const e = buildExposure(
      [position('F500.PA', 800), position('FIC.PA', 200)],
      profiles(FUND, COMPANY)
    )!
    expect(e.companies).toHaveLength(1)
    expect(e.companies[0]).toMatchObject({ name: 'Fictive', funds: 1 })
    expect(e.companies[0].percent).toBeCloseTo(28)
    expect(e.companies[0].directPercent).toBeCloseTo(20)
    expect(e.companies[0].fundPercent).toBeCloseTo(8)
    // 40 % of 800 through the fund, all of the 200 directly.
    expect(percent(e.sectors, 'technology')).toBeCloseTo(52)
    expect(percent(e.sectors, 'financialservices')).toBeCloseTo(48)
    expect(percent(e.countries, 'US')).toBeCloseTo(100)
    expect(percent(e.currencies, 'USD')).toBeCloseTo(100)
  })

  it('keeps what nobody details apart, last', () => {
    const e = buildExposure(
      [position('F500.PA', 500), position('X.PA', 300), position('OBL.PA', 200)],
      profiles(FUND, profile('OBL.PA', { name: 'Exemple Obligations ETF' }))
    )!
    expect(e.countries[e.countries.length - 1].id).toBe('unknown')
    expect(percent(e.countries, 'unknown')).toBeCloseTo(50)
    expect(percent(e.sectors, 'unknown')).toBeCloseTo(50)
    expect(e.countries.reduce((s, p) => s + p.percent, 0)).toBeCloseTo(100)
  })

  it('leaves gold, crypto, savings and unpriced lines out', () => {
    const e = buildExposure(
      [
        position('F500.PA', 100),
        position('BTC-EUR', 900, { account: 'ledger' }),
        position('GOLD', 900, { account: 'gold' }),
        position('NUL.PA', 0),
      ],
      profiles(FUND)
    )!
    expect(e.totalEUR).toBe(100)
    expect(buildExposure([position('GOLD', 900, { account: 'gold' })], profiles())).toBeNull()
  })

  it('counts a hedged fund in euros', () => {
    const hedged = { ...FUND, name: 'Exemple S&P 500 EUR Hedged ETF' }
    const e = buildExposure([position('F500.PA', 100)], profiles(hedged))!
    expect(percent(e.currencies, 'EUR')).toBeCloseTo(100)
    expect(percent(e.countries, 'US')).toBeCloseTo(100)
  })

  it('reads the holdings of a sister fund when a fund tells none', () => {
    const held = [position('F500.PA', 100)]
    const silent = { ...FUND, holdings: [] }
    expect(proxiesFor(held, profiles(silent))).toEqual(['SPY'])
    expect(proxiesFor(held, profiles(FUND))).toEqual([])
    const e = buildExposure(held, profiles(silent, { ...FUND, symbol: 'SPY' }))!
    expect(e.companies[0].percent).toBeCloseTo(10)
  })

  it('merges the listings and share classes of one company', () => {
    for (const [a, b] of [
      ['NVIDIA Corporation', 'NVIDIA Corp'],
      ['Alphabet Inc Class A', 'Alphabet Inc. Class C'],
      ['LVMH Moët Hennessy - Louis Vuitton, Société Européenne', 'Lvmh Moet Hennessy Louis Vuitton SE'],
      ["L'Oréal S.A.", "L'Oreal SA"],
      ['ASML Holding N.V.', 'ASML Holding NV'],
      ['Amazon.com, Inc.', 'Amazon.com Inc'],
    ])
      expect(companyId(a)).toBe(companyId(b))
    expect(companyId('Siemens AG')).not.toBe(companyId('Siemens Energy AG'))
  })

  it('groups the eighth part and after, unknown apart', () => {
    const parts = [...'ABCDEFGHI', 'others', 'unknown'].map((id) => ({ id, label: id, value: 1, percent: 1 }))
    const slices = slicesOfParts(parts, 'Autres')
    expect(slices.map((s) => s.id)).toEqual([...'ABCDEFG', 'others', 'unknown'])
    expect(slices[7].percent).toBe(3)
  })
})

describe('indexOf', () => {
  it('knows the usual funds by their name', () => {
    expect(indexOf('Amundi Index Solutions - Amundi MSCI World Swap UCITS ETF EUR Acc')?.proxy).toBe('URTH')
    expect(indexOf('Amundi PEA S&P 500 Screened UCITS ETF - Acc')?.countries).toEqual({ US: 100 })
    expect(indexOf('Amundi PEA Nasdaq-100 UCITS ETF Acc')?.proxy).toBe('QQQ')
    expect(indexOf('Amundi PEA Émergent (MSCI Emerging) ESG Transition UCITS ETF Acc')?.proxy).toBe('EEM')
    expect(indexOf('Vanguard FTSE All-World UCITS ETF USD Accumulation')?.proxy).toBe('ACWI')
    expect(indexOf('Exemple Euro Stoxx 50 ETF')?.countries?.FR).toBeGreaterThan(30)
    expect(indexOf('Exemple MSCI EMU ETF')).toMatchObject({ currency: 'EUR', countries: undefined })
  })

  it('does not pass a slice of an index off as the index', () => {
    expect(indexOf('Exemple MSCI World ex USA ETF')).toBeNull()
    expect(indexOf('Exemple MSCI World Health Care ETF')).toBeNull()
    expect(indexOf('Exemple MSCI Emerging Markets Asia ETF')).toBeNull()
    // Still the same country, no longer the same first holdings.
    expect(indexOf('Exemple S&P 500 Equal Weight ETF')).toMatchObject({ countries: { US: 100 }, proxy: undefined })
    expect(indexOf('Exemple Obligations ETF')).toBeNull()
  })

  it('has weights that add up to a hundred', () => {
    for (const name of ['MSCI ACWI', 'MSCI World', 'MSCI Emerging', 'Euro Stoxx 50', 'MSCI Europe', 'Nasdaq-100']) {
      const sum = Object.values(indexOf(name)!.countries!).reduce((s, w) => s + w, 0)
      expect(Math.abs(sum - 100), name).toBeLessThan(0.3)
    }
  })
})
