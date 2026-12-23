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
      <label className="flex flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line px-4 py-8 text-center hover:border-muted focus-within:border-focus">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.pdf,text/csv,application/pdf"
          multiple
          disabled={busy > 0}
          className="sr-only"
          onChange={(e) => read(e.target.files)}
        />
        <Icon name="file" className="w-8 h-8 mb-1" />
        <span className="text-lg font-semibold">
          {busy
            ? `Lecture de ${busy} fichier${busy > 1 ? 's' : ''}…`
            : 'Choisir des relevés'}
        </span>
        <span className="text-muted max-w-md">
          PDF ou CSV, plusieurs à la fois. La banque est reconnue toute seule, et un relevé déjà
          importé n'est jamais compté deux fois.
          <span className="hidden sm:inline">
            {' '}
            Tu peux aussi déposer les fichiers n'importe où dans la fenêtre.
          </span>
        </span>
      </label>
      {outcome && <Outcome outcome={outcome} className="mt-4" />}
    </>
  )
}
