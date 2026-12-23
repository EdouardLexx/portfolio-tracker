import type { AccountKind } from '../types'

export type AssetClass = 'savings' | 'gold' | 'stocks' | 'crypto'

/**
 * The four kinds of wealth, steadiest first: it is the order of the layers on
 * the home chart. Each has one colour in the whole app (`--color-savings`…),
 * checked for colour-blind readers in this very order, in both themes.
 */
export const ASSET_CLASSES: { id: AssetClass; label: string; accounts: AccountKind[] }[] = [
  { id: 'savings', label: 'Épargne', accounts: ['savings', 'cash'] },
  { id: 'gold', label: 'Or', accounts: ['gold'] },
  {
    id: 'stocks',
    label: 'Actions et fonds',
    accounts: ['pea', 'degiro', 'traderepublic', 'boursorama'],
  },
  { id: 'crypto', label: 'Crypto', accounts: ['ledger'] },
]

export function classOf(account: AccountKind): AssetClass {
  return ASSET_CLASSES.find((c) => c.accounts.includes(account))?.id ?? 'stocks'
}

/** CSS colour of a class, for SVG attributes and inline styles. */
export const classColor = (id: AssetClass) => `var(--color-${id})`
