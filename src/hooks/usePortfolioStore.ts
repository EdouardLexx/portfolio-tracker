import { useCallback, useEffect, useState } from 'react'
import type { ImportRecord, Loan, Transaction } from '../types'
import { migrateOrphanBalance, type SavingsBalance } from '../parsers/savingsManual'
import { sortTransactionsDesc } from '../parsers/shared'
import type { BackupData } from '../utils/backup'
import type { SymbolMap } from '../utils/symbols'
import {
  clearSavings,
  loadPortfolio,
  onPortfolioChange,
  saveImports,
  saveLoans,
  saveSavings,
  saveSymbols,
  saveTransactions,
} from '../utils/store'

/**
 * A Livret A balance typed before any movement becomes its opening movement
 * (see `migrateOrphanBalance`); the mount effect then persists that migration.
 */
function readStoredPortfolio(): { data: BackupData; migrated: boolean } {
  const data = loadPortfolio()
  const transactions = migrateOrphanBalance(data.transactions, data.savings)
  return transactions
    ? {
        data: { ...data, transactions: sortTransactionsDesc(transactions), savings: null },
        migrated: true,
      }
    : { data, migrated: false }
}

/**
 * The portfolio, in the browser's storage and on screen. Every change goes
 * through `commit…`, which starts from what is stored at that very moment:
 * another tab may have written since, or the user during a slow import, and
 * starting from what is on screen would silently undo it. The other tabs
 * follow through the browser's `storage` event.
 */
export function usePortfolioStore() {
  const [boot] = useState(readStoredPortfolio)
  const [data, setData] = useState<BackupData>(boot.data)

  useEffect(() => {
    if (boot.migrated && saveTransactions(boot.data.transactions)) clearSavings()
    return onPortfolioChange(() => setData(loadPortfolio()))
  }, [boot])

  /** Null when the browser refused to store the change: nothing then moves. */
  const commitTransactions = useCallback(
    (update: (stored: Transaction[]) => Transaction[]): Transaction[] | null => {
      const transactions = update(loadPortfolio().transactions)
      if (!saveTransactions(transactions)) return null
      setData((d) => ({ ...d, transactions }))
      return transactions
    },
    []
  )

  const commitImports = useCallback((records: ImportRecord[]) => {
    const imports = [...records, ...loadPortfolio().imports]
    if (saveImports(imports)) setData((d) => ({ ...d, imports }))
  }, [])

  const commitSymbols = useCallback((update: (stored: SymbolMap) => SymbolMap): SymbolMap => {
    const symbols = update(loadPortfolio().symbols)
    saveSymbols(symbols)
    setData((d) => ({ ...d, symbols }))
    return symbols
  }, [])

  const commitLoans = useCallback((update: (stored: Loan[]) => Loan[]): boolean => {
    const loans = update(loadPortfolio().loans)
    if (!saveLoans(loans)) return false
    setData((d) => ({ ...d, loans }))
    return true
  }, [])

  const commitSavings = useCallback((savings: SavingsBalance | null) => {
    if (savings && !saveSavings(savings)) return
    if (!savings) clearSavings()
    setData((d) => ({ ...d, savings }))
  }, [])

  /**
   * Replaces the whole portfolio (restored file, Drive sync). The screen only
   * changes once every part was written to storage.
   */
  const replaceAll = useCallback((next: BackupData): boolean => {
    let written =
      saveTransactions(next.transactions) &&
      saveImports(next.imports) &&
      saveSymbols(next.symbols) &&
      saveLoans(next.loans)
    if (written && next.savings) written = saveSavings(next.savings)
    else if (written) clearSavings()
    if (written) setData(next)
    return written
  }, [])

  return {
    data,
    commitTransactions,
    commitImports,
    commitSymbols,
    commitLoans,
    commitSavings,
    replaceAll,
  }
}
