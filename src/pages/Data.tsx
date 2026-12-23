import { useState } from 'react'
import type { Transaction, ImportRecord, Position, SymbolInfo } from '../types'
import type { ImportOutcome } from '../hooks/usePortfolio'
import type { DriveSync } from '../hooks/useDriveSync'
import type { Backup } from '../utils/backup'
import { formatDate } from '../utils/dates'
import { ImportZone } from '../components/entry/ImportZone'
import { PageHead } from '../components/ui/Section'
import { AccountBadge, Card } from '../components/datapage/Card'
import { BackupCard } from '../components/datapage/BackupCard'
import { SupportedData } from '../components/datapage/SupportedData'
import { SymbolsCard } from '../components/datapage/SymbolsCard'
import { SyncCard } from '../components/datapage/SyncCard'
import { TransactionBrowser } from '../components/datapage/TransactionBrowser'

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
  const [confirmReset, setConfirmReset] = useState(false)

  const dates = transactions.map((tx) => tx.date).sort()
  const orders = new Set(transactions.map((tx) => tx.orderRef)).size

  return (
    <>
      <PageHead title="Données">
        {dates.length > 0 && (
          <p className="text-muted">
            {transactions.length} ligne{transactions.length > 1 ? 's' : ''}, {orders} ordre
            {orders > 1 ? 's' : ''}, du {formatDate(dates[0])} au{' '}
            {formatDate(dates[dates.length - 1])}
          </p>
        )}
      </PageHead>

      <div className="space-y-10">
        <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-x-12 gap-y-10 items-start">
          <div className="space-y-10 min-w-0">
            <Card title="Importer des relevés">
              <ImportZone importFiles={importFiles} />
              <SupportedData />
            </Card>
            <SymbolsCard
              transactions={transactions}
              positions={positions}
              symbols={symbols}
              unresolvedIsins={unresolvedIsins}
              setLineSymbol={setLineSymbol}
            />
          </div>
          <div className="space-y-10 min-w-0">
            <SyncCard drive={drive} />
            <BackupCard exportBackup={exportBackup} restoreBackup={restoreBackup} />
          </div>
        </div>

        {transactions.length > 0 && (
          <TransactionBrowser
            transactions={transactions}
            symbols={symbols}
            removeTransactionsAt={removeTransactionsAt}
          />
        )}

      {imports.length > 0 && (
        <Card title="Historique des imports">
          <div className="overflow-x-auto">
            <table className="data">
              <thead>
                <tr>
                  <th>Fichier</th>
                  <th>Compte</th>
                  <th>Date</th>
                  <th className="num">Lues</th>
                  <th className="num">Ajoutées</th>
                  <th className="num">Doublons</th>
                </tr>
              </thead>
              <tbody>
                {imports.map((rec) => (
                  <tr
                    key={rec.id}
                  >
                    <td className="py-2 font-medium text-ink max-w-[260px] truncate">
                      {rec.fileName}
                    </td>
                    <td className="py-2">
                      <AccountBadge kind={rec.account} />
                    </td>
                    <td className="py-2 text-muted whitespace-nowrap">
                      {new Date(rec.importedAt).toLocaleString('fr-FR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </td>
                    <td className="py-2 text-right text-muted">
                      {rec.linesInFile}
                    </td>
                    <td
                      className={`py-2 text-right font-medium ${
                        rec.added ? 'text-gain' : 'text-muted'
                      }`}
                    >
                      {rec.added ? `+${rec.added}` : '0'}
                    </td>
                    <td className="py-2 text-right text-muted">
                      {rec.duplicates}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

        <Card title="Repartir de zéro">
        <div className="flex flex-wrap items-center gap-3">
          {confirmReset ? (
            <>
              <span className="text-loss">
                {drive.status === 'off' || drive.status === 'unavailable'
                  ? "Effacer tout l'historique importé et repartir du fichier initial ?"
                  : 'Effacer ce navigateur ? La copie Google Drive reste intacte et pourra le remplir de nouveau : désactive d’abord la synchro pour repartir de zéro.'}
              </span>
              <button
                onClick={() => {
                  resetData()
                  setConfirmReset(false)
                }}
                className="btn btn-small btn-danger"
              >
                Oui, tout effacer
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="btn btn-small"
              >
                Annuler
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="btn btn-small btn-danger"
            >
              Réinitialiser les données
            </button>
          )}
        </div>
        </Card>
      </div>
    </>
  )
}
