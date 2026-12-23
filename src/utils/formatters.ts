/**
 * Discreet mode hides what reveals the size of the portfolio: euro amounts and
 * held quantities. Percentages and unit prices stay, since they say nothing
 * about how much is owned. A module flag rather than a React context because
 * every amount already goes through this file; `useDiscreet` sets it before
 * App re-renders, which repaints every page.
 */
let discreet = false
const MASK = '•••'

export function setDiscreet(on: boolean): void {
  discreet = on
}

export function isDiscreet(): boolean {
  return discreet
}

/**
 * For a field holding a stored amount: discreet mode shows dots in its place,
 * and it can still be typed in.
 */
export function hiddenInput(): string {
  return discreet ? '[-webkit-text-security:disc]' : ''
}

export function formatEUR(value: number): string {
  if (discreet) return `${MASK} €`
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

/** Whole euros, where cents would claim a precision the figure does not have. */
export function formatRoundEUR(value: number): string {
  // `+ 0`: a few cents below zero would otherwise read "-0 €".
  return `${discreet ? MASK : formatNumber(Math.round(value) + 0, 0)} €`
}

const sign = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '')

/** A gain or a loss: the sign is always there, colour alone would not do. */
export function formatSignedEUR(value: number): string {
  // Half a cent either way is written zero, and zero has no sign.
  const cents = Math.round(value * 100) / 100
  return `${discreet ? '' : sign(cents)}${formatEUR(Math.abs(cents))}`
}

export function formatSignedRoundEUR(value: number): string {
  const euros = Math.round(value)
  return `${discreet ? '' : sign(euros)}${formatRoundEUR(Math.abs(euros))}`
}

export function formatSignedPercent(value: number, decimals = 2): string {
  const rounded = Number(value.toFixed(decimals))
  return `${sign(rounded)}${formatNumber(Math.abs(rounded), decimals)} %`
}

/**
 * Share counts are whole numbers; crypto holdings are not. Show just enough
 * decimals to keep a fraction of a coin meaningful.
 */
export function formatQuantity(value: number): string {
  if (discreet) return MASK
  if (Number.isInteger(value)) return String(value)
  const decimals = Math.abs(value) < 1 ? 8 : 4
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** Formats in any currency the broker reports (USD, JPY, GBp, …). */
export function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `${value.toFixed(2)} ${currency}`
  }
}

export function formatNumber(value: number, decimals = 2): string {
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** A plain number that measures a holding (grams owned, sums paid in). */
export function formatHolding(value: number, decimals = 2): string {
  return discreet ? MASK : formatNumber(value, decimals)
}

/** Market figures (capitalisation, volume): 29,24 Md, 4,57 M. Never masked. */
export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value)
}

export function formatCompactEUR(value: number): string {
  if (discreet) return `${MASK} €`
  const fr = (n: number, decimals: number) =>
    new Intl.NumberFormat('fr-FR', { maximumFractionDigits: decimals }).format(n)

  if (Math.abs(value) >= 1e6) return `${fr(value / 1e6, 2)} M €`
  if (Math.abs(value) >= 1e3) return `${fr(value / 1e3, 1)} k €`
  return formatRoundEUR(value)
}
