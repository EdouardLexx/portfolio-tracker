import { beforeEach, describe, expect, it, vi } from 'vitest'
import { days, quote, symbols, tx, ISIN, TICKER } from '../test/factory'
import * as api from '../api/stockApi'
import {
  EMPTY_MARKET,
  healCurrencies,
  loadMarketData,
  mergeQuotes,
  resolveMissing,
  watchlist,
} from './marketData'

vi.mock('../api/stockApi')
const mocked = vi.mocked(api)

beforeEach(() => {
  vi.resetAllMocks()
  mocked.fetchQuotes.mockResolvedValue([quote(110)])
  mocked.fetchFxRates.mockResolvedValue({ EUR: 1, USD: 1.1 })
  mocked.fetchHistory.mockResolvedValue(days(['2025-01-02', 100]))
  mocked.resolveIsins.mockResolvedValue([])
  mocked.resolveCoins.mockResolvedValue([])
})

describe('mergeQuotes', () => {
  const now = new Date('2026-01-31T12:00:00Z')
  const known = (at: string) => [{ ...quote(90), at }]

  it('keeps the last known price when Yahoo gives none', () => {
    expect(mergeQuotes(known('2026-01-30T12:00:00Z'), [], now)[0].price).toBe(90)
    expect(mergeQuotes(known('2026-01-30T12:00:00Z'), [quote(0)], now)[0].price).toBe(90)
    expect(mergeQuotes(known('2026-01-30T12:00:00Z'), [quote(95)], now)).toHaveLength(1)
  })

  it('drops it once it is too old to mean anything', () => {
    expect(mergeQuotes(known('2025-11-30T12:00:00Z'), [], now)).toEqual([])
  })
})

describe('resolveMissing', () => {
  it('sends a product name only for an ISIN Yahoo does not know', async () => {
    mocked.resolveIsins.mockResolvedValueOnce(Object.values(symbols()))
    await resolveMissing([tx(), tx({ isin: 'FR0000000002', productName: 'INCONNU' })], {})
    expect(mocked.resolveIsins).toHaveBeenNthCalledWith(1, [ISIN, 'FR0000000002'])
    expect(mocked.resolveIsins).toHaveBeenNthCalledWith(2, ['FR0000000002'], { FR0000000002: 'INCONNU' })
  })

  it('moves a DEGIRO line to the exchange it was bought on', async () => {
    const london = symbols({ symbol: 'FIC.L', currency: 'USD' })
    const german = { isin: ISIN, symbol: 'FIC.F', currency: 'EUR', name: 'Fictif' }
    mocked.fetchListing.mockResolvedValue(german)
    const bought = tx({ account: 'degiro', currency: 'EUR' })
    expect(await resolveMissing([bought], london)).toEqual([german])
    expect(mocked.fetchListing).toHaveBeenCalledWith(ISIN, 'FIC.L', 'EUR')
    // Chosen by hand, already right, American, or bought elsewhere: left alone.
    const calls = mocked.fetchListing.mock.calls.length
    await resolveMissing([bought], symbols({ symbol: 'FIC.L', currency: 'USD', manual: true }))
    await resolveMissing([bought], symbols())
    await resolveMissing([bought], symbols({ symbol: 'FIC', currency: 'USD' }))
    await resolveMissing([tx({ account: 'traderepublic' })], london)
    expect(mocked.fetchListing.mock.calls).toHaveLength(calls)
  })

  it('keeps the first listing when no other is sure', async () => {
    mocked.fetchListing.mockRejectedValueOnce(new Error('404')).mockResolvedValue(null)
    const london = symbols({ symbol: 'FIC.L', currency: 'USD' })
    expect(await resolveMissing([tx({ account: 'degiro' })], london)).toEqual([])
    expect(await resolveMissing([tx({ account: 'degiro' })], london)).toEqual([])
  })

  it('looks coins up by ticker, and lives without an answer', async () => {
    mocked.resolveCoins.mockRejectedValue(new Error('404'))
    const coin = tx({ account: 'ledger', isin: '', symbol: 'UNI-EUR' })
    await expect(resolveMissing([coin], {})).resolves.toEqual([])
    expect(mocked.resolveCoins).toHaveBeenCalledWith(['UNI'])
  })
})

describe('loadMarketData', () => {
  const list = watchlist([tx()], symbols())

  it('keeps going when one history is missing', async () => {
    mocked.fetchHistory.mockImplementation(async (symbol) => {
      if (symbol === '^NDX') throw new Error('502')
      return days(['2025-01-02', 100, ...(symbol === TICKER ? [2] : [])] as [string, number, number?])
    })
    const market = await loadMarketData(list, EMPTY_MARKET)
    expect(market.history[TICKER]).toHaveLength(1)
    expect(market.ndxHistory).toEqual([])
    expect(market.splits).toEqual({ [TICKER]: [{ date: '2025-01-02', ratio: 2 }] })
  })

  it('remembers a split when its history fails to load', async () => {
    const splits = { [TICKER]: [{ date: '2025-01-02', ratio: 2 }] }
    mocked.fetchHistory.mockRejectedValue(new Error('502'))
    expect((await loadMarketData(list, { ...EMPTY_MARKET, splits })).splits).toEqual(splits)
  })

  it('asks for the rate of a currency learnt from the quote', async () => {
    mocked.fetchQuotes.mockResolvedValue([quote(1, { currency: 'GBP' })])
    mocked.fetchFxRates.mockResolvedValueOnce({ EUR: 1, USD: 1.1 }).mockResolvedValueOnce({ EUR: 1, GBP: 0.85 })
    const market = await loadMarketData(watchlist([tx()], symbols({ currency: null })), EMPTY_MARKET)
    expect(market.rates.GBP).toBe(0.85)
    expect(market.fxHistory).toHaveProperty('GBP')
  })

  it('fails as a whole when there is no price at all', async () => {
    mocked.fetchQuotes.mockRejectedValue(new Error('panne'))
    await expect(loadMarketData(list, EMPTY_MARKET)).rejects.toThrow('panne')
  })
})

it('learns the currency of a listing from its quote', () => {
  expect(healCurrencies(symbols({ currency: null }), [quote(1, { currency: 'USD' })])).toEqual(symbols({ currency: 'USD' }))
  expect(healCurrencies(symbols(), [quote(1)])).toBeNull()
})
