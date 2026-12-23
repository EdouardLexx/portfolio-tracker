/** Further than this, a date would be a guess dressed up as a plan. */
const MAX_YEARS = 50

/**
 * Years until `target` at the current pace: the same yearly payments and
 * return as the projection. Null when that pace never gets there.
 */
export function yearsToReach(
  current: number,
  perYear: number,
  annualReturn: number,
  target: number
): number | null {
  if (current >= target) return 0
  const monthly = Math.pow(1 + annualReturn, 1 / 12) - 1
  let value = current
  for (let month = 1; month <= MAX_YEARS * 12; month++) {
    value = value * (1 + monthly) + perYear / 12
    if (value >= target) return month / 12
  }
  return null
}

/** Yearly payments that reach `target` in `years`, at this return. */
export function paymentToReach(
  current: number,
  annualReturn: number,
  target: number,
  years: number
): number {
  const monthly = Math.pow(1 + annualReturn, 1 / 12) - 1
  const months = years * 12
  const growth = Math.pow(1 + monthly, months)
  const missing = target - current * growth
  const factor = Math.abs(monthly) < 1e-9 ? months : (growth - 1) / monthly
  return Math.max(0, (missing / factor) * 12)
}

/** « mars 2033 », for a goal some years away. */
export function monthIn(years: number): string {
  const date = new Date()
  // From the first: the 31st plus a month would skip one.
  date.setDate(1)
  date.setMonth(date.getMonth() + Math.ceil(years * 12))
  return date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
}
