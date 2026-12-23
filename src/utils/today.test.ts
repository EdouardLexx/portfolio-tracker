import { describe, expect, it } from 'vitest'
import { quote, symbols, tx } from '../test/factory'
import { buildPositions } from './calculations'
import { dayMoves } from './today'

const now = new Date(2025, 5, 12, 18)
const at = (day: number) => new Date(2025, 5, day, 16).toISOString()
const run = (lines: ReturnType<typeof tx>[], over: object) => {
  const quotes = [quote(110, { changePercent: 10, ...over })]
  return dayMoves(buildPositions(lines, symbols(), quotes, { EUR: 1 }), quotes, lines, now)
}

describe('dayMoves', () => {
  it('gives the euros a line gained since the previous close', () => {
    const day = run([tx({ quantity: 3, amountEUR: 200 })], { time: at(12) })!
    expect(day.isToday).toBe(true)
    expect(day.totalEUR).toBeCloseTo(30)
    expect(day.percent).toBeCloseTo(10)
  })

  it('counts a share bought today from its price paid', () => {
    const lines = [
      tx({ quantity: 1, amountEUR: 50 }),
      tx({ quantity: 1, amountEUR: 108, date: '2025-06-12' }),
    ]
    expect(run(lines, { time: at(12) })!.totalEUR).toBeCloseTo(10 + 2)
  })

  it('says when the figures are those of an earlier session', () => {
    expect(run([tx()], { time: at(11) })!.isToday).toBe(false)
    expect(run([tx()], {})!.isToday).toBe(false)
  })

  it('has nothing to say without a quoted line', () => {
    expect(dayMoves([], [], [], now)).toBeNull()
  })
})
