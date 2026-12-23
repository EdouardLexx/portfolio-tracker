import type { Transaction } from '../types'

export const isSale = (tx: Transaction) => tx.quantity < 0

/** Quantities below this are rounding left over by fractional sales. */
export const DUST = 1e-9

export const stampOf = (tx: Transaction) => `${tx.date} ${tx.time}`

/**
 * Oldest first. Stored lists run newest first, as the brokers' exports do, so
 * lines sharing the same instant (DEGIRO stops at the minute) are taken from
 * the end of the list.
 */
export function chronological(txs: Transaction[]): Transaction[] {
  return txs
    .map((tx, index) => ({ tx, index, stamp: stampOf(tx) }))
    .sort((a, b) => a.stamp.localeCompare(b.stamp) || b.index - a.index)
    .map(({ tx }) => tx)
}
