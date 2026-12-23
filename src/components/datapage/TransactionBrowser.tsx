import { useCallback, useMemo, useState } from 'react'
import type { SymbolInfo, Transaction } from '../../types'
import { ACCOUNTS, SAVINGS_KINDS } from '../../types'
import { formatEUR, formatMoney, formatQuantity, readableTextOn } from '../../utils/formatters'
import { formatDate } from '../../utils/dates'
import { tickerOf } from '../../utils/symbols'
import { Card } from './Card'

const NO_ROWS = new Set<number>()

interface TransactionBrowserProps {
  transactions: Transaction[]
  symbols: Record<string, SymbolInfo>
  removeTransactionsAt: (indices: number[]) => void
}

/**
 * Every stored line, grouped by account and deletable. Rows carry their index
 * in the stored array rather than their id: split fills of one order share an
 * id, and deleting by id would take all of them at once.
 */
export function TransactionBrowser({
  transactions,
  symbols,
  removeTransactionsAt,
}: TransactionBrowserProps) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  // Indices point into `transactions`: once it changes (an import, a
  // deletion elsewhere) they would address other rows, so the selection only
  // holds for the list it was made on.
  const [selection, setSelection] = useState<{ of: Transaction[]; rows: Set<number> }>(
    { of: transactions, rows: new Set() }
  )
  const selected = selection.of === transactions ? selection.rows : NO_ROWS
  const setSelected = (rows: Set<number>) => setSelection({ of: transactions, rows })
  const [confirming, setConfirming] = useState(false)

  const labelOf = useCallback(
    (tx: Transaction) =>
      tickerOf(tx, symbols) || tx.isin || tx.productName,
    [symbols]
  )

  const rows = useMemo(
    () => transactions.map((tx, index) => ({ tx, index })),
    [transactions]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(({ tx }) =>
      [labelOf(tx), tx.isin, tx.productName, tx.date, formatDate(tx.date), tx.account, tx.source]
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [rows, query, labelOf])

  const groups = useMemo(() => {
    const byAccount = new Map<string, typeof filtered>()
    for (const row of filtered) {
      const list = byAccount.get(row.tx.account) ?? []
      list.push(row)
      byAccount.set(row.tx.account, list)
    }
    return ACCOUNTS.filter((a) => byAccount.has(a.kind)).map((a) => ({
      meta: a,
      rows: byAccount.get(a.kind)!,
    }))
  }, [filtered])

  const toggle = (index: number) => {
    const next = new Set(selected)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setSelected(next)
    setConfirming(false)
  }

  const toggleGroup = (indices: number[]) => {
    const next = new Set(selected)
    const allOn = indices.every((i) => next.has(i))
    for (const i of indices) {
      if (allOn) next.delete(i)
      else next.add(i)
    }
    setSelected(next)
    setConfirming(false)
  }

  return (
    <Card
      title="Transactions"
      aside={
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {filtered.length === transactions.length
            ? `${transactions.length} lignes`
            : `${filtered.length} sur ${transactions.length} lignes`}
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrer (ISIN, PEA, 2025-01…)"
          aria-label="Filtrer les transactions"
          className="flex-1 min-w-[220px] px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-transparent focus:outline-none focus:ring-2 focus:ring-blue-200 dark:focus:ring-blue-900"
        />
        {selected.size > 0 &&
          (confirming ? (
            <>
              <span className="text-sm text-red-700 dark:text-red-300">
                Supprimer {selected.size} ligne{selected.size > 1 ? 's' : ''} ?
              </span>
              <button
                onClick={() => {
                  removeTransactionsAt([...selected])
                  setSelected(new Set())
                  setConfirming(false)
                }}
                className="px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700"
              >
                Confirmer
              </button>
              <button
                onClick={() => setConfirming(false)}
                className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
              >
                Annuler
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="px-3 py-1.5 text-sm rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
            >
              Supprimer la sélection ({selected.size})
            </button>
          ))}
      </div>

      {groups.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Aucune ligne ne correspond.
        </p>
      )}

      <div className="space-y-5">
        {groups.map(({ meta, rows: groupRows }) => {
          const indices = groupRows.map((r) => r.index)
          const total = groupRows.reduce((s, r) => s + r.tx.amountEUR, 0)
          const isCollapsed = collapsed[meta.kind]

          return (
            <div key={meta.kind}>
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <button
                  onClick={() =>
                    setCollapsed({ ...collapsed, [meta.kind]: !isCollapsed })
                  }
                  className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-200"
                >
                  <span className="text-gray-400 dark:text-gray-500 w-3">
                    {isCollapsed ? '▸' : '▾'}
                  </span>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{
                      backgroundColor: meta.color,
                      color: readableTextOn(meta.color),
                    }}
                  >
                    {meta.shortLabel}
                  </span>
                  {meta.label}
                </button>
                <span className="text-xs text-gray-400 dark:text-gray-500">
                  {groupRows.length} ligne{groupRows.length > 1 ? 's' : ''} ·{' '}
                  {formatEUR(total)}
                </span>
                <button
                  onClick={() => toggleGroup(indices)}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline ml-auto"
                >
                  {indices.every((i) => selected.has(i))
                    ? 'Tout désélectionner'
                    : 'Tout sélectionner'}
                </button>
              </div>

              {!isCollapsed && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-gray-500 dark:text-gray-400 text-left border-b border-gray-100 dark:border-gray-800">
                        <th className="pb-2 w-8"></th>
                        <th className="pb-2 font-medium">Date</th>
                        <th className="pb-2 font-medium">Produit</th>
                        <th className="pb-2 font-medium text-right">Qté</th>
                        <th className="pb-2 font-medium text-right">Cours</th>
                        <th className="pb-2 font-medium text-right">Montant</th>
                        <th className="pb-2 pl-6 font-medium">Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupRows.map(({ tx, index }) => (
                        <tr
                          key={index}
                          className={`border-b border-gray-50 dark:border-gray-800 last:border-0 ${
                            selected.has(index)
                              ? 'bg-red-50/60 dark:bg-red-950/40'
                              : ''
                          }`}
                        >
                          <td className="py-2">
                            <input
                              type="checkbox"
                              checked={selected.has(index)}
                              onChange={() => toggle(index)}
                              className="accent-red-600"
                              aria-label={`Sélectionner ${labelOf(tx)} du ${tx.date}`}
                            />
                          </td>
                          <td className="py-2 text-gray-600 dark:text-gray-400 whitespace-nowrap">
                            {formatDate(tx.date)}
                          </td>
                          <td className="py-2">
                            <span className="font-medium text-gray-900 dark:text-gray-100">
                              {labelOf(tx)}
                            </span>
                            {tx.quantity < 0 && (
                              <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                                Vente
                              </span>
                            )}
                            <span className="text-xs text-gray-400 dark:text-gray-500 ml-2">
                              {tx.productName}
                            </span>
                          </td>
                          <td className="py-2 text-right text-gray-600 dark:text-gray-400 tabular-nums">
                            {formatQuantity(tx.quantity)}
                          </td>
                          <td className="py-2 text-right text-gray-600 dark:text-gray-400 tabular-nums whitespace-nowrap">
                            {SAVINGS_KINDS.includes(tx.account)
                              ? '—'
                              : formatMoney(tx.price, tx.currency)}
                          </td>
                          <td className="py-2 text-right text-gray-900 dark:text-gray-100 tabular-nums whitespace-nowrap">
                            {/* A sale shows what it brought in, net of fees. */}
                            {formatEUR(tx.interestEUR ?? Math.abs(tx.amountEUR))}
                          </td>
                          <td className="py-2 pl-6 text-xs text-gray-400 dark:text-gray-500 max-w-[200px] truncate">
                            {tx.source}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
