import type {
  StockQuote,
  HistoricalPrice,
  SymbolInfo,
  ChartRange,
  FundProfile,
  InstrumentChart,
  InstrumentInfo,
} from '../types'

/**
 * The local server by default. The online version (GitHub Pages) has no
 * server of its own: its build points this at the quotes relay.
 */
const BASE: string = import.meta.env.VITE_API_BASE ?? '/api'
const ONLINE = BASE !== '/api'

const SERVER_DOWN = ONLINE
  ? 'Relais des cours injoignable : vérifie ta connexion internet, puis recharge la page.'
  : "Serveur local injoignable : l'application a été fermée ou arrêtée. Relance-la, puis recharge la page."

/**
 * GET on the API. A rejected fetch (not an HTTP error) means the server
 * itself is gone, which the browser reports in English and in jargon
 * ("NetworkError when attempting to fetch resource", "Failed to fetch").
 */
async function getJson<T>(path: string, params: Record<string, string>, failure: string): Promise<T> {
  const query = new URLSearchParams(params).toString()
  let res: Response
  try {
    res = await fetch(`${BASE}/${path}${query ? `?${query}` : ''}`)
  } catch {
    throw new Error(SERVER_DOWN)
  }
  if (res.status === 429) {
    throw new Error('Trop de demandes de cours en peu de temps : réessaie dans quelques minutes.')
  }
  if (!res.ok) throw new Error(`${failure} pour le moment (Yahoo Finance ne répond pas).`)
  return res.json()
}

/** The server takes at most a hundred items per request. */
const CHUNK = 50
/** Each profile costs the server a call of its own. */
const PROFILE_CHUNK = 12

async function inChunks<T>(
  items: string[],
  fetchSome: (some: string[]) => Promise<T>,
  size = CHUNK
): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return Promise.all(chunks.map(fetchSome))
}

/** `names` are only needed, and only sent, for what the ISIN cannot find. */
export async function resolveIsins(
  isins: string[],
  names: Record<string, string> = {}
): Promise<SymbolInfo[]> {
  const found = await inChunks(isins, (some) => {
    const known = some.filter((isin) => names[isin]).map((isin) => [isin, names[isin]])
    return getJson<SymbolInfo[]>(
      'resolve',
      {
        isins: some.join(','),
        ...(known.length ? { names: JSON.stringify(Object.fromEntries(known)) } : {}),
      },
      'Résolution des ISIN impossible'
    )
  })
  return found.flat()
}

/** The same security quoted in `currency`; null when none is sure enough. */
export function fetchListing(
  isin: string,
  symbol: string,
  currency: string
): Promise<SymbolInfo | null> {
  return getJson('listing', { isin, symbol, currency }, `Autre cotation introuvable pour ${symbol}`)
}

/** Coin tickers to their Yahoo listing; the answer is keyed `UNI-EUR`. */
export async function resolveCoins(tickers: string[]): Promise<SymbolInfo[]> {
  const found = await inChunks(tickers, (some) =>
    getJson<SymbolInfo[]>(
      'crypto',
      { tickers: some.join(',') },
      'Recherche des cryptos impossible'
    )
  )
  return found.flat()
}

export function fetchInstrument(symbol: string): Promise<InstrumentInfo> {
  return getJson('instrument', { symbol }, `Cours indisponible pour ${symbol}`)
}

export function fetchChart(symbol: string, range: ChartRange): Promise<InstrumentChart> {
  return getJson('chart', { symbol, range }, `Graphique indisponible pour ${symbol}`)
}

export async function fetchQuotes(symbols: string[]): Promise<StockQuote[]> {
  const found = await inChunks(symbols, (some) =>
    getJson<StockQuote[]>(
      'quotes',
      { symbols: some.join(',') },
      'Récupération des cours impossible'
    )
  )
  return found.flat()
}

export async function fetchProfiles(symbols: string[]): Promise<FundProfile[]> {
  const found = await inChunks(
    symbols,
    (some) =>
      getJson<FundProfile[]>(
        'profile',
        { symbols: some.join(',') },
        'Composition des fonds indisponible'
      ),
    PROFILE_CHUNK
  )
  return found.flat()
}

export function fetchHistory(symbol: string, from?: string): Promise<HistoricalPrice[]> {
  return getJson(
    'history',
    from ? { symbol, from } : { symbol },
    `Historique indisponible pour ${symbol}`
  )
}

export function fetchFxRates(currencies: string[]): Promise<Record<string, number>> {
  return getJson(
    'fx',
    { currencies: currencies.join(',') },
    'Récupération des taux de change impossible'
  )
}

export function fetchLivretARate(): Promise<{ rate: number; since: string }> {
  return getJson('livret-a', {}, 'Taux du Livret A indisponible')
}
