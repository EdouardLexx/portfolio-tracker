import type { ReactNode } from 'react'
import type { DriveSync, SyncPrompt as Prompt } from '../hooks/useDriveSync'
import { DriveIcon } from './DriveIcon'
import { Icon } from './ui/Icon'

const TEXT: Record<Prompt, { title: string; body: string; action: string }> = {
  restore: {
    title: 'Récupérer ton portefeuille ?',
    body: 'Rien sur cet appareil pour l’instant. Si tu utilises déjà Portefeuille ailleurs, tes données sont dans ton Google Drive.',
    action: 'Récupérer depuis Drive',
  },
  push: {
    title: 'Synchroniser avec Google Drive ?',
    body: 'Tes modifications ne sont que sur cet appareil. Envoie-les sur Drive pour les retrouver partout.',
    action: 'Synchroniser',
  },
  pull: {
    title: 'Mettre à jour depuis Google Drive ?',
    body: 'Récupère les changements faits sur tes autres appareils.',
    action: 'Mettre à jour',
  },
}

/**
 * The sync's voice, bottom right: it offers the next step (fill an empty
 * device, send changes, fetch those of other devices) and reports the
 * outcome. Nothing blocks the page; "later" waits for the next change.
 */
export function SyncPrompt({ drive }: { drive: DriveSync }) {
  const { status, prompt, message, notice } = drive

  const close = (onClick: () => void) => (
    <button
      onClick={onClick}
      aria-label="Fermer"
      className="btn btn-quiet btn-icon -mr-3 -mt-3"
    >
      <Icon name="close" />
    </button>
  )
  const primary =
    'btn btn-small btn-primary'
  const secondary =
    'btn btn-small btn-quiet'

  let content: ReactNode = null
  if (status === 'syncing') {
    content = (
      <p className="text-ink">Synchronisation avec Google Drive…</p>
    )
  } else if (message) {
    content = (
      <>
        <div className="flex items-start gap-2">
          <p className="flex-1 text-loss">{message}</p>
          {close(drive.dismissMessage)}
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={drive.syncNow} className={primary}>
            Réessayer
          </button>
        </div>
      </>
    )
  } else if (notice) {
    content = (
      <div className="flex items-start gap-2">
        <p className="flex-1 text-ink">{notice}</p>
        {close(drive.dismissNotice)}
      </div>
    )
  } else if (prompt) {
    const text = TEXT[prompt]
    content = (
      <>
        <p className="font-medium text-ink">{text.title}</p>
        <p className="mt-1 text-muted">{text.body}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={drive.syncNow} className={primary}>
            {text.action}
          </button>
          <button onClick={drive.dismissPrompt} className={secondary}>
            {prompt === 'restore' && status === 'off' ? 'Non merci' : 'Plus tard'}
          </button>
        </div>
      </>
    )
  }
  if (!content) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex gap-3 p-4 rounded-3xl bg-surface shadow-[0_8px_40px_rgb(10_12_18/0.18)] appear"
    >
      <DriveIcon className={`w-5 h-5 shrink-0 mt-0.5 ${status === 'syncing' ? 'animate-pulse' : ''}`} />
      <div className="flex-1 min-w-0">{content}</div>
    </div>
  )
}
