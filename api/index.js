// Vercel entry point of the quotes relay used by the online version (GitHub
// Pages). The same routes as the local server, with three additions: the page
// lives on another origin, so that origin, and only it, may call the relay;
// answers shared by everyone are kept by Vercel's cache; and one address
// cannot use up the Yahoo quota of all the others.
import express from 'express'
import { app } from '../server/api.js'

const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS ?? 'https://edouardlexx.github.io')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
)

/** Seconds a shared answer is kept: only routes about one public listing. */
const SHARED_CACHE = {
  '/api/history': 900,
  '/api/chart': 60,
  '/api/instrument': 60,
  '/api/livret-a': 86_400,
  '/api/profile': 86_400,
  '/api/listing': 86_400,
}

/** A page load asks for some fifty answers: this leaves room for many. */
export const RATE_LIMIT = 600
const RATE_WINDOW = 5 * 60_000
const MAX_CALLERS = 10_000

/**
 * Requests per address over the window. In memory, so each instance of the
 * function counts on its own: a brake on abuse, not an exact quota.
 */
function rateLimiter() {
  const callers = new Map()
  return (address) => {
    const now = Date.now()
    let entry = callers.get(address)
    if (!entry || now >= entry.until) {
      if (callers.size >= MAX_CALLERS) callers.clear()
      entry = { count: 0, until: now + RATE_WINDOW }
      callers.set(address, entry)
    }
    entry.count++
    return entry.count <= RATE_LIMIT
  }
}

export function createRelay(api) {
  const relay = express()
  const allow = rateLimiter()

  relay.use((req, res, next) => {
    const origin = req.headers.origin
    // Browsers always send Origin across sites: another website is refused
    // here, before any call to Yahoo is made on its behalf.
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return res.status(403).json({ error: 'origine non autorisée' })
    }
    // Sent even without an Origin: a cached answer is served to everyone, and
    // without this header the app's own page could not read it.
    res.set('Access-Control-Allow-Origin', origin ?? [...ALLOWED_ORIGINS][0])
    res.set('Vary', 'Origin')
    if (req.method === 'OPTIONS') return res.sendStatus(204)

    // Set by Vercel itself, which overwrites whatever the caller sent.
    const address = String(req.headers['x-forwarded-for'] ?? 'unknown').split(',')[0].trim()
    if (!allow(address)) {
      res.set('Retry-After', String(RATE_WINDOW / 1000))
      return res.status(429).json({ error: 'trop de requêtes, réessaie dans quelques minutes' })
    }

    const seconds = SHARED_CACHE[req.path]
    res.set('Cache-Control', seconds ? `public, max-age=0, s-maxage=${seconds}` : 'no-store')
    // Only a good answer is worth keeping.
    const status = res.status.bind(res)
    res.status = (code) => {
      if (code >= 400) res.set('Cache-Control', 'no-store')
      return status(code)
    }
    next()
  })

  relay.use(api)
  return relay
}

export default createRelay(app)
