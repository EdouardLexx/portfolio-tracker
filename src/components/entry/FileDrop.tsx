import { useEffect, useState } from 'react'
import { Icon } from '../ui/Icon'

/** A file field takes its own files: the bank request form has one. */
const hasFiles = (e: DragEvent) =>
  !!e.dataTransfer?.types.includes('Files') &&
  !(e.target instanceof HTMLInputElement && !e.target.classList.contains('sr-only'))

/**
 * Files dropped anywhere in the window are imported. Without this, a
 * statement dropped beside the import area would replace the app: the browser
 * opens it.
 */
export function FileDrop({ onFiles }: { onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false)

  useEffect(() => {
    const move = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setOver(true)
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false)
    }
    const drop = (e: DragEvent) => {
      setOver(false)
      if (!hasFiles(e)) return
      e.preventDefault()
      onFiles([...(e.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragover', move)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', move)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [onFiles])

  if (!over) return null
  return (
    <div className="fixed inset-0 z-50 p-5 glass appear pointer-events-none">
      <div className="h-full rounded-[2rem] border-2 border-dashed border-accent flex flex-col items-center justify-center gap-2">
        <Icon name="file" className="w-12 h-12" />
        <p className="text-2xl font-semibold tracking-tight">Dépose tes relevés pour les importer</p>
      </div>
    </div>
  )
}
