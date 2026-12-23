export type Pt = readonly [x: number, y: number]

/**
 * A curve through every point that never overshoots them (monotone cubic,
 * Fritsch and Carlson): smooth to the eye, without inventing a high or a low
 * the figures never reached.
 */
export function smoothPath(points: Pt[]): string {
  const n = points.length
  if (!n) return ''
  const at = (v: number) => v.toFixed(2)
  if (n < 3) return `M${points.map(([x, y]) => `${at(x)},${at(y)}`).join('L')}`

  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    slope.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0] || 1))
  }
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0]
    if (i === n - 1) return slope[n - 2]
    const [a, b] = [slope[i - 1], slope[i]]
    // Flat at a turning point; elsewhere the harmonic mean keeps it in bounds.
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })

  let path = `M${at(points[0][0])},${at(points[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i]
    const [x1, y1] = points[i + 1]
    const third = (x1 - x0) / 3
    path += `C${at(x0 + third)},${at(y0 + tangent[i] * third)} ${at(x1 - third)},${at(
      y1 - tangent[i + 1] * third
    )} ${at(x1)},${at(y1)}`
  }
  return path
}
