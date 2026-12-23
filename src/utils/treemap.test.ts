import { expect, it } from 'vitest'
import { treemap } from './treemap'

it('fills the frame with areas in proportion', () => {
  const tiles = treemap([6, 6, 4, 3, 2, 2, 1].map((value) => ({ value })), 600, 400)
  for (const t of tiles) {
    expect(t.width * t.height).toBeCloseTo((t.item.value / 24) * 240000)
    expect(t.x + t.width).toBeLessThanOrEqual(600.001)
    expect(t.y + t.height).toBeLessThanOrEqual(400.001)
    expect(Math.max(t.width / t.height, t.height / t.width)).toBeLessThan(3)
  }
})

it('has nothing to draw without a value', () => {
  expect(treemap([], 600, 400)).toEqual([])
  expect(treemap([{ value: 0 }], 600, 400)).toEqual([])
})
