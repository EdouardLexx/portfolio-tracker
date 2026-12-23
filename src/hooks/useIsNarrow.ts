import { useSyncExternalStore } from 'react'

const PHONE = '(max-width: 639px)'

/** True on a phone-sized screen, for what CSS alone cannot lay out (charts). */
export function useIsNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE)
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => window.matchMedia(PHONE).matches,
    () => false
  )
}
