import { useRef, useState } from 'react'
import type { Transaction, ImportRecord, Position, SymbolInfo } from '../types'
import type { ImportOutcome } from '../hooks/usePortfolio'
import type { DriveSync } from '../hooks/useDriveSync'
import type { Backup } from '../utils/backup'
import { costOf } from '../utils/cost'
import { formatDate } from '../utils/dates'
import { formatEUR } from '../utils/formatters'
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
  const fileRef = useRef<HTMLInputElement>(null)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  async function handleFiles(list: FileList | null) {
    const files = list ? [...list] : []
    if (!files.length) return

    setBusy(true)
    setOutcome(null)
    try {
      setOutcome(await importFiles(files))
    } catch (err) {
      setOutcome({
        ok: false,
        warnings: [],
        message:
          err instanceof Error ? err.message : 'Lecture des fichiers impossible.',
      })
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const dates = transactions.map((tx) => tx.date).sort()
  const orders = new Set(transactions.map((tx) => tx.orderRef)).size
  const invested = transactions.reduce((s, tx) => s + costOf(tx), 0)

  return (
    <div className="space-y-6">
      <Card title="Importer des relevés">
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          Dépose un ou plusieurs relevés : le format et le compte sont reconnus
          au contenu du fichier (la liste est juste en dessous). Les lignes déjà
          enregistrées sont ignorées, donc ré-importer un fichier ne crée jamais
          de doublon.
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            handleFiles(e.dataTransfer.files)
          }}
          className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl py-10 px-4 cursor-pointer transition-colors ${
            dragging
              ? 'border-blue-400 dark:border-blue-500 bg-blue-50 dark:bg-blue-950'
              : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800'
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.pdf,text/csv,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <span className="text-3xl">📄</span>
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {busy
              ? 'Import en cours…'
              : 'Choisir des fichiers ou les déposer ici'}
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            CSV DEGIRO, Trade Republic, Ledger, Livret A · PDF Boursorama · plusieurs à la fois
          </span>
        </label>

        {outcome && (
          <div
            className={`mt-4 rounded-lg px-4 py-3 text-sm ${
              outcome.ok
                ? outcome.added
                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                  : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300'
            }`}
          >
            <p>{outcome.message}</p>
            {outcome.warnings.length > 0 && (
              <ul className="mt-2 space-y-1 text-amber-700 dark:text-amber-400">
                {outcome.warnings.map((w) => (
                  <li key={w}>· {w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <SupportedData />

      <SymbolsCard
        transactions={transactions}
        positions={positions}
        symbols={symbols}
        unresolvedIsins={unresolvedIsins}
        setLineSymbol={setLineSymbol}
      />

      <Card
        title="Données enregistrées"
        aside={
          <span className="text-sm text-gray-500 dark:text-gray-400">
            conservées dans ce navigateur
          </span>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
          {[
            ['Lignes', String(transactions.length)],
            ['Ordres', String(orders)],
            ['Titres', String(positions.length)],
            [
              transactions.some((tx) => tx.quantity < 0) ? 'Investi, net des ventes' : 'Investi',
              formatEUR(invested),
            ],
          ].map(([label, value]) => (
            <div key={label} className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{label}</p>
              <p className="text-lg font-bold text-gray-900 dark:text-gray-100">{value}</p>
            </div>
          ))}
        </div>

        {dates.length > 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
            Historique du {formatDate(dates[0])} au {formatDate(dates[dates.length - 1])}.
          </p>
        )}

        <div className="border-t border-gray-100 dark:border-gray-800 pt-4 flex flex-wrap items-center gap-3">
          {confirmReset ? (
            <>
              <span className="text-sm text-red-700 dark:text-red-300">
                {drive.status === 'off' || drive.status === 'unavailable'
                  ? "Effacer tout l'historique importé et repartir du fichier initial ?"
                  : 'Effacer ce navigateur ? La copie Google Drive reste intacte et pourra le remplir de nouveau : désactive d’abord la synchro pour repartir de zéro.'}
              </span>
              <button
                onClick={() => {
                  resetData()
                  setConfirmReset(false)
                  setOutcome(null)
                }}
                className="px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white dark:text-gray-900 hover:bg-red-700"
              >
                Oui, tout effacer
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-sm rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                Annuler
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="px-3 py-1.5 text-sm rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
            >
              Réinitialiser les données
            </button>
          )}
        </div>
      </Card>

      <SyncCard drive={drive} />

      <BackupCard exportBackup={exportBackup} restoreBackup={restoreBackup} />

      {imports.length > 0 && (
        <Card title="Historique des imports">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 dark:text-gray-400 text-left border-b border-gray-100 dark:border-gray-800">
                  <th className="pb-2 font-medium">Fichier</th>
                  <th className="pb-2 font-medium">Compte</th>
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium text-right">Lues</th>
                  <th className="pb-2 font-medium text-right">Ajoutées</th>
                  <th className="pb-2 font-medium text-right">Doublons</th>
                </tr>
              </thead>
              <tbody>
                {imports.map((rec) => (
                  <tr
                    key={rec.id}
                    className="border-b border-gray-50 dark:border-gray-800 last:border-0"
                  >
                    <td className="py-2 font-medium text-gray-900 dark:text-gray-100 max-w-[260px] truncate">
                      {rec.fileName}
                    </td>
                    <td className="py-2">
                      <AccountBadge kind={rec.account} />
                    </td>
                    <td className="py-2 text-gray-600 dark:text-gray-400 whitespace-nowrap">
                      {new Date(rec.importedAt).toLocaleString('fr-FR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </td>
                    <td className="py-2 text-right text-gray-600 dark:text-gray-400 tabular-nums">
                      {rec.linesInFile}
                    </td>
                    <td
                      className={`py-2 text-right font-medium tabular-nums ${
                        rec.added ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400 dark:text-gray-500'
                      }`}
                    >
                      {rec.added ? `+${rec.added}` : '0'}
                    </td>
                    <td className="py-2 text-right text-gray-400 dark:text-gray-500 tabular-nums">
                      {rec.duplicates}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <TransactionBrowser
        transactions={transactions}
        symbols={symbols}
        removeTransactionsAt={removeTransactionsAt}
      />
    </div>
  )
}
