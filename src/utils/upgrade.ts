import type { SymbolInfo, Transaction } from '../types'

/**
 * Lines stored by older versions, brought to today's model. Applied wherever
 * stored lines are read (browser, backup file, Drive copy), so that every
 * part of the app only ever sees the current form.
 *
 * Boursorama notices of an ordinary securities account used to be filed under
 * DEGIRO, for want of an account of their own. DEGIRO never comes as a PDF.
 */
export function upgradeTransactions(txs: Transaction[]): Transaction[] {
  const misfiled = (tx: Transaction) => tx.account === 'degiro' && /\.pdf$/i.test(tx.source)
  if (!txs.some(misfiled)) return txs
  return txs.map((tx) =>
    misfiled(tx)
      ? { ...tx, account: 'boursorama', id: tx.id.replace(/^degiro\|/, 'boursorama|') }
      : tx
  )
}

/** Codes Yahoo uses for a hundredth of a currency; the server now converts. */
const MAIN_UNIT: Record<string, string> = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ZAX: 'ZAR', ILA: 'ILS' }

/** Listings remembered in pence: their prices now arrive in pounds. */
export function upgradeSymbols(symbols: Record<string, SymbolInfo>): Record<string, SymbolInfo> {
  return Object.fromEntries(
    Object.entries(symbols).map(([key, info]) => {
      const main = info.currency ? MAIN_UNIT[info.currency] : undefined
      return [key, main ? { ...info, currency: main } : info]
    })
  )
}
