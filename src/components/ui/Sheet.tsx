import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'
import { CloseContext, useCloseSheet } from './sheetContext'

/** Length of the way out, as in `.sheet`. */
const OUT_MS = 260
/** Pulled further than this, the panel goes. */
const PULL_PX = 90

/**
 * A panel over the page: from the bottom on a phone, where it can be pulled
 * down, centred on a computer. A native dialog, for its focus trap, its
 * Escape key and its top layer.
 */
export function Sheet({
  title,
  onClose,
  children,
  wide = false,
  bare = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  /** The content brings its own heading; `title` still names the dialog. */
  bare?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pull = useRef<number | null>(null)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      dialog.close()
    }
  }, [])

  const close = useCallback(() => setClosing(true), [])
  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(onClose, OUT_MS)
    return () => clearTimeout(timer)
  }, [closing, onClose])

  const drag = (y: number | null) => {
    const dialog = ref.current
    if (!dialog) return
    dialog.style.transition = y ? 'none' : ''
    dialog.style.transform = y ? `translateY(${y}px)` : ''
  }

  return (
    <dialog
      ref={ref}
      aria-label={title}
      data-closing={closing || undefined}
      onCancel={(e) => {
        // A file picker inside bubbles its own "cancel".
        if (e.target !== ref.current) return
        e.preventDefault()
        close()
      }}
      onMouseDown={(e) => e.target === ref.current && close()}
      className={`sheet m-0 mt-auto sm:m-auto w-full max-w-none ${
        wide ? 'sm:max-w-2xl' : 'sm:max-w-md'
      } max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[1.75rem] sm:rounded-[1.75rem] bg-surface text-ink p-0`}
    >
      <div
        className="sm:hidden sticky top-0 z-10 flex justify-center pt-2.5 pb-2 -mb-1 touch-none"
        onPointerDown={(e) => {
          pull.current = e.clientY
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => pull.current != null && drag(Math.max(0, e.clientY - pull.current))}
        onPointerUp={(e) => {
          const far = pull.current != null && e.clientY - pull.current > PULL_PX
          pull.current = null
          drag(null)
          if (far) close()
        }}
        onPointerCancel={() => {
          pull.current = null
          drag(null)
        }}
      >
        <span className="w-9 h-1.5 rounded-full bg-muted/35" />
      </div>
      <CloseContext value={close}>
        <div className="px-5 sm:px-7 pt-2 sm:pt-6 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
          {bare ? (
            children
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
                <CloseButton />
              </div>
              {children}
            </>
          )}
        </div>
      </CloseContext>
    </dialog>
  )
}

export function CloseButton() {
  const close = useCloseSheet()
  return (
    <button
      onClick={close}
      aria-label="Fermer"
      className="btn btn-icon w-9! min-h-9! relative after:absolute after:-inset-1"
    >
      <Icon name="close" className="w-4.5 h-4.5" />
    </button>
  )
}
