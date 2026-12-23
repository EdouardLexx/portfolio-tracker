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

/**
 * Looks shared by the Recharts charts. Colours are the roles of `index.css`,
 * so a chart follows the theme without being told.
 */
export const chartTheme = {
  grid: 'var(--color-line)',
  tick: { fontSize: 13, fill: 'var(--color-muted)' },
  muted: 'var(--color-muted)',
  tooltip: {
    borderRadius: '8px',
    border: 'none',
    backgroundColor: 'var(--color-ink)',
    color: 'var(--color-ground)',
    fontSize: '15px',
    padding: '8px 12px',
  },
  tooltipItem: { color: 'var(--color-ground)', padding: 0 },
  cursor: { stroke: 'var(--color-ink)', strokeWidth: 1.5 },
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme)

  // Before paint, so a dark theme never flashes light on load.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    // The phone's own bars take the colour of the page.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#161c26' : '#f4f6f7')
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
