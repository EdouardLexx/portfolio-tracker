import { useRef, useState } from 'react'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import { Icon } from '../ui/Icon'
import { Outcome } from '../ui/Form'

/** Statements in, from the file picker or dropped. The format is recognised. */
export function ImportZone({
  importFiles,
}: {
  importFiles: (files: File[]) => Promise<ImportOutcome>
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)
  const [busy, setBusy] = useState(0)

  async function read(list: FileList | null) {
    const files = list ? [...list] : []
    if (!files.length) return
    setBusy(files.length)
    setOutcome(null)
    try {
      setOutcome(await importFiles(files))
    } catch (err) {
      setOutcome({
        ok: false,
        warnings: [],
        message: err instanceof Error ? err.message : 'Lecture des fichiers impossible.',
      })
    } finally {
      setBusy(0)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <>
      <label className="flex flex-col items-center rounded-3xl bg-accent/8 hover:bg-accent/12 px-5 py-8 text-center transition-colors focus-within:outline-2 focus-within:outline-accent">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.pdf,text/csv,application/pdf"
          multiple
          disabled={busy > 0}
          className="sr-only"
          onChange={(e) => read(e.target.files)}
        />
        <span className="w-14 h-14 rounded-full bg-accent text-on-accent flex items-center justify-center mb-3.5">
          <Icon name="file" className={`w-7 h-7 ${busy ? 'motion-safe:animate-pulse' : ''}`} />
        </span>
        <span className="text-lg font-semibold tracking-tight">
          {busy ? `Lecture de ${busy} fichier${busy > 1 ? 's' : ''}…` : 'Choisir des relevés'}
        </span>
        <span className="text-[0.9375rem] text-muted mt-1 max-w-sm">
          PDF ou CSV, plusieurs à la fois. Un relevé déjà importé n'est jamais compté deux fois.
        </span>
      </label>
      {outcome && <Outcome outcome={outcome} className="mt-4" />}
    </>
  )
}
