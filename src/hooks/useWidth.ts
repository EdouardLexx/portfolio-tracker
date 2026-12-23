import { useCallback, useState } from 'react'

/** Width of an element, for what has to be drawn to measure. */
export function useWidth<T extends HTMLElement>() {
  const [width, setWidth] = useState(0)
  const ref = useCallback((node: T | null) => {
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}
