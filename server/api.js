import express from 'express'
import YahooFinance from 'yahoo-finance2'
import { cryptoCandidates, pickCrypto } from './crypto.js'
import { inMajorUnit, majorCurrency } from './units.js'

const CACHE_TTL = 60_000
const CACHE_MAX_ENTRIES = 5_000
/** Quotes asked for in one call to Yahoo. */
const QUOTE_BATCH = 50
const RETRY_DELAYS = [500, 1500]

/**
 * Yahoo's search answers seven listings at most, not the same ones for each
 * way of writing a name: asking for all of them finds more.
 */
function spellings(name) {
  if (!name) return []
  const bare = name
    .replace(/[.,]/g, ' ')
    .replace(/\b(company|co|corp|corporation|inc|ltd|limited|plc)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return [name, name.replace(/,/g, ''), name.replace(/[.,]/g, ''), bare]
}

/** German exchanges and Vienna share the root of a symbol: one gives the others. */
function germanSiblings(symbol) {
  const [, root] = /^([A-Z0-9]+)\.(?:F|DE|MU|DU|HA|HM|BE|SG|VI)$/.exec(symbol) ?? []
  return root ? [`${root}.F`, `${root}.DE`] : []
}

/** Two exchanges never close together; two share classes differ by more. */
const MAX_LISTING_GAP = 0.05
/** A listing nobody trades any more keeps its last price for years. */
const MAX_LISTING_LAG = 4 * 24 * 3600_000

/** Each one is a call of its own to Yahoo, unlike quotes. */
const MAX_PROFILES_PER_REQUEST = 12

/** Bounds every list parameter, so one request cannot fan out without limit. */
const MAX_ITEMS_PER_REQUEST = 100

// Yahoo symbols: letters, digits and . - ^ = (BTC-EUR, CW8.PA, ^GSPC, EURUSD=X).
const SYMBOL = /^[A-Za-z0-9.^=-]{1,20}$/
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/
const CURRENCY = /^[A-Za-z]{3}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TICKER = /^[A-Z0-9]{1,12}$/

/**
 * A comma-separated query parameter, keeping only well-formed items: one
 * malformed entry (a badly read statement) must not stop the others from
 * being priced. A repeated or missing parameter reads as empty.
 */
function listParam(value, pattern) {
  if (typeof value !== 'string') return []
  return value.split(',').filter((item) => pattern.test(item))
}

function tooMany(res, list) {
  if (list.length <= MAX_ITEMS_PER_REQUEST) return false
  res.status(400).json({
    error: `au plus ${MAX_ITEMS_PER_REQUEST} éléments par requête`,
  })
  return true
}

/**
 * Listings Yahoo's ISIN search does not index, where the product name alone
 * cannot tell a Class A from a Class C line. Anything else found by name is
 * flagged, and corrected by the user on the Données page: no table to keep
 * here, and nothing that says who holds what.
 */
const ISIN_OVERRIDES = {
  US02079K3059: 'GOOGL',
  US02079K1079: 'GOOG',
}

/**
 * German listings pad their names to a fixed width and append the share type:
 * "Fictif Inc.                   R" → "Fictif Inc.".
 */
function tidyName(name) {
  return typeof name === 'string' ? name.replace(/\s{2,}\S{0,3}$/, '').trim() : name
}

/** "ALPHABET INC. CLASS A" → "ALPHABET INC": Yahoo matches plain names only. */
function cleanProductName(name) {
  return (name || '')
    .replace(/\bCLASS\s+[A-Z]\b/gi, '')
    .replace(/\b(INC|CORP|CORPORATION|PLC|SA|NV|AG|LTD)\b\.?/gi, (m) =>
      m.replace(/\./g, '')
    )
    .replace(/[,.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A dropped connection ("fetch failed") or a burst turned away ("Too Many
 * Requests") is usually fine a moment later; any other refusal from Yahoo is
 * not, and is not retried.
 */
async function withRetry(fn, delays) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn()
    } catch (err) {
      const transient =
        /fetch failed|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|too many requests|\b429\b/i.test(
          `${err?.message} ${err?.code ?? ''} ${err?.cause?.code ?? ''}`
        )
      if (!transient || attempt >= delays.length) throw err
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]))
    }
  }
}

/** Calendar day of `date` where the instrument trades, as YYYY-MM-DD. */
function dayFormatter(timeZone) {
  try {
    const format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    return (date) => format.format(date)
  } catch {
    return (date) => date.toISOString().slice(0, 10)
  }
}

/**
 * Daily closes, dated on the exchange's own calendar: Yahoo stamps a day at
 * its opening, and London's midnight is still the day before in UTC all
 * summer. Closes are already adjusted for later splits, so the day a split
 * takes effect carries its ratio, for the share counts to follow.
 */
function dailyRows(result) {
  const currency = result.meta?.currency
  const dayOf = dayFormatter(result.meta?.exchangeTimezoneName ?? 'UTC')
  const rows = (result.quotes || [])
    .filter((q) => q.close != null)
    .map((q) => ({
      date: dayOf(new Date(q.date)),
      close: inMajorUnit(q.close, currency),
      adjClose: inMajorUnit(q.adjclose ?? q.close, currency),
    }))
  for (const split of result.events?.splits ?? []) {
    const ratio = split.numerator / split.denominator
    if (!(ratio > 0) || ratio === 1) continue
    const day = dayOf(new Date(split.date))
    const row = rows.find((r) => r.date >= day)
    if (row) row.split = (row.split ?? 1) * ratio
  }
  return rows
}

/** Shares come as fractions of one; sent as percentages. */
const percent = (fraction) =>
  typeof fraction === 'number' && fraction > 0 ? Math.round(fraction * 10_000) / 100 : null

function describeProfile(symbol, { price, assetProfile, topHoldings, fundProfile }) {
  const sectors = {}
  for (const entry of topHoldings?.sectorWeightings ?? []) {
    for (const [sector, weight] of Object.entries(entry)) {
      if (percent(weight)) sectors[sector] = percent(weight)
    }
  }
  return {
    symbol,
    name: tidyName(price?.longName || price?.shortName || symbol),
    type: price?.quoteType ?? null,
    country: assetProfile?.country ?? null,
    sector: assetProfile?.sectorKey ?? assetProfile?.sector ?? null,
    category: fundProfile?.categoryName ?? null,
    sectors,
    holdings: (topHoldings?.holdings ?? []).flatMap((h) =>
      percent(h.holdingPercent)
        ? [{ symbol: h.symbol || null, name: h.holdingName ?? h.symbol, percent: percent(h.holdingPercent) }]
        : []
    ),
  }
}

const toIso = (time) => {
  if (time == null) return null
  const date = typeof time === 'number' ? new Date(time * 1000) : new Date(time)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/**
 * How far back and how finely each range of the detail chart looks. "1d" and
 * "5d" fetch a few extra days so the last sessions are there even after a
 * weekend or a holiday; the client keeps the sessions it needs.
 */
const CHART_RANGES = {
  '1d': { days: 6, interval: '5m', prePost: true, ttl: 60_000 },
  '5d': { days: 12, interval: '15m', prePost: false, ttl: 5 * 60_000 },
  '1mo': { days: 31, interval: '60m', prePost: false, ttl: 15 * 60_000 },
  '6mo': { days: 183, interval: '1d', prePost: false, ttl: 60 * 60_000 },
  ytd: { days: null, interval: '1d', prePost: false, ttl: 60 * 60_000 },
  '1y': { days: 366, interval: '1d', prePost: false, ttl: 60 * 60_000 },
  '5y': { days: 1827, interval: '1wk', prePost: false, ttl: 6 * 3600_000 },
  max: { days: 40000, interval: '1mo', prePost: false, ttl: 6 * 3600_000 },
}

/**
 * The API over a Yahoo client. The client is a parameter so the tests can
 * stand in for Yahoo; `retryDelays` lets them skip the waits.
 */
export function createApi(yahooFinance, { retryDelays = RETRY_DELAYS } = {}) {
  // No CORS: the Vite dev server proxies /api, so the browser only ever makes
  // same-origin requests. Allowing other origins would let any open website
  // use this API.
  const app = express()
  const cache = new Map()

  /**
   * Caches the promise, not its result: identical requests arriving together
   * (a page load asks for the same quote several times) share one Yahoo call.
   * A failure is dropped at once so the next request tries again.
   */
  function cached(key, ttl, fn) {
    const hit = cache.get(key)
    if (hit && Date.now() < hit.expires) return hit.value
    return remember(key, ttl, withRetry(fn, retryDelays))
  }

  function remember(key, ttl, value) {
    if (cache.size >= CACHE_MAX_ENTRIES) sweepCache()
    cache.set(key, { expires: Date.now() + ttl, value })
    value.catch(() => forget(key, value))
    return value
  }

  function forget(key, value) {
    if (cache.get(key)?.value === value) cache.delete(key)
  }

  /** Drops expired entries, then the oldest ones if the cache is still full. */
  function sweepCache() {
    const now = Date.now()
    for (const [key, entry] of cache) {
      if (entry.expires <= now) cache.delete(key)
    }
    for (const key of cache.keys()) {
      if (cache.size < CACHE_MAX_ENTRIES) break
      cache.delete(key)
    }
  }

  /**
   * Quotes by symbol, null for a symbol Yahoo does not know. Asked for
   * together: one call per symbol got whole portfolios turned away by Yahoo's
   * rate limit. `failed` lists the symbols that got no answer at all, which
   * must not be mistaken for unknown ones.
   */
  async function getQuotes(symbols) {
    const wanted = [...new Set(symbols)]
    const missing = wanted.filter((s) => {
      const hit = cache.get(`quote:${s}`)
      return !hit || Date.now() >= hit.expires
    })
    for (let i = 0; i < missing.length; i += QUOTE_BATCH) {
      const batch = missing.slice(i, i + QUOTE_BATCH)
      // Unvalidated: one field Yahoo changes must not cost fifty prices.
      const answer = withRetry(
        () => yahooFinance.quote(batch, { return: 'map' }, { validateResult: false }),
        retryDelays
      )
      for (const s of batch) {
        remember(`quote:${s}`, CACHE_TTL, answer.then((map) => map.get(s) ?? null))
      }
    }

    const settled = await Promise.allSettled(wanted.map((s) => cache.get(`quote:${s}`)?.value))
    const quotes = new Map()
    const failed = []
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled') quotes.set(wanted[i], r.value ?? null)
      else failed.push({ symbol: wanted[i], reason: r.reason })
    })
    return { quotes, failed }
  }

  /** One quote; throws when Yahoo gave no answer. */
  async function getQuote(symbol) {
    const { quotes, failed } = await getQuotes([symbol])
    if (failed.length) throw failed[0].reason
    return quotes.get(symbol)
  }

  /** An answer with holes must not be kept by a cache in front of this server. */
  function partial(res) {
    res.set('Cache-Control', 'no-store')
  }

  function fail(res, what, err) {
    console.error(`Error fetching ${what}:`, err?.message)
    res.status(502).json({ error: err?.message ?? 'Yahoo Finance ne répond pas' })
  }

  /** Prefer a real tradable listing over a mutual-fund mirror, and Euronext
   *  Paris for French ISINs so PEA lines price in EUR. */
  function bestListing(candidates, isin) {
    const score = (q) => {
      let s = 0
      if (q.quoteType === 'EQUITY') s += 3
      if (q.quoteType === 'ETF') s += 3
      if (q.quoteType === 'MUTUALFUND') s -= 2
      if (isin.startsWith('FR') && q.symbol.endsWith('.PA')) s += 4
      if (!isin.startsWith('FR') && !q.symbol.includes('.')) s += 2
      return s
    }
    return [...candidates].sort((a, b) => score(b) - score(a))[0] ?? null
  }

  async function describe(isin, symbol, fallbackName, byName) {
    // The symbol is usable without the extra detail.
    const q = await getQuote(symbol).catch(() => null)
    return {
      isin,
      symbol,
      currency: majorCurrency(q?.currency) ?? null,
      name: tidyName(q?.shortName || q?.longName || fallbackName || symbol),
      ...(byName ? { byName: true } : {}),
    }
  }

  /** Price of a quote in euros, null without a rate. */
  async function priceInEUR(q) {
    const price = inMajorUnit(q.regularMarketPrice, q.currency)
    const currency = majorCurrency(q.currency)
    if (!(price > 0)) return null
    if (currency === 'EUR') return price
    const rate = (await getQuote(`EUR${currency}=X`))?.regularMarketPrice
    return rate > 0 ? price / rate : null
  }

  async function sameSecurity(symbol, known, isin, currency) {
    const reference = await priceInEUR(known)
    if (reference == null) return null
    // Funds of one family share a name and nearly a price: ISIN only for them.
    const queries = [isin, ...(known.quoteType === 'EQUITY' ? spellings(known.longName) : [])]
    const searches = await Promise.all(
      [...new Set(queries.filter(Boolean))].map((query) =>
        cached(`listings:${query}`, 24 * 3600_000, () => searchListings(query, 25))
      )
    )
    const listed = searches.flat().map((q) => q.symbol)
    const symbols = [...new Set([...listed, ...listed.flatMap(germanSiblings)])].filter(
      (s) => s !== symbol && SYMBOL.test(s)
    )
    if (!symbols.length) return null
    const { quotes } = await getQuotes(symbols)

    const traded = (q) => new Date(toIso(q.regularMarketTime) ?? 0).getTime()
    const fits = []
    for (const [s, q] of quotes) {
      if (!q || majorCurrency(q.currency) !== currency) continue
      if (traded(known) - traded(q) > MAX_LISTING_LAG) continue
      const price = await priceInEUR(q)
      if (price == null || Math.abs(price / reference - 1) > MAX_LISTING_GAP) continue
      fits.push({ symbol: s, volume: q.averageDailyVolume3Month ?? 0 })
    }
    return fits.sort((a, b) => b.volume - a.volume)[0]?.symbol ?? null
  }

  async function searchListings(query, quotesCount = 10) {
    const found = await yahooFinance.search(query, { quotesCount }, { validateResult: false })
    return (found.quotes || []).filter((q) => q.symbol && !q.symbol.includes('='))
  }

  /**
   * ISIN → Yahoo symbol. Needed because broker documents identify instruments
   * by ISIN and product name only, and names drift over time (a fund changing
   * issuer keeps its ISIN but not its name). An ISIN Yahoo does not index is
   * looked up by product name when the client gives one; that match is a
   * guess, flagged `byName`, and cached under the name too, so that one
   * caller's name never decides another's symbol.
   */
  app.get('/api/resolve', async (req, res) => {
    try {
      const isins = listParam(req.query.isins, ISIN)
      let names = {}
      try {
        names = typeof req.query.names === 'string' ? JSON.parse(req.query.names) : {}
      } catch {
        names = {}
      }
      if (!isins.length) return res.json([])
      if (tooMany(res, isins)) return

      const lookup = async (isin) => {
        if (ISIN_OVERRIDES[isin]) return describe(isin, ISIN_OVERRIDES[isin])
        const byIsin = bestListing(
          await cached(`search:${isin}`, 24 * 3600_000, () => searchListings(isin)),
          isin
        )
        if (byIsin) return describe(isin, byIsin.symbol, byIsin.shortname || byIsin.longname)

        const cleaned = typeof names?.[isin] === 'string' ? cleanProductName(names[isin]) : ''
        if (!cleaned) return null
        const byName = bestListing(
          await cached(`search:${cleaned}`, 24 * 3600_000, () => searchListings(cleaned)),
          isin
        )
        return byName
          ? describe(isin, byName.symbol, byName.shortname || byName.longname, true)
          : null
      }

      const results = await Promise.allSettled(isins.map(lookup))
      const failures = results.filter((r) => r.status === 'rejected')
      if (failures.length === results.length) throw failures[0].reason
      if (failures.length) partial(res)
      res.json(results.map((r) => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean))
    } catch (err) {
      fail(res, 'ISINs', err)
    }
  })

  /**
   * The same security on an exchange that quotes it in `currency`, when the
   * listing found for an ISIN is in another one: bought in euros in Germany, a
   * receipt also listed in London in dollars would otherwise follow London,
   * which closes hours earlier. Yahoo gives the ISIN of no listing, and a name
   * is shared by several share classes: only a listing priced as the known one
   * is taken. Null rather than a doubt.
   */
  app.get('/api/listing', async (req, res) => {
    try {
      const [symbol] = listParam(req.query.symbol, SYMBOL)
      const [isin] = listParam(req.query.isin, ISIN)
      const [currency] = listParam(req.query.currency, CURRENCY)
      if (!symbol || !currency) return res.status(400).json({ error: 'symbole ou devise manquant' })

      const known = await getQuote(symbol)
      const found = known && (await sameSecurity(symbol, known, isin, currency))
      if (!found) {
        // The two prices may only be apart for the evening: ask again later.
        partial(res)
        return res.json(null)
      }
      res.json(await describe(isin ?? '', found))
    } catch (err) {
      fail(res, 'listing', err)
    }
  })

  /**
   * Coin ticker → Yahoo symbol, keyed as the portfolio names the line
   * (`UNI-EUR`), since several tickers are listed under another name.
   */
  app.get('/api/crypto', async (req, res) => {
    try {
      const tickers = listParam(req.query.tickers, TICKER)
      if (!tickers.length) return res.json([])
      if (tooMany(res, tickers)) return
      const { quotes, failed } = await getQuotes(tickers.flatMap(cryptoCandidates))
      if (failed.length) throw failed[0].reason
      res.json(
        tickers
          .map((ticker) => {
            const found = pickCrypto(ticker, quotes)
            return found && { isin: `${ticker}-EUR`, ...found, name: tidyName(found.name) }
          })
          .filter(Boolean)
      )
    } catch (err) {
      fail(res, 'coins', err)
    }
  })

  /**
   * Livret A rate, from the Caisse des Dépôts open data (it operates the
   * Livret A, so this is the reference source). The rate moves twice a year at
   * most, hence the long cache.
   */
  app.get('/api/livret-a', async (req, res) => {
    try {
      const data = await cached('livretA', 24 * 3600_000, async () => {
        const url =
          'https://opendata.caissedesdepots.fr/api/explore/v2.1/catalog/datasets' +
          '/flux-et-taux-la-ldds-lep/records' +
          '?limit=1&order_by=date%20desc&select=date,tla_tldds_percent'

        const response = await fetch(url, {
          headers: { 'User-Agent': 'portfolio-tracker' },
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const json = await response.json()
        const row = json.results?.[0]
        if (!row?.tla_tldds_percent) throw new Error('taux absent de la réponse')

        return {
          rate: Math.round(row.tla_tldds_percent * 100) / 100,
          since: row.date,
        }
      })

      res.json(data)
    } catch (err) {
      fail(res, 'Livret A rate', err)
    }
  })

  /**
   * Live quotes. A symbol Yahoo does not know is simply absent; an outage is
   * an error, never an empty list, or the app would take it for a portfolio
   * without a single listed line.
   */
  app.get('/api/quotes', async (req, res) => {
    try {
      const symbols = listParam(req.query.symbols, SYMBOL)
      if (!symbols.length) return res.json([])
      if (tooMany(res, symbols)) return

      const { quotes, failed } = await getQuotes(symbols)
      if (failed.length === new Set(symbols).size) throw failed[0].reason
      if (failed.length) partial(res)

      res.json(
        [...quotes].flatMap(([symbol, q]) =>
          q
            ? [
                {
                  symbol,
                  price: inMajorUnit(q.regularMarketPrice, q.currency),
                  currency: majorCurrency(q.currency),
                  change: inMajorUnit(q.regularMarketChange, q.currency),
                  changePercent: q.regularMarketChangePercent,
                  marketCap: q.marketCap,
                  time: toIso(q.regularMarketTime),
                  name: tidyName(q.shortName || q.longName),
                },
              ]
            : []
        )
      )
    } catch (err) {
      fail(res, 'quotes', err)
    }
  })

  app.get('/api/history', async (req, res) => {
    try {
      const { symbol, from } = req.query
      if (typeof symbol !== 'string' || !SYMBOL.test(symbol)) {
        return res.status(400).json({ error: 'symbole invalide' })
      }
      if (from !== undefined && (typeof from !== 'string' || !DATE.test(from))) {
        return res.status(400).json({ error: 'date de début invalide' })
      }

      const period1 = from || '2024-01-01'
      const result = await cached(`chart:${symbol}:${period1}`, 15 * 60_000, () =>
        yahooFinance.chart(symbol, { period1, interval: '1d' })
      )
      res.json(dailyRows(result))
    } catch (err) {
      fail(res, 'history', err)
    }
  })

  /**
   * Units of each currency per 1 EUR, always of the main unit. EUR is always
   * 1, so a portfolio that holds only euro instruments needs no network call.
   */
  app.get('/api/fx', async (req, res) => {
    try {
      const currencies = [...new Set(listParam(req.query.currencies, CURRENCY).map(majorCurrency))]
      if (tooMany(res, currencies)) return
      const rates = { EUR: 1 }

      const wanted = currencies.filter((c) => c !== 'EUR')
      const { quotes, failed } = await getQuotes(wanted.map((c) => `EUR${c}=X`))
      if (wanted.length && failed.length === wanted.length) throw failed[0].reason
      if (failed.length) partial(res)
      for (const c of wanted) {
        const rate = quotes.get(`EUR${c}=X`)?.regularMarketPrice
        if (rate) rates[c] = rate
      }

      res.json(rates)
    } catch (err) {
      fail(res, 'fx rates', err)
    }
  })

  /**
   * What stands behind a listing: a company's country and sector, a fund's
   * sectors and first holdings. One Yahoo call per symbol, so few at a time,
   * and kept for a day: none of it moves faster.
   */
  app.get('/api/profile', async (req, res) => {
    try {
      const symbols = [...new Set(listParam(req.query.symbols, SYMBOL))]
      if (!symbols.length) return res.json([])
      if (symbols.length > MAX_PROFILES_PER_REQUEST) {
        return res
          .status(400)
          .json({ error: `au plus ${MAX_PROFILES_PER_REQUEST} éléments par requête` })
      }
      const settled = await Promise.allSettled(
        symbols.map((symbol) =>
          cached(`profile:${symbol}`, 24 * 3600_000, () =>
            yahooFinance.quoteSummary(
              symbol,
              { modules: ['price', 'assetProfile', 'topHoldings', 'fundProfile'] },
              // One field Yahoo changes must not cost the whole answer.
              { validateResult: false }
            )
          )
        )
      )
      if (settled.every((r) => r.status === 'rejected')) throw settled[0].reason
      if (settled.some((r) => r.status === 'rejected')) partial(res)
      res.json(
        settled.flatMap((r, i) =>
          r.status === 'fulfilled' && r.value ? [describeProfile(symbols[i], r.value)] : []
        )
      )
    } catch (err) {
      fail(res, 'profiles', err)
    }
  })

  /**
   * Detail view of one instrument. Reuses the quote cache of /api/quotes: the
   * same Yahoo quote object carries the day's range, 52-week extremes, P/E and
   * the after-hours price.
   */
  app.get('/api/instrument', async (req, res) => {
    const { symbol } = req.query
    if (typeof symbol !== 'string' || !SYMBOL.test(symbol)) {
      return res.status(400).json({ error: 'symbole invalide' })
    }
    try {
      const q = await getQuote(symbol)
      if (!q) return res.status(404).json({ error: 'symbole inconnu' })
      const price = (value) => inMajorUnit(value, q.currency) ?? null
      res.json({
        symbol,
        name: tidyName(q.longName || q.shortName || symbol),
        exchange: q.fullExchangeName ?? null,
        timezone: q.exchangeTimezoneName ?? 'UTC',
        quoteType: q.quoteType ?? null,
        marketState: q.marketState ?? null,
        currency: majorCurrency(q.currency) ?? 'EUR',
        price: price(q.regularMarketPrice),
        change: price(q.regularMarketChange),
        changePercent: q.regularMarketChangePercent ?? null,
        time: toIso(q.regularMarketTime),
        previousClose: price(q.regularMarketPreviousClose),
        open: price(q.regularMarketOpen),
        dayHigh: price(q.regularMarketDayHigh),
        dayLow: price(q.regularMarketDayLow),
        volume: q.regularMarketVolume ?? null,
        averageVolume: q.averageDailyVolume3Month ?? null,
        marketCap: q.marketCap ?? null,
        trailingPE: q.trailingPE ?? null,
        dividendYield: q.dividendYield ?? null,
        fiftyTwoWeekHigh: price(q.fiftyTwoWeekHigh),
        fiftyTwoWeekLow: price(q.fiftyTwoWeekLow),
        postMarketPrice: price(q.postMarketPrice),
        postMarketChange: price(q.postMarketChange),
        postMarketChangePercent: q.postMarketChangePercent ?? null,
        postMarketTime: toIso(q.postMarketTime),
      })
    } catch (err) {
      fail(res, 'instrument', err)
    }
  })

  app.get('/api/chart', async (req, res) => {
    const { symbol, range } = req.query
    const spec = Object.hasOwn(CHART_RANGES, range ?? '') ? CHART_RANGES[range] : null
    if (typeof symbol !== 'string' || !SYMBOL.test(symbol) || !spec) {
      return res.status(400).json({ error: 'symbole ou période invalide' })
    }
    try {
      const now = new Date()
      const period1 =
        spec.days == null
          ? new Date(Date.UTC(now.getUTCFullYear(), 0, 1))
          : new Date(now.getTime() - spec.days * 86_400_000)
      const result = await cached(`ichart:${symbol}:${range}`, spec.ttl, () =>
        yahooFinance.chart(symbol, {
          period1,
          interval: spec.interval,
          includePrePost: spec.prePost,
        })
      )
      const meta = result.meta ?? {}
      const regular = meta.currentTradingPeriod?.regular
      const post = meta.currentTradingPeriod?.post
      res.json({
        timezone: meta.exchangeTimezoneName ?? 'UTC',
        instrumentType: meta.instrumentType ?? null,
        gmtoffset: meta.gmtoffset ?? 0,
        regularStart: regular?.start ?? null,
        regularEnd: regular?.end ?? null,
        postEnd: post?.end ?? null,
        points: (result.quotes || [])
          .filter((q) => q.close != null)
          .map((q) => ({ t: new Date(q.date).getTime(), close: inMajorUnit(q.close, meta.currency) })),
      })
    } catch (err) {
      fail(res, 'chart', err)
    }
  })

  /** Lets a second launch of the packaged app recognise an instance already running. */
  app.get('/api/health', (req, res) => {
    res.json({ app: 'portfolio-tracker' })
  })

  return app
}

export const app = createApi(
  new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] })
)
