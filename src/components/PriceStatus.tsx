import type { PriceState } from '../hooks/usePortfolio'
import { formatSyncTime } from '../utils/dates'
import { Icon } from './ui/Icon'

/** When the prices were read, on the button that reads them again. */
export function PriceTime({ prices }: { prices: PriceState }) {
  const text = prices.loading
    ? 'Lecture des cours…'
    : prices.at
      ? `Cours lus ${formatSyncTime(prices.at)}`
      : 'Cours pas encore lus'
  return (
    <button
      onClick={prices.refresh}
      disabled={prices.loading}
      title={`${text}. Actualiser`}
      aria-label={`${text}. Actualiser les cours`}
      className="btn btn-quiet px-2.5! text-muted font-normal! text-[0.9375rem]"
    >
      <Icon
        name="refresh"
        className={`w-5 h-5 ${prices.loading ? 'motion-safe:animate-spin' : ''}`}
      />
      <span className="hidden xl:inline whitespace-nowrap">{text}</span>
    </button>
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

  return (
    <div role="status" className="note note-warn mb-8 space-y-1">
      {error && (
        <p>
          {error}{' '}
          {at
            ? `Les montants affichés reposent sur les cours lus ${formatSyncTime(at)}.`
            : 'Tes titres ne sont donc pas comptés dans les totaux.'}{' '}
          <button onClick={refresh} className="link">
            Réessayer
          </button>
        </p>
      )}
      {missing.length > 0 && (
        <p>
          Pas de cours pour {names(missing.map((p) => p.name))} :{' '}
          {missing.length > 1 ? 'ces titres ne sont pas comptés' : "ce titre n'est pas compté"} dans
          les totaux ni dans les gains.{' '}
          <button onClick={onFix} className="link">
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
