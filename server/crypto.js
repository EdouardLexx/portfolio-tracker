/**
 * Yahoo lists a coin under its ticker (BTC-EUR), except when an older coin
 * already took it: the newcomer then gets a number (Uniswap is UNI7083-EUR),
 * and the bare ticker is another coin or nothing at all. The expected name is
 * checked before a listing is trusted, so a wrong number yields no price
 * rather than the price of something else.
 */
const RENUMBERED = {
  APT: { id: 21794, name: /aptos/i },
  ARB: { id: 11841, name: /arbitrum/i },
  COMP: { id: 5692, name: /compound/i },
  GRT: { id: 6719, name: /the graph/i },
  IMX: { id: 10603, name: /immutable/i },
  PEPE: { id: 24478, name: /pepe/i },
  POL: { id: 28321, name: /polygon|pol/i },
  STX: { id: 4847, name: /stacks/i },
  SUI: { id: 20947, name: /sui/i },
  TAO: { id: 22974, name: /bittensor/i },
  TON: { id: 11419, name: /toncoin/i },
  UNI: { id: 7083, name: /uniswap/i },
}

/** Listings to try for a ticker, best first. */
export function cryptoCandidates(ticker) {
  const known = RENUMBERED[ticker]
  return known
    ? [`${ticker}${known.id}-EUR`, `${ticker}${known.id}-USD`]
    : [`${ticker}-EUR`]
}

/** The first candidate Yahoo really quotes, under the name expected of it. */
export function pickCrypto(ticker, quotes) {
  const expected = RENUMBERED[ticker]?.name
  for (const symbol of cryptoCandidates(ticker)) {
    const q = quotes.get(symbol)
    if (!q?.regularMarketPrice) continue
    if (expected && !expected.test(`${q.shortName ?? ''} ${q.longName ?? ''}`)) continue
    return { symbol, currency: q.currency ?? 'EUR', name: q.shortName || q.longName || ticker }
  }
  return null
}
