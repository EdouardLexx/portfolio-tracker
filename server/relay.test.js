import express from 'express'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createRelay, RATE_LIMIT } from '../api/index.js'

const HOME = 'https://edouardlexx.github.io'
let server, get
beforeAll(async () => {
  const api = express()
  api.get('/api/history', (req, res) => (req.query.bad ? res.status(502).json({}) : res.json([])))
  api.get('/api/quotes', (req, res) => res.json([]))
  server = createRelay(api).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  get = (path, headers = {}) =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers })
})
afterAll(() => server.close())

it('refuses another website', async () => {
  expect((await get('/api/quotes', { origin: 'https://example.com' })).status).toBe(403)
})

it('lets the app read an answer first cached for someone else', async () => {
  expect((await get('/api/history')).headers.get('access-control-allow-origin')).toBe(HOME)
})

it('shares public histories, never a portfolio’s own list nor an error', async () => {
  const cache = async (path) => (await get(path, { origin: HOME })).headers.get('cache-control')
  expect(await cache('/api/history')).toContain('s-maxage=900')
  expect(await cache('/api/history?bad=1')).toBe('no-store')
  expect(await cache('/api/quotes')).toBe('no-store')
})

it('slows down one address without touching the others', async () => {
  const from = (ip) => get('/api/quotes', { 'x-forwarded-for': ip }).then((r) => r.status)
  for (let i = 0; i < RATE_LIMIT; i++) await from('192.0.2.1')
  expect(await from('192.0.2.1')).toBe(429)
  expect(await from('192.0.2.2')).toBe(200)
})
