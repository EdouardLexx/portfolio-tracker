import type { Position } from '../types'

/** Slices with a colour of their own (`--color-share-1`…); the rest is grouped. */
export const NAMED_SHARES = 7

export interface Share {
  position: Position
  /** Part of everything counted, in percent. */
  percent: number
  color: string
}

const OTHERS_COLOR = 'var(--color-share-others)'

/**
 * Colour of every line, given out by size over the whole portfolio: filtering
 * on an account then never repaints what stays on screen.
 */
export function shareColors(all: Position[]): Map<string, string> {
  return new Map(
    all
      .filter((p) => p.currentValueEUR > 0)
      .sort((a, b) => b.currentValueEUR - a.currentValueEUR)
      .map((p, i) => [p.key, i < NAMED_SHARES ? `var(--color-share-${i + 1})` : OTHERS_COLOR])
  )
}

/** What each line weighs among these, largest first. Unpriced lines weigh nothing. */
export function sharesOf(positions: Position[], colors: Map<string, string>): Share[] {
  const priced = positions.filter((p) => p.currentValueEUR > 0)
  const total = priced.reduce((s, p) => s + p.currentValueEUR, 0)
  return priced
    .sort((a, b) => b.currentValueEUR - a.currentValueEUR)
    .map((position) => ({
      position,
      percent: (position.currentValueEUR / total) * 100,
      color: colors.get(position.key) ?? OTHERS_COLOR,
    }))
}

export interface Slice {
  id: string
  label: string
  value: number
  percent: number
  color: string
}

/** Slices of the ring: lines sharing the grey of the small ones become one. */
export function slicesOf(shares: Share[]): Slice[] {
  const named = shares.filter((s) => s.color !== OTHERS_COLOR)
  const others = shares.filter((s) => s.color === OTHERS_COLOR)
  const slices = named.map(({ position, percent, color }) => ({
    id: position.key,
    label: position.name,
    value: position.currentValueEUR,
    percent,
    color,
  }))
  if (others.length === 1) {
    const [{ position, percent, color }] = others
    slices.push({
      id: position.key,
      label: position.name,
      value: position.currentValueEUR,
      percent,
      color,
    })
  } else if (others.length) {
    slices.push({
      id: 'others',
      label: `${others.length} autres`,
      value: others.reduce((s, o) => s + o.position.currentValueEUR, 0),
      percent: others.reduce((s, o) => s + o.percent, 0),
      color: OTHERS_COLOR,
    })
  }
  return slices
}
