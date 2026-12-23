/**
 * Yahoo quotes some markets in a hundredth of the currency, under a code of
 * its own: London in pence (GBp), Johannesburg in cents (ZAc), Tel Aviv in
 * agorot (ILA). Everything leaves this server in the main unit, so nobody
 * downstream can read 126 pence as 126 pounds.
 */
const MINOR_UNITS = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ZAX: 'ZAR', ILA: 'ILS' }

export const isMinorUnit = (currency) => Object.hasOwn(MINOR_UNITS, currency ?? '')

/** GBp → GBP; any other code unchanged. */
export const majorCurrency = (currency) =>
  isMinorUnit(currency) ? MINOR_UNITS[currency] : currency

/** Turns a price given in `currency` into its main unit; null stays null. */
export const inMajorUnit = (price, currency) =>
  // Twelve digits: enough for any price, short of floating-point dust.
  typeof price === 'number' && isMinorUnit(currency)
    ? Number((price / 100).toPrecision(12))
    : price
