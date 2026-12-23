import type { AccountKind } from '../types'

export type AssetClass = 'savings' | 'gold' | 'stocks' | 'crypto'

/**
 * The four kinds of wealth, in the order they are always drawn. Each has one
 * colour in the whole app (`--color-stocks`…), checked for colour-blind
 * readers in this very order, in both themes.
 */
export const ASSET_CLASSES: { id: AssetClass; label: string; accounts: AccountKind[] }[] = [
  {
    id: 'stocks',
    label: 'Actions et fonds',
    accounts: ['pea', 'degiro', 'traderepublic', 'boursorama'],
  },
  { id: 'gold', label: 'Or', accounts: ['gold'] },
  { id: 'crypto', label: 'Crypto', accounts: ['ledger'] },
  { id: 'savings', label: 'Épargne', accounts: ['savings', 'cash'] },
]

export function classOf(account: AccountKind): AssetClass {
  return ASSET_CLASSES.find((c) => c.accounts.includes(account))?.id ?? 'stocks'
}

/** CSS colour of a class, for SVG attributes and inline styles. */
export const classColor = (id: AssetClass) => `var(--color-${id})`
