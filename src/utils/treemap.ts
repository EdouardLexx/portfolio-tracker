export interface Tile<T> {
  item: T
  x: number
  y: number
  width: number
  height: number
}

/**
 * Squarified treemap: areas in proportion to `value`, each as close to a
 * square as the row allows, since thin strips can be neither read nor tapped.
 * `items` come largest first.
 */
export function treemap<T extends { value: number }>(
  items: T[],
  width: number,
  height: number
): Tile<T>[] {
  const total = items.reduce((s, i) => s + i.value, 0)
  if (!(total > 0) || width <= 0 || height <= 0) return []
  const scale = (width * height) / total
  const tiles: Tile<T>[] = []
  let [x, y, w, h] = [0, 0, width, height]
  let rest = items.filter((i) => i.value > 0)

  while (rest.length) {
    const side = Math.min(w, h)
    // Worst shape in a row of `n` tiles laid along the short side.
    const worst = (n: number) => {
      const areas = rest.slice(0, n).map((i) => i.value * scale)
      const thickness = areas.reduce((s, a) => s + a, 0) / side
      return Math.max(
        ...areas.map((a) => Math.max(thickness ** 2 / a, a / thickness ** 2))
      )
    }
    let n = 1
    while (n < rest.length && worst(n + 1) <= worst(n)) n++

    const row = rest.slice(0, n)
    const thickness = (row.reduce((s, i) => s + i.value, 0) * scale) / side
    let along = 0
    for (const item of row) {
      const length = (item.value * scale) / thickness
      tiles.push(
        w >= h
          ? { item, x, y: y + along, width: thickness, height: length }
          : { item, x: x + along, y, width: length, height: thickness }
      )
      along += length
    }
    if (w >= h) [x, w] = [x + thickness, w - thickness]
    else [y, h] = [y + thickness, h - thickness]
    rest = rest.slice(n)
  }
  return tiles
}
