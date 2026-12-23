import { useState } from 'react'
import { FOLDER_NAME } from '../../api/googleDrive'
import type { DriveSync } from '../../hooks/useDriveSync'
import { formatSyncTime } from '../../utils/dates'
import { DriveIcon } from '../DriveIcon'
import { Card, OutcomeBanner } from './Card'

/**
 * Same portfolio on every device signed in to the same Google account: one
 * file in a folder of their Drive, merged with what changed here.
 */
export function SyncCard({ drive }: { drive: DriveSync }) {
  const [confirmOff, setConfirmOff] = useState(false)
  const { status, message, lastSyncAt } = drive

  if (status === 'unavailable') {
    return (
      <Card title="Synchronisation Google Drive">
        <p className="text-muted">
          Pas encore disponible dans cette version : l'identifiant Google de
          l'application n'est pas configuré. En attendant, utilise la
          sauvegarde ci-dessous pour passer d'un appareil à l'autre.
        </p>
      </Card>
    )
  }

  const state: Record<Exclude<typeof status, 'unavailable'>, string> = {
    off: 'Désactivée.',
    'signed-out': `Activée, en attente de connexion. Dernière synchro ${formatSyncTime(lastSyncAt)}.`,
    syncing: 'Synchronisation en cours…',
    synced: drive.pending
      ? `Des modifications ne sont pas encore sur Drive. Dernière synchro ${formatSyncTime(lastSyncAt)}.`
      : `À jour : dernière synchro ${formatSyncTime(lastSyncAt)}.`,
    error: `Dernière synchro réussie ${formatSyncTime(lastSyncAt)}.`,
  }

  return (
    <Card
      title="Synchronisation Google Drive"
      aside={
        status !== 'off' && (
          <span
            className={`tag ${
              status === 'synced'
                ? 'bg-gain-soft text-gain'
                : status === 'error'
                  ? 'bg-loss-soft text-loss'
                  : 'bg-sunken text-muted'
            }`}
          >
            {status === 'synced' ? 'connectée' : status === 'error' ? 'erreur' : status === 'syncing' ? 'en cours' : 'déconnectée'}
          </span>
        )
      }
    >
      <p className="text-muted mb-2">
        Ton portefeuille tient dans un seul fichier, dans le dossier « {FOLDER_NAME} » de ton
        Google Drive, et suit sur tous tes appareils. L'application ne voit rien d'autre de ton
        Drive, et n'envoie rien sans te le proposer.
      </p>
      <p className="text-ink mb-4">{state[status]}</p>

      <div className="flex flex-wrap items-center gap-3">
        {status === 'off' ? (
          <button onClick={drive.connect} className="btn btn-primary">
            <DriveIcon />
            Activer avec Google Drive
          </button>
        ) : (
          <>
            <button onClick={drive.syncNow} disabled={status === 'syncing'} className="btn btn-primary">
              {status === 'signed-out' ? 'Se connecter et synchroniser' : 'Synchroniser maintenant'}
            </button>
            {confirmOff ? (
              <>
                <button
                  onClick={() => {
                    drive.disconnect(false)
                    setConfirmOff(false)
                  }}
                  className="btn"
                >
                  Désactiver ici
                </button>
                {status === 'synced' && (
                  <button
                    onClick={() => {
                      drive.disconnect(true)
                      setConfirmOff(false)
                    }}
                    className="btn btn-danger"
                  >
                    Désactiver et mettre la copie Drive à la corbeille
                  </button>
                )}
                <button
                  onClick={() => setConfirmOff(false)}
                  className="btn btn-quiet"
                >
                  Annuler
                </button>
              </>
            ) : (
              <button onClick={() => setConfirmOff(true)} className="btn">
                Désactiver
              </button>
            )}
          </>
        )}
      </div>
      {confirmOff && (
        <p className="mt-3 text-[0.9375rem] text-muted">
          Désactiver garde tes données sur cet appareil et la copie sur Drive ;
          les autres appareils continuent à se synchroniser entre eux.
        </p>
      )}

      {message && (
        <OutcomeBanner outcome={{ ok: false, warnings: [], message }} />
      )}
    </Card>
  )
}
