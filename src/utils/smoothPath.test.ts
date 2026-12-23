import { expect, it } from 'vitest'
import { smoothPath, type Pt } from './smoothPath'

it('goes through every point and never beyond them', () => {
  const points: Pt[] = [[0, 10], [10, 10], [20, 90], [30, 90], [40, 20]]
  const path = smoothPath(points)
  for (const [x, y] of points) expect(path).toContain(`${x.toFixed(2)},${y.toFixed(2)}`)
  const ys = [...path.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]))
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(10)
  expect(Math.max(...ys)).toBeLessThanOrEqual(90)
})

it('draws one or two points without fuss', () => {
  expect(smoothPath([])).toBe('')
  expect(smoothPath([[0, 1], [5, 2]])).toBe('M0.00,1.00L5.00,2.00')
})
