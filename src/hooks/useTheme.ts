import { useState, useLayoutEffect, useCallback } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'portfolio.theme.v1'

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem(KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    /* storage can be blocked; fall through to the system preference */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme)

  // Before paint, so a dark theme never flashes light on load.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    // The phone's own bars take the colour of the page.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#0c0d11' : '#f3f4f8')
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      /* nothing to do */
    }
  }, [theme])

  const toggle = useCallback(
    () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    []
  )

  return { theme, toggle, isDark: theme === 'dark' }
}
