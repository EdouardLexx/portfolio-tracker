import { useCallback, useSyncExternalStore } from 'react'

export const PAGES = ['patrimoine', 'placements', 'epargne', 'or', 'emprunts', 'donnees'] as const
export type Page = (typeof PAGES)[number]

function current(): Page {
  const name = window.location.hash.replace(/^#\/?/, '')
  return PAGES.find((p) => p === name) ?? 'patrimoine'
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/**
 * The page lives in the address, after the `#`: the back button of a phone
 * goes to the previous page instead of leaving the app, and a reload stays
 * where it was. After the `#` because GitHub Pages only serves one address.
 */
export function useRoute() {
  const page = useSyncExternalStore(subscribe, current, () => 'patrimoine' as Page)
  const go = useCallback((next: Page) => {
    if (next !== current()) window.location.hash = `/${next}`
    window.scrollTo(0, 0)
  }, [])
  return { page, go }
}
