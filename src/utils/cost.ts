import type { Transaction } from '../types'
import { isSale } from './order'

/**
 * What a line really cost, or brought in for a sale (negative): fees included,
 * for every broker. DEGIRO is the only source whose buys are stored before
 * fees (its « Montant EUR » column). They are added here rather than at
 * import, because the stored amount is part of the line's identity: changing
 * it would make every known line look new at the next import.
 */
export function costOf(tx: Transaction): number {
  return tx.account === 'degiro' && !isSale(tx) ? tx.amountEUR + tx.feesEUR : tx.amountEUR
}
