import type { PriceState } from '../hooks/usePortfolio'
import { formatSyncTime } from '../utils/dates'

/** "à 14:32", next to a button that reads the prices again. */
export function PriceTime({ prices }: { prices: PriceState }) {
  return (
    <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
      <span>
        {prices.loading
          ? 'Lecture des cours…'
          : prices.at
            ? `Cours lus ${formatSyncTime(prices.at)}`
            : 'Cours pas encore lus'}
      </span>
      <button
        onClick={prices.refresh}
        disabled={prices.loading}
        aria-label="Actualiser les cours"
        title="Actualiser les cours"
        className="w-8 h-8 rounded-lg text-base text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
      >
        <span className={`inline-block ${prices.loading ? 'animate-spin' : ''}`}>↻</span>
      </button>
    </div>
  )
}

const names = (list: string[]) =>
  list.length > 4 ? `${list.slice(0, 4).join(', ')} et ${list.length - 4} autres` : list.join(', ')

/**
 * What the figures on screen leave out, or owe to older prices. Shown on
 * every page that adds things up: a total quietly missing a line is worse
 * than no total.
 */
export function PriceNotice({
  prices,
  onFix,
}: {
  prices: PriceState
  /** Opens the page where a line can be tied to its listing. */
  onFix: () => void
}) {
  const { error, unpriced, outdated, at, loading, refresh } = prices
  // The first prices of a line just added are on their way; and when nothing
  // was ever read, the error alone says it all.
  const missing = loading || (error && !at) ? [] : unpriced
  if (!error && !missing.length && !outdated.length) return null

  const link = 'underline font-medium hover:no-underline'
  return (
    <div
      role="status"
      className="mb-6 rounded-xl px-4 py-3 text-sm space-y-1 bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-200"
    >
      {error && (
        <p>
          {error}{' '}
          {at
            ? `Les montants affichés reposent sur les cours lus ${formatSyncTime(at)}.`
            : 'Tes titres ne sont donc pas comptés dans les totaux.'}{' '}
          <button onClick={refresh} className={link}>
            Réessayer
          </button>
        </p>
      )}
      {missing.length > 0 && (
        <p>
          Pas de cours pour {names(missing.map((p) => p.name))} :{' '}
          {missing.length > 1 ? 'ces titres ne sont pas comptés' : "ce titre n'est pas compté"} dans
          les totaux ni dans les gains.{' '}
          <button onClick={onFix} className={link}>
            Corriger
          </button>
        </p>
      )}
      {!error && outdated.length > 0 && (
        <p>
          Dernier cours connu pour {names(outdated.map((o) => o.position.name))} :{' '}
          {formatSyncTime(outdated[0].at)}. Yahoo Finance n'en donne pas de plus récent pour le
          moment.
        </p>
      )}
    </div>
  )
}
