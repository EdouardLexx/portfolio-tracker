import { useRef, useState } from 'react'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import { parseBackup, type Backup } from '../../utils/backup'
import { localToday } from '../../utils/dates'
import { Card, OutcomeBanner } from './Card'

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/**
 * The whole portfolio to a file and back: a safety copy, and the way to move
 * it to another browser or device, since each one keeps its own data.
 */
export function BackupCard({
  exportBackup,
  restoreBackup,
}: {
  exportBackup: () => Backup
  restoreBackup: (backup: Backup, mode: 'merge' | 'replace') => ImportOutcome
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)

  function download() {
    const backup = exportBackup()
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    )
    const link = document.createElement('a')
    link.href = url
    link.download = `portefeuille-sauvegarde-${localToday()}.json`
    link.click()
    // Revoked later: Firefox cancels a download whose URL goes away at once.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setPending(null)
    setOutcome({
      ok: true,
      warnings: [],
      message: `Sauvegarde exportée : ${plural(backup.data.transactions.length, 'ligne')} et ${plural(backup.data.loans.length, 'emprunt')}.`,
    })
  }

  async function choose(list: FileList | null) {
    const file = list?.[0]
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    const result = parseBackup(await file.text())
    if ('error' in result) {
      setPending(null)
      setOutcome({ ok: false, warnings: [], message: result.error })
      return
    }
    setPending(result.backup)
    setOutcome(null)
  }

  function apply(mode: 'merge' | 'replace') {
    if (!pending) return
    setOutcome(restoreBackup(pending, mode))
    setPending(null)
  }

  const exportedAt = pending?.exportedAt
    ? new Date(pending.exportedAt).toLocaleString('fr-FR', {
        dateStyle: 'long',
        timeStyle: 'short',
      })
    : null

  return (
    <Card title="Sauvegarde">
      <p className="text-muted mb-4">
        Exporte tout dans un fichier, pour le mettre à l'abri ou le passer à un autre appareil. Il
        contient tes données en clair : garde-le pour toi.
      </p>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={download}
          className="btn btn-primary"
        >
          Exporter une sauvegarde
        </button>
        <label className="btn cursor-pointer">
          Importer une sauvegarde
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => choose(e.target.files)}
          />
        </label>
      </div>

      {pending && (
        <div className="mt-4 rounded-lg border border-line p-4">
          <p className="text-ink font-medium">
            Sauvegarde{exportedAt ? ` du ${exportedAt}` : ''} :{' '}
            {plural(pending.data.transactions.length, 'ligne')} et{' '}
            {plural(pending.data.loans.length, 'emprunt')}.
          </p>
          <ul className="mt-2 space-y-1 text-muted">
            <li>
              <span className="font-medium text-ink">Fusionner</span>{' '}
              ajoute ce qui manque ici, sans rien modifier ni effacer.
            </li>
            <li>
              <span className="font-medium text-ink">Tout remplacer</span>{' '}
              rend ce navigateur identique au fichier : ce qui n'y figure pas est
              supprimé.
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() => apply('merge')}
              className="btn btn-small btn-primary"
            >
              Fusionner
            </button>
            <button
              onClick={() => apply('replace')}
              className="btn btn-small btn-danger"
            >
              Tout remplacer
            </button>
            <button
              onClick={() => setPending(null)}
              className="btn btn-small btn-quiet"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {outcome && <OutcomeBanner outcome={outcome} />}
    </Card>
  )
}
