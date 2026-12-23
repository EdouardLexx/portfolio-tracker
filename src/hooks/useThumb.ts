import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Place of the chosen item inside its bar, for the pill that slides to it.
 * `selector` finds the item once the bar is drawn with the new choice.
 */
export function useThumb<T extends HTMLElement>(selector: string, choice: unknown) {
  const bar = useRef<T>(null)
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null)

  useLayoutEffect(() => {
    const node = bar.current
    if (!node) return
    const place = () => {
      const item = node.querySelector<HTMLElement>(selector)
      setThumb(item && { left: item.offsetLeft, width: item.offsetWidth })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(node)
    return () => observer.disconnect()
  }, [selector, choice])

  return {
    bar,
    thumb: thumb && { transform: `translateX(${thumb.left}px)`, width: thumb.width },
  }
}
