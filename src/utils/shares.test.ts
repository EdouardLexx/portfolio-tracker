import { describe, expect, it } from 'vitest'
import type { Position } from '../types'
import { NAMED_SHARES, shareColors, sharesOf, slicesOf } from './shares'

const line = (key: string, currentValueEUR: number) =>
  ({ key, name: key, currentValueEUR }) as Position

describe('shares', () => {
  it('adds up to a hundred, largest first, unpriced lines left out', () => {
    const lines = [line('a', 25), line('b', 75), line('c', 0)]
    const shares = sharesOf(lines, shareColors(lines))
    expect(shares.map((s) => [s.position.key, s.percent])).toEqual([['b', 75], ['a', 25]])
  })

  it('keeps the colour of a line when others are filtered out', () => {
    const lines = [line('a', 50), line('b', 30), line('c', 20)]
    const colors = shareColors(lines)
    const [whole] = sharesOf(lines, colors).filter((s) => s.position.key === 'c')
    const [alone] = sharesOf([lines[2]], colors)
    expect(alone.color).toBe(whole.color)
    expect(alone.percent).toBe(100)
  })

  it('groups the smallest lines into one slice', () => {
    const lines = Array.from({ length: NAMED_SHARES + 3 }, (_, i) => line(`l${i}`, 100 - i))
    const slices = slicesOf(sharesOf(lines, shareColors(lines)))
    expect(slices).toHaveLength(NAMED_SHARES + 1)
    expect(slices[NAMED_SHARES]).toMatchObject({ id: 'others', label: '3 autres' })
    expect(slices.reduce((s, x) => s + x.percent, 0)).toBeCloseTo(100)
  })
})
