import type { ImportOutcome } from '../../hooks/usePortfolio'
import type { DriveSync } from '../../hooks/useDriveSync'
import { DriveIcon } from '../DriveIcon'
import { ImportZone } from '../entry/ImportZone'

/** First opening, or an emptied browser: the two ways in, nothing else. */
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
    <div className="max-w-2xl py-6 sm:py-14">
      <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05]">
        Tout ton patrimoine sur une seule page
      </h1>
      <p className="text-lg text-muted mt-4 mb-8">
        Actions, crypto, or, livret, emprunts : importe tes relevés, les cours se mettent à jour
        tout seuls. Tes données restent dans ce navigateur.
      </p>
      <ImportZone importFiles={importFiles} />
      <div className="flex flex-wrap gap-3 mt-5">
        {drive.status !== 'unavailable' && (
          <button onClick={drive.syncNow} className="btn">
            <DriveIcon className="w-4.5 h-4.5" />
            Récupérer depuis Google Drive
          </button>
        )}
        <button onClick={onAdd} className="btn">
          Saisir à la main
        </button>
      </div>
    </div>
  )
}
