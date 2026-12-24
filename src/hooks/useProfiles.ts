import { useEffect, useMemo, useState } from 'react'
import { fetchProfiles } from '../api/stockApi'
import type { Position } from '../types'
import { exposed, proxiesFor, type Profiles } from '../utils/exposure'

/** Kept while the page is open: what a fund holds does not move by the hour. */
const known: Profiles = new Map()

async function read(symbols: string[]) {
  const missing = symbols.filter((s) => !known.has(s))
  if (missing.length) for (const p of await fetchProfiles(missing)) known.set(p.symbol, p)
}

/** What stands behind each share and fund, funds without holdings included. */
export function useProfiles(positions: Position[]) {
  const key = useMemo(
    () => [...new Set(exposed(positions).map((p) => p.ticker))].filter(Boolean).sort().join(','),
    [positions]
  )
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ key: string; profiles: Profiles; error: string | null } | null>(null)

  useEffect(() => {
    if (!key) return
    let live = true
    const symbols = key.split(',')
    const run = async () => {
      let error: string | null = null
      try {
        await read(symbols)
        await read(proxiesFor(positions, known))
      } catch (err) {
        error = err instanceof Error ? err.message : 'Composition des fonds indisponible.'
      }
      if (live) setState({ key, profiles: new Map(known), error })
    }
    run()
    return () => {
      live = false
    }
    // The lines held decide, not their price of the minute.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [key, attempt])

  const ready = state?.key === key ? state : null
  return {
    profiles: ready?.profiles ?? null,
    /** Set when nothing at all could be read for these lines. */
    error: ready?.error ?? null,
    retry: () => {
      setState(null)
      setAttempt((n) => n + 1)
    },
  }
}
