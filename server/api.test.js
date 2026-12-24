import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApi } from './api.js'

const at = (iso) => new Date(iso)

// Invented instruments, except where a public listing is the point of the test.
const QUOTES = {
  'AAA.PA': { currency: 'EUR', regularMarketPrice: 130, shortName: 'Alpha' },
  'PENCE.L': {
    currency: 'GBp',
    regularMarketPrice: 126.7,
    regularMarketChange: 2,
    fiftyTwoWeekHigh: 200,
    regularMarketTime: 1_750_000_000,
    shortName: 'Pence plc',
  },
  // One receipt in London and Frankfurt, its other share class, a dead listing.
  'REC.IL': { currency: 'USD', regularMarketPrice: 110, longName: 'Receipt Co', quoteType: 'EQUITY', regularMarketTime: at('2026-06-10T15:30:00Z') },
  'REC.F': { currency: 'EUR', regularMarketPrice: 102, shortName: 'Receipt', regularMarketTime: at('2026-06-10T19:50:00Z'), averageDailyVolume3Month: 9 },
  'REC.MU': { currency: 'EUR', regularMarketPrice: 101, regularMarketTime: at('2026-06-10T19:50:00Z'), averageDailyVolume3Month: 1 },
  'RECP.F': { currency: 'EUR', regularMarketPrice: 118, regularMarketTime: at('2026-06-10T19:50:00Z'), averageDailyVolume3Month: 99 },
  'REC.BE': { currency: 'EUR', regularMarketPrice: 100, regularMarketTime: at('2022-06-10T19:50:00Z'), averageDailyVolume3Month: 99 },
  'EURUSD=X': { currency: 'USD', regularMarketPrice: 1.1 },
  'EURGBP=X': { currency: 'GBP', regularMarketPrice: 0.84 },
  'BTC-EUR': { currency: 'EUR', regularMarketPrice: 50_000, shortName: 'Bitcoin EUR' },
  'UNI7083-EUR': { currency: 'EUR', regularMarketPrice: 4, shortName: 'Uniswap EUR' },
  'TON-EUR': { currency: 'EUR', regularMarketPrice: 0.001, shortName: 'TON Token EUR' },
  'TON11419-USD': { currency: 'USD', regularMarketPrice: 0.7, shortName: 'Toncoin USD' },
  'SUI20947-EUR': { currency: 'EUR', regularMarketPrice: 9, shortName: 'Something Else EUR' },
}

const yahoo = {
  quote: vi.fn(async (symbols) => {
    if (symbols.includes('DOWN')) throw new Error('Unauthorized')
    return new Map(symbols.filter((s) => QUOTES[s]).map((s) => [s, QUOTES[s]]))
  }),
  search: vi.fn(async (q) => ({
    quotes: { FR0000000001: [{ symbol: 'AAA.PA', quoteType: 'EQUITY' }], ALPHA: [{ symbol: 'AAA.PA', quoteType: 'EQUITY' }], 'Receipt Co': ['REC.IL', 'RECP.F', 'REC.BE', 'REC.MU'].map((symbol) => ({ symbol })) }[q] ?? [],
  })),
  chart: vi.fn(async (symbol) => ({
    LONDON: {
      meta: { currency: 'USD', exchangeTimezoneName: 'Europe/London' },
      // Midnight in London during summer time, then in winter.
      quotes: [
        { date: at('2026-07-05T23:00:00Z'), close: 1.1 },
        { date: at('2026-12-07T00:00:00Z'), close: 1.2 },
      ],
    },
    'PENCE.L': {
      meta: { currency: 'GBp', exchangeTimezoneName: 'Europe/London' },
      quotes: [{ date: at('2026-12-07T08:00:00Z'), close: 126, adjclose: 120 }],
    },
    SPLIT: {
      meta: { currency: 'USD', exchangeTimezoneName: 'America/New_York' },
      quotes: ['2026-06-05', '2026-06-08', '2026-06-10'].map((d) => ({ date: at(`${d}T13:30:00Z`), close: 100 })),
      events: { splits: [{ date: at('2026-06-09T13:30:00Z'), numerator: 10, denominator: 1 }] },
    },
  })[symbol]),
}

yahoo.quoteSummary = vi.fn(async (symbol) => {
  if (symbol === 'DOWN') throw new Error('Unauthorized')
  return {
    FUND: {
      price: { quoteType: 'ETF', longName: 'Fonds Exemple' },
      topHoldings: {
        holdings: [{ symbol: 'AAA', holdingName: 'Alpha Inc', holdingPercent: 0.0815 }, { symbol: 'NUL', holdingPercent: 0 }],
        sectorWeightings: [{ technology: 0.3579 }, { energy: 0 }],
      },
    },
    'AAA.PA': {
      price: { quoteType: 'EQUITY', longName: 'Alpha SA' },
      assetProfile: { country: 'France', sector: 'Technology', sectorKey: 'technology' },
    },
  }[symbol]
})

let server, get
beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  server = createApi(yahoo, { retryDelays: [1, 1] }).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  get = async (path) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`)
    return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control') }
  }
})
afterAll(() => server.close())

describe('/api/quotes', () => {
  it('asks Yahoo once for the whole list', async () => {
    yahoo.quote.mockClear()
    const { body } = await get('/api/quotes?symbols=AAA.PA,PENCE.L,NOPE')
    expect(yahoo.quote).toHaveBeenCalledTimes(1)
    expect(body.map((q) => q.symbol)).toEqual(['AAA.PA', 'PENCE.L'])
  })

  it('gives London prices in pounds, not pence', async () => {
    const { body } = await get('/api/quotes?symbols=PENCE.L')
    expect(body[0]).toMatchObject({ price: 1.267, currency: 'GBP', change: 0.02 })
  })

  it('reports an outage as an error, never as an empty list', async () => {
    expect((await get('/api/quotes?symbols=DOWN')).status).toBe(502)
  })

  it('retries a burst turned away', async () => {
    yahoo.quote.mockImplementationOnce(async () => {
      throw new Error('Too Many Requests')
    })
    expect((await get('/api/quotes?symbols=BTC-EUR')).body[0].price).toBe(50_000)
  })
})

describe('/api/fx', () => {
  it('answers in the main unit whatever code is asked', async () => {
    expect((await get('/api/fx?currencies=GBp,EUR')).body).toEqual({ EUR: 1, GBP: 0.84 })
  })
})

describe('/api/history', () => {
  it('dates a day where it is traded, summer time included', async () => {
    const { body } = await get('/api/history?symbol=LONDON&from=2026-07-06')
    expect(body.map((d) => d.date)).toEqual(['2026-07-06', '2026-12-07'])
  })

  it('converts pence', async () => {
    const { body } = await get('/api/history?symbol=PENCE.L&from=2026-12-01')
    expect(body[0]).toMatchObject({ close: 1.26, adjClose: 1.2 })
  })

  it('puts a split on the first session it applies to', async () => {
    const { body } = await get('/api/history?symbol=SPLIT&from=2026-06-01')
    expect(body.map((d) => d.split)).toEqual([undefined, undefined, 10])
  })
})

describe('/api/resolve', () => {
  it('flags a match made on the product name, and keeps it to that name', async () => {
    const isin = 'US0000000002'
    const ask = (names) => get(`/api/resolve?isins=${isin}&names=${encodeURIComponent(JSON.stringify(names))}`)
    expect((await ask({ [isin]: 'ALPHA' })).body[0]).toMatchObject({ symbol: 'AAA.PA', byName: true })
    expect((await ask({})).body).toEqual([])
  })

  it('does not flag a match made on the ISIN', async () => {
    const { body } = await get('/api/resolve?isins=FR0000000001')
    expect(body).toEqual([{ isin: 'FR0000000001', symbol: 'AAA.PA', currency: 'EUR', name: 'Alpha' }])
  })
})

describe('/api/listing', () => {
  // Frankfurt itself is not in the answer of the search, only Munich and Berlin.
  it('finds the same security in another currency, not its sister class', async () => {
    const { body } = await get('/api/listing?symbol=REC.IL&isin=US0000000003&currency=EUR')
    expect(body).toEqual({ isin: 'US0000000003', symbol: 'REC.F', currency: 'EUR', name: 'Receipt' })
  })

  it('answers null rather than a doubt', async () => {
    expect((await get('/api/listing?symbol=REC.IL&currency=GBP')).body).toBeNull()
    expect((await get('/api/listing?symbol=AAA.PA&currency=USD')).body).toBeNull()
    expect((await get('/api/listing?symbol=REC.IL')).status).toBe(400)
  })
})

describe('/api/crypto', () => {
  it('finds renumbered coins and never another coin of the same ticker', async () => {
    const { body } = await get('/api/crypto?tickers=BTC,UNI,TON,SUI,ZZZ')
    expect(body.map((c) => [c.isin, c.symbol, c.currency])).toEqual([
      ['BTC-EUR', 'BTC-EUR', 'EUR'],
      ['UNI-EUR', 'UNI7083-EUR', 'EUR'],
      ['TON-EUR', 'TON11419-USD', 'USD'],
    ])
  })
})

describe('/api/instrument', () => {
  it('converts every price of the sheet', async () => {
    const { body } = await get('/api/instrument?symbol=PENCE.L')
    expect(body).toMatchObject({ currency: 'GBP', price: 1.267, fiftyTwoWeekHigh: 2, time: '2025-06-15T15:06:40.000Z' })
  })
})

describe('/api/profile', () => {
  it('tells a company from a fund, shares in percent', async () => {
    const { body } = await get('/api/profile?symbols=FUND,AAA.PA')
    expect(body[0]).toMatchObject({
      symbol: 'FUND',
      type: 'ETF',
      country: null,
      sectors: { technology: 35.79 },
      holdings: [{ symbol: 'AAA', name: 'Alpha Inc', percent: 8.15 }],
    })
    expect(body[1]).toMatchObject({ country: 'France', sector: 'technology', holdings: [] })
  })

  it('answers for the others when one fails, and says so when all do', async () => {
    const some = await get('/api/profile?symbols=DOWN,AAA.PA')
    expect(some.body.map((p) => p.symbol)).toEqual(['AAA.PA'])
    expect((await get('/api/profile?symbols=DOWN')).status).toBe(502)
    const many = Array.from({ length: 13 }, (_, i) => `S${i}`).join(',')
    expect((await get(`/api/profile?symbols=${many}`)).status).toBe(400)
  })
})
