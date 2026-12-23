import { useState } from 'react'
import type { Position, SymbolInfo, Transaction } from '../../types'
import { SAVINGS_KINDS } from '../../types'
import { symbolKey, tickerOf } from '../../utils/symbols'
import { Card } from './Card'

interface Line {
  key: string
  name: string
  info: SymbolInfo | undefined
  ticker: string | undefined
  priced: boolean
  held: boolean
}

/** One entry per security or coin, the ones that need a look first. */
function linesOf(
  transactions: Transaction[],
  positions: Position[],
  symbols: Record<string, SymbolInfo>
): Line[] {
  const lines = new Map<string, Line>()
  for (const tx of transactions) {
    if (tx.account === 'gold' || SAVINGS_KINDS.includes(tx.account)) continue
    const key = symbolKey(tx)
    if (!key || lines.has(key)) continue
    const position = positions.find((p) => p.key === key)
    lines.set(key, {
      key,
      name: tx.productName,
      info: symbols[key],
      ticker: tickerOf(tx, symbols),
      priced: position?.priced ?? true,
      held: !!position,
    })
  }
  const rank = (l: Line) => (!l.priced ? 0 : l.info?.byName ? 1 : l.held ? 2 : 3)
  return [...lines.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

/**
 * Which listing prices each line. A broker gives an ISIN, Yahoo wants a
 * symbol, and the match can fail or land on the wrong security: here it can be
 * checked, and corrected.
 */
export function SymbolsCard({
  transactions,
  positions,
  symbols,
  unresolvedIsins,
  setLineSymbol,
}: {
  transactions: Transaction[]
  positions: Position[]
  symbols: Record<string, SymbolInfo>
  unresolvedIsins: string[]
  setLineSymbol: (key: string, symbol: string) => Promise<string | null>
}) {
  const lines = linesOf(transactions, positions, symbols)
  const toCheck = lines.filter((l) => !l.priced || l.info?.byName).length
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!lines.length) return null

  const shown = open ? lines : lines.slice(0, toCheck)

  async function save(key: string, symbol: string) {
    setBusy(true)
    const failure = await setLineSymbol(key, symbol)
    setBusy(false)
    setError(failure)
    if (!failure) setEditing(null)
  }

  const badge = 'text-xs px-2 py-0.5 rounded-full whitespace-nowrap'
  return (
    <Card
      title="Cours de tes titres"
      aside={
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          {open ? 'Réduire' : `Voir les ${lines.length} titres`}
        </button>
      }
    >
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {toCheck
          ? `${toCheck} titre${toCheck > 1 ? 's' : ''} à vérifier. Si le cours manque ou n'est pas le bon, indique son symbole Yahoo Finance (celui de l'adresse de sa page, par exemple « AIR.PA »).`
          : 'Chaque titre a trouvé son cours sur Yahoo Finance. Si un prix te paraît faux, tu peux changer le symbole utilisé.'}
        {unresolvedIsins.length > 0 &&
          ' Un titre sans cours n’est compté ni dans les totaux, ni dans les gains.'}
      </p>

      {shown.length > 0 && (
        <ul className="mt-4 divide-y divide-gray-100 dark:divide-gray-800">
          {shown.map((l) => (
            <li key={l.key} className="py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium text-gray-900 dark:text-gray-100">{l.name}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">{l.key}</span>
                <span className="text-gray-600 dark:text-gray-300">
                  → {l.info ? `${l.info.symbol} (${l.info.name})` : (l.ticker ?? 'aucun symbole')}
                </span>
                {!l.priced && (
                  <span className={`${badge} bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200`}>
                    sans cours
                  </span>
                )}
                {l.info?.byName && !l.info.manual && (
                  <span className={`${badge} bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200`}>
                    trouvé par son nom, à vérifier
                  </span>
                )}
                {l.info?.manual && (
                  <span className={`${badge} bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300`}>
                    choisi par toi
                  </span>
                )}
                <button
                  onClick={() => {
                    setEditing(editing === l.key ? null : l.key)
                    setValue(l.ticker ?? '')
                    setError(null)
                  }}
                  className="ml-auto text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Modifier
                </button>
              </div>

              {editing === l.key && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (value.trim()) save(l.key, value.trim().toUpperCase())
                  }}
                  className="mt-2 flex flex-wrap items-center gap-2"
                >
                  <input
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    aria-label={`Symbole Yahoo Finance de ${l.name}`}
                    placeholder="ex. AIR.PA"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="w-40 px-3 py-1.5 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900"
                  />
                  <button
                    type="submit"
                    disabled={busy || !value.trim()}
                    className="px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 disabled:opacity-50"
                  >
                    {busy ? 'Vérification…' : 'Utiliser ce symbole'}
                  </button>
                  {l.info?.byName && !l.info.manual && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => save(l.key, l.info!.symbol)}
                      className="px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      C'est le bon
                    </button>
                  )}
                  {l.info?.manual && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => save(l.key, '')}
                      className="px-3 py-1.5 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      Revenir au choix automatique
                    </button>
                  )}
                  {error && <p className="w-full text-red-600 dark:text-red-400">{error}</p>}
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
