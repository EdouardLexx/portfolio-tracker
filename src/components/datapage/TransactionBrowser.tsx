import { useCallback, useMemo, useState } from 'react'
import type { SymbolInfo, Transaction } from '../../types'
import { ACCOUNTS, SAVINGS_KINDS } from '../../types'
import { formatEUR, formatMoney, formatQuantity, formatSignedEUR } from '../../utils/formatters'
import { isOpeningBalance } from '../../parsers/savingsManual'
import { formatDate } from '../../utils/dates'
import { tickerOf } from '../../utils/symbols'
import { Card } from './Card'

function movementLabel(tx: Transaction): string {
  if (isOpeningBalance(tx)) return 'Solde de départ'
  if (tx.interestEUR != null) return 'Intérêts'
  return tx.amountEUR >= 0 ? 'Versement' : 'Retrait'
}

const NO_ROWS = new Set<number>()
/** Lines shown per account before asking for more. */
const PAGE = 10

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
  const [opened, setOpened] = useState<Record<string, boolean>>({})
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
        <span className="text-muted">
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
          className="field flex-1 min-w-56"
        />
        {selected.size > 0 &&
          (confirming ? (
            <>
              <span className="text-loss">
                Supprimer {selected.size} ligne{selected.size > 1 ? 's' : ''} ?
              </span>
              <button
                onClick={() => {
                  removeTransactionsAt([...selected])
                  setSelected(new Set())
                  setConfirming(false)
                }}
                className="btn btn-small btn-danger"
              >
                Confirmer
              </button>
              <button
                onClick={() => setConfirming(false)}
                className="btn btn-small"
              >
                Annuler
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              className="btn btn-small btn-danger"
            >
              Supprimer la sélection ({selected.size})
            </button>
          ))}
      </div>

      {groups.length === 0 && (
        <p className="text-muted">
          Aucune ligne ne correspond.
        </p>
      )}

      <div className="space-y-8">
        {groups.map(({ meta, rows: groupRows }) => {
          const indices = groupRows.map((r) => r.index)
          const total = groupRows.reduce((s, r) => s + r.tx.amountEUR, 0)
          const savings = SAVINGS_KINDS.includes(meta.kind)
          const all = opened[meta.kind] || groupRows.length <= PAGE

          return (
            <div key={meta.kind}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-1">
                <h3 className="font-semibold">{meta.label}</h3>
                <span className="text-[0.9375rem] text-muted">
                  {groupRows.length} ligne{groupRows.length > 1 ? 's' : ''}, {formatEUR(total)}
                </span>
                <button onClick={() => toggleGroup(indices)} className="link ml-auto">
                  {indices.every((i) => selected.has(i)) ? 'Tout désélectionner' : 'Tout sélectionner'}
                </button>
              </div>

              <ul className="divide-y divide-line">
                {(all ? groupRows : groupRows.slice(0, PAGE)).map(({ tx, index }) => (
                  <li key={index}>
                    <label
                      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_6rem_minmax(0,1fr)_minmax(0,12rem)_7rem] items-center gap-x-3 py-2.5 cursor-pointer ${
                        selected.has(index) ? 'bg-loss-soft' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected.has(index)}
                        onChange={() => toggle(index)}
                        className="w-5 h-5 accent-[var(--color-loss)]"
                        aria-label={`Sélectionner ${labelOf(tx)} du ${formatDate(tx.date)}`}
                      />
                      <span className="hidden sm:block text-muted">{formatDate(tx.date)}</span>
                      <span className="min-w-0">
                        <span className="block font-medium truncate">
                          {savings ? movementLabel(tx) : tx.productName}
                          {tx.quantity < 0 && !savings && (
                            <span className="tag ml-2 font-normal">Vente</span>
                          )}
                        </span>
                        <span className="block text-[0.9375rem] text-muted truncate">
                          <span className="sm:hidden">{formatDate(tx.date)}</span>
                          {!savings && (
                            <>
                              <span className="sm:hidden">, </span>
                              {formatQuantity(Math.abs(tx.quantity))} × {formatMoney(tx.price, tx.currency)}
                            </>
                          )}
                        </span>
                      </span>
                      <span className="hidden sm:block text-[0.9375rem] text-muted truncate">
                        {tx.source}
                      </span>
                      {/* A sale shows what it brought in, net of fees. */}
                      <span className="font-medium text-right whitespace-nowrap">
                        {savings
                          ? formatSignedEUR(tx.interestEUR ?? tx.amountEUR)
                          : formatEUR(Math.abs(tx.amountEUR))}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {!all && (
                <button
                  onClick={() => setOpened({ ...opened, [meta.kind]: true })}
                  className="btn btn-small mt-3"
                >
                  Voir les {groupRows.length} lignes
                </button>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
