import { useState } from 'react'
import type { ImportRecord, Position, SymbolInfo, Transaction } from '../types'
import { ACCOUNTS, SAVINGS_KINDS } from '../types'
import type { DriveSync } from '../hooks/useDriveSync'
import type { ImportOutcome } from '../hooks/usePortfolio'
import { BackupCard } from '../components/datapage/BackupCard'
import { SupportedData } from '../components/datapage/SupportedData'
import { SymbolsCard } from '../components/datapage/SymbolsCard'
import { SyncCard } from '../components/datapage/SyncCard'
import { TransactionBrowser } from '../components/datapage/TransactionBrowser'
import { DriveIcon } from '../components/DriveIcon'
import { ImportZone } from '../components/entry/ImportZone'
import { IconDisc, Row } from '../components/ui/Row'
import { Section } from '../components/ui/Section'
import { Sheet } from '../components/ui/Sheet'
import { useCloseSheet } from '../components/ui/sheetContext'
import type { Backup } from '../utils/backup'
import { formatSyncTime } from '../utils/dates'

interface DataPageProps {
  transactions: Transaction[]
  positions: Position[]
  imports: ImportRecord[]
  symbols: Record<string, SymbolInfo>
  unresolvedIsins: string[]
  importFiles: (files: File[]) => Promise<ImportOutcome>
  removeTransactionsAt: (indices: number[]) => void
  setLineSymbol: (key: string, symbol: string) => Promise<string | null>
  exportBackup: () => Backup
  restoreBackup: (backup: Backup, mode: 'merge' | 'replace') => ImportOutcome
  drive: DriveSync
  resetData: () => void
}

type Panel = 'drive' | 'backup' | 'symbols' | 'lines' | 'history' | 'files' | 'reset'

const TITLES: Record<Panel, string> = {
  drive: 'Google Drive',
  backup: 'Sauvegarde',
  symbols: 'Cours de tes titres',
  lines: 'Transactions',
  history: 'Imports',
  files: 'Fichiers acceptés',
  reset: 'Tout effacer ?',
}

/** Import first, the rest as a list of settings: one line each, details inside. */
export function DataPage({
  transactions,
  positions,
  imports,
  symbols,
  unresolvedIsins,
  importFiles,
  removeTransactionsAt,
  setLineSymbol,
  exportBackup,
  restoreBackup,
  drive,
  resetData,
}: DataPageProps) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const listed = positions.filter((p) => p.account !== 'gold' && !SAVINGS_KINDS.includes(p.account))
  const toCheck = listed.filter(
    (p) => !p.priced || (symbols[p.key]?.byName && !symbols[p.key]?.manual)
  ).length

  const driveNote =
    drive.status === 'unavailable'
      ? 'Pas disponible ici'
      : drive.status === 'off'
        ? 'Désactivé'
        : drive.status === 'error'
          ? 'Erreur de synchro'
          : drive.pending
            ? 'Modifications à envoyer'
            : drive.status === 'signed-out'
              ? 'À reconnecter'
              : `Synchronisé ${formatSyncTime(drive.lastSyncAt)}`

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight px-1 pt-1 mb-5">Données</h1>
      <div className="grid lg:grid-cols-2 gap-4 lg:gap-5 items-start">
        <Section title="Importer">
          <ImportZone importFiles={importFiles} />
          <button onClick={() => setPanel('files')} className="link min-h-11 mt-2">
            Quels fichiers sont acceptés ?
          </button>
        </Section>

        <div className="grid gap-4 lg:gap-5 min-w-0">
          <Section>
            <Row
              lead={
                <span className="w-10 h-10 shrink-0 rounded-full bg-sunken flex items-center justify-center">
                  <DriveIcon className="w-5 h-5" />
                </span>
              }
              title="Google Drive"
              note={driveNote}
              onClick={() => setPanel('drive')}
              chevron
            />
            <Row
              lead={<IconDisc name="shield" />}
              title="Sauvegarde"
              note="Exporter ou restaurer un fichier"
              onClick={() => setPanel('backup')}
              chevron
            />
          </Section>
          <Section>
            <Row
              lead={<IconDisc name="chart" />}
              title="Cours de tes titres"
              note={
                toCheck ? (
                  <span className="text-warn">{toCheck} à vérifier</span>
                ) : (
                  'Tous trouvés'
                )
              }
              onClick={() => setPanel('symbols')}
              chevron
            />
            <Row
              lead={<IconDisc name="more" />}
              title="Transactions"
              note={`${transactions.length} ligne${transactions.length > 1 ? 's' : ''}`}
              onClick={() => setPanel('lines')}
              chevron
            />
            {imports.length > 0 && (
              <Row
                lead={<IconDisc name="clock" />}
                title="Imports"
                note={`${imports.length} fichier${imports.length > 1 ? 's' : ''}`}
                onClick={() => setPanel('history')}
                chevron
              />
            )}
          </Section>
          <Section>
            <Row
              lead={<IconDisc name="trash" color="var(--color-loss)" />}
              title={<span className="text-loss">Réinitialiser les données</span>}
              onClick={() => setPanel('reset')}
            />
          </Section>
        </div>
      </div>

      {panel && (
        <Sheet
          title={TITLES[panel]}
          wide={panel === 'lines' || panel === 'symbols' || panel === 'files'}
          onClose={() => setPanel(null)}
        >
          {panel === 'drive' && <SyncCard drive={drive} />}
          {panel === 'backup' && (
            <BackupCard exportBackup={exportBackup} restoreBackup={restoreBackup} />
          )}
          {panel === 'symbols' && (
            <SymbolsCard
              transactions={transactions}
              positions={positions}
              symbols={symbols}
              unresolvedIsins={unresolvedIsins}
              setLineSymbol={setLineSymbol}
            />
          )}
          {panel === 'lines' && (
            <TransactionBrowser
              transactions={transactions}
              symbols={symbols}
              removeTransactionsAt={removeTransactionsAt}
            />
          )}
          {panel === 'history' &&
            imports.map((rec) => (
              <Row
                key={rec.id}
                title={rec.fileName}
                note={`${ACCOUNTS.find((a) => a.kind === rec.account)?.shortLabel ?? rec.account}, ${formatSyncTime(rec.importedAt)}`}
                value={rec.added ? `+${rec.added}` : '0'}
                valueNote={`sur ${rec.linesInFile} lue${rec.linesInFile > 1 ? 's' : ''}`}
              />
            ))}
          {panel === 'files' && <SupportedData />}
          {panel === 'reset' && <Reset drive={drive} resetData={resetData} />}
        </Sheet>
      )}
    </>
  )
}

function Reset({ drive, resetData }: Pick<DataPageProps, 'drive' | 'resetData'>) {
  const close = useCloseSheet()
  return (
    <>
      <p className="text-muted mb-5">
        {drive.status === 'off' || drive.status === 'unavailable'
          ? "Tout l'historique de ce navigateur sera effacé. Exporte d'abord une sauvegarde si tu veux pouvoir revenir en arrière."
          : 'Ce navigateur sera vidé. La copie Google Drive reste intacte et pourra le remplir de nouveau : désactive d’abord la synchro pour repartir de zéro.'}
      </p>
      <div className="flex gap-2">
        <button
          onClick={() => {
            resetData()
            close()
          }}
          className="btn btn-danger flex-1"
        >
          Oui, tout effacer
        </button>
        <button onClick={close} className="btn flex-1">
          Annuler
        </button>
      </div>
    </>
  )
}
