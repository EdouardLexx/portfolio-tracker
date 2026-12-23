import type { ImportOutcome } from '../../hooks/usePortfolio'
import type { DriveSync } from '../../hooks/useDriveSync'
import { DriveIcon } from '../DriveIcon'
import { ImportZone } from '../entry/ImportZone'

/** First opening, or an emptied browser: the ways in, nothing else. */
export function Welcome({
  importFiles,
  drive,
  onAdd,
}: {
  importFiles: (files: File[]) => Promise<ImportOutcome>
  drive: DriveSync
  onAdd: () => void
}) {
  return (
    <div className="max-w-md mx-auto pt-6 sm:pt-14 text-center">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="w-16 h-16 mx-auto mb-6" />
      <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.04em] leading-tight">
        Tout ton patrimoine, d'un coup d'œil
      </h1>
      <p className="text-muted mt-3 mb-8">
        Importe tes relevés, le reste se met à jour tout seul. Tes données restent sur cet appareil.
      </p>
      <ImportZone importFiles={importFiles} />
      <div className="grid gap-2.5 mt-4">
        {drive.status !== 'unavailable' && (
          <button onClick={drive.syncNow} className="btn bg-surface!">
            <DriveIcon className="w-4.5 h-4.5" />
            Récupérer depuis Google Drive
          </button>
        )}
        <button onClick={onAdd} className="btn btn-quiet">
          Saisir à la main
        </button>
      </div>
    </div>
  )
}
