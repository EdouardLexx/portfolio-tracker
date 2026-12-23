import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

/**
 * A panel over the page: from the bottom on a phone, centred on a computer.
 * A native dialog, for its focus trap, its Escape key and its top layer.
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

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        // A file picker inside bubbles its own "cancel".
        if (e.target !== ref.current) return
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={`sheet m-0 mt-auto sm:m-auto w-full max-w-none ${
        wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'
      } max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl bg-surface text-ink p-0 backdrop:bg-[#0b1118]/60`}
    >
      <div className="px-5 sm:px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {bare ? (
          children
        ) : (
          <>
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="text-xl font-semibold">{title}</h2>
              <CloseButton onClick={onClose} />
            </div>
            {children}
          </>
        )}
      </div>
    </dialog>
  )
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Fermer" className="btn btn-quiet btn-icon -mr-3">
      <Icon name="close" />
    </button>
  )
}
