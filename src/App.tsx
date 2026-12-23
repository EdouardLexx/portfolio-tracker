import { useState } from 'react'
import { usePortfolio, type Scope } from './hooks/usePortfolio'
import { useTheme } from './hooks/useTheme'
import { useDiscreet } from './hooks/useDiscreet'
import { ACCOUNTS, SAVINGS_KINDS } from './types'
import { WealthPage } from './pages/Wealth'
import { InvestmentsPage } from './pages/Investments'
import { DataPage } from './pages/Data'
import { GoldPage } from './pages/Gold'
import { SavingsPage } from './pages/Savings'
import { LoansPage } from './pages/Loans'
import { formatSyncTime } from './utils/dates'
import { DriveIcon } from './components/DriveIcon'
import { SyncPrompt } from './components/SyncPrompt'
import { PriceNotice, PriceTime } from './components/PriceStatus'

// AGPL §13: a modified version offered to users must point to its own source.
const SOURCE_URL = 'https://github.com/EdouardLexx/portfolio-tracker'

type Tab = 'wealth' | 'investments' | 'gold' | 'savings' | 'loans' | 'data'

/** `short` is for the bar at the bottom of a phone, six across. */
const TABS: { id: Tab; label: string; short?: string; icon: string }[] = [
  { id: 'wealth', label: 'Patrimoine', icon: '◈' },
  { id: 'investments', label: 'Investissements', short: 'Invest.', icon: '▤' },
  { id: 'gold', label: 'Or', icon: '◉' },
  { id: 'savings', label: 'Épargne', icon: '▬' },
  { id: 'loans', label: 'Emprunts', icon: '⊖' },
  { id: 'data', label: 'Données', icon: '⛁' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('wealth')
  const [scope, setScope] = useState<Scope>('all')
  const { isDark, toggle } = useTheme()
  const { discreet, toggle: toggleDiscreet } = useDiscreet()

  const {
    allTransactions,
    transactions,
    wealthTransactions,
    positions,
    allPositions,
    summary,
    history,
    spHistory,
    ndxHistory,
    fxHistory,
    rates,
    symbols,
    imports,
    accountsPresent,
    unresolvedIsins,
    prices,
    importFiles,
    addGoldEntry,
    addSavingsDeposit,
    addCashMovement,
    setSavingsBalance,
    savings,
    savingsRate,
    loans,
    saveLoan,
    removeLoan,
    removeTransaction,
    removeTransactionsAt,
    setLineSymbol,
    meltValueEUR,
    goldSpotUSD,
    exportBackup,
    restoreBackup,
    drive,
    resetData,
  } = usePortfolio(scope)

  // Only offer scopes that actually hold something, plus the combined view.
  const scopes: { id: Scope; label: string; color?: string }[] = [
    { id: 'all', label: 'Tous les comptes' },
    ...ACCOUNTS.filter(
      (a) => !SAVINGS_KINDS.includes(a.kind) && accountsPresent.includes(a.kind)
    ).map((a) => ({
      id: a.kind as Scope,
      label: a.shortLabel,
      color: a.color,
    })),
  ]

  // Always at hand, top left: one click connects, reconnects or syncs.
  const syncShown = drive.status !== 'unavailable'
  const syncLabel =
    drive.status === 'off'
      ? 'Connecter Google Drive'
      : drive.status === 'syncing'
        ? 'Synchronisation…'
        : drive.pending && drive.status !== 'error'
          ? 'Modifications à envoyer'
          : drive.status === 'synced'
          ? `Synchronisé ${formatSyncTime(drive.lastSyncAt)}`
          : drive.status === 'error'
            ? 'Erreur de synchro, réessayer'
            : 'Se reconnecter à Drive'
  const syncTone =
    drive.status === 'error'
      ? 'text-red-600 dark:text-red-400'
      : drive.status === 'signed-out' || drive.pending
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-gray-600 dark:text-gray-400'

  const loadingPage = (
    <div className="py-24 text-center">
      <div className="w-10 h-10 border-3 border-gray-200 dark:border-gray-700 border-t-blue-500 rounded-full animate-spin mx-auto mb-4" />
      <p className="text-gray-500 dark:text-gray-400">Lecture des cours…</p>
    </div>
  )

  function renderTab() {
    // Without a single price yet, a total would only show what is missing.
    if (prices.pending && (tab === 'wealth' || tab === 'investments')) return loadingPage

    if (tab === 'wealth') {
      return (
        <WealthPage
          transactions={wealthTransactions}
          positions={allPositions}
          history={history}
          fxHistory={fxHistory}
          rates={rates}
          symbols={symbols}
          loans={loans}
          onOpenInvestments={() => setTab('investments')}
        />
      )
    }

    if (tab === 'gold') {
      return (
        <GoldPage
          transactions={allTransactions}
          positions={allPositions}
          goldSpotUSD={goldSpotUSD}
          usdRate={rates.USD}
          meltValueEUR={meltValueEUR}
          addGoldEntry={addGoldEntry}
          removeTransaction={removeTransaction}
        />
      )
    }

    if (tab === 'savings') {
      return (
        <SavingsPage
          transactions={allTransactions}
          savings={savings}
          savingsRate={savingsRate}
          addSavingsDeposit={addSavingsDeposit}
          addCashMovement={addCashMovement}
          setSavingsBalance={setSavingsBalance}
          removeTransaction={removeTransaction}
        />
      )
    }

    if (tab === 'loans') {
      return <LoansPage loans={loans} saveLoan={saveLoan} removeLoan={removeLoan} />
    }

    if (tab === 'data') {
      return (
        <DataPage
          transactions={allTransactions}
          positions={allPositions}
          imports={imports}
          symbols={symbols}
          unresolvedIsins={unresolvedIsins}
          importFiles={importFiles}
          removeTransactionsAt={removeTransactionsAt}
          setLineSymbol={setLineSymbol}
          exportBackup={exportBackup}
          restoreBackup={restoreBackup}
          drive={drive}
          resetData={resetData}
        />
      )
    }

    if (!summary) {
      return (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800 p-8 text-center shadow-sm">
          <p className="text-gray-700 dark:text-gray-300 font-medium mb-2">
            Aucune position
          </p>
          <p className="text-gray-500 dark:text-gray-400 text-sm mb-4">
            {scope === 'all'
              ? 'Importe un relevé pour commencer.'
              : 'Ce compte ne contient aucune position.'}
          </p>
          <button
            onClick={() => setTab('data')}
            className="px-4 py-2 bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 rounded-lg text-sm hover:bg-gray-800 dark:hover:bg-gray-200"
          >
            Aller aux données
          </button>
        </div>
      )
    }

    return (
      <InvestmentsPage
        scope={scope}
        summary={summary}
        positions={positions}
        history={history}
        spHistory={spHistory}
        ndxHistory={ndxHistory}
        fxHistory={fxHistory}
        rates={rates}
        symbols={symbols}
        transactions={transactions}
        onSelectAccount={(account) => setScope(account)}
      />
    )
  }

  const navButton = (t: (typeof TABS)[number]) => (
    <button
      key={t.id}
      onClick={() => setTab(t.id)}
      aria-current={tab === t.id ? 'page' : undefined}
      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors text-left ${
        tab === t.id
          ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-medium'
          : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100'
      }`}
    >
      <span aria-hidden className="w-4 text-center opacity-60">{t.icon}</span>
      <span className="flex-1">{t.label}</span>
      {t.id === 'data' && unresolvedIsins.length > 0 && (
        <span className="bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 text-xs px-1.5 py-0.5 rounded-full">
          {unresolvedIsins.length}
        </span>
      )}
    </button>
  )

  const discreetLabel = discreet ? 'Afficher les montants' : 'Mode discret'
  const themeLabel = isDark ? 'Mode clair' : 'Mode sombre'

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="flex">
        <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 min-h-screen px-3 py-6 sticky top-0 h-screen">
          <div className="px-3 mb-8">
            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
              Portefeuille
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {accountsPresent.length} compte
              {accountsPresent.length > 1 ? 's' : ''}
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
              {rates.USD
                ? `EUR/USD ${rates.USD.toFixed(4)}`
                : 'positions en euros'}
            </p>
            {syncShown && (
              <button
                onClick={drive.syncNow}
                disabled={drive.status === 'syncing'}
                title="Synchroniser avec Google Drive"
                className={`mt-3 -mx-1 w-[calc(100%+0.5rem)] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-60 ${syncTone}`}
              >
                <DriveIcon className={`w-4 h-4 shrink-0 ${drive.status === 'syncing' ? 'animate-pulse' : ''}`} />
                <span className="truncate">{syncLabel}</span>
              </button>
            )}
          </div>

          <nav className="flex flex-col gap-1">
            {TABS.map((t) => navButton(t))}
          </nav>

          <button
            onClick={toggleDiscreet}
            aria-pressed={discreet}
            className={`mt-auto flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100 transition-colors`}
          >
            <span className="w-4 text-center opacity-60">
              {discreet ? '◍' : '◌'}
            </span>
            <span>{discreetLabel}</span>
          </button>

          <button
            onClick={toggle}
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
          >
            <span className="w-4 text-center opacity-60">
              {isDark ? '☀' : '☾'}
            </span>
            <span>{themeLabel}</span>
          </button>
        </aside>

        <div className="flex-1 min-w-0">
          {/* On a phone: tools on top, pages at the bottom, all in sight. */}
          <div className="md:hidden sticky top-0 z-30 flex items-center gap-1 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 pl-4 pr-2 py-1.5">
            <span className="mr-auto text-base font-bold text-gray-900 dark:text-gray-100">
              Portefeuille
            </span>
            {syncShown && (
              <button
                onClick={drive.syncNow}
                disabled={drive.status === 'syncing'}
                className={`w-10 h-10 flex items-center justify-center disabled:opacity-60 ${syncTone}`}
                title={syncLabel}
                aria-label={syncLabel}
              >
                <DriveIcon className={`w-5 h-5 ${drive.status === 'syncing' ? 'animate-pulse' : ''}`} />
              </button>
            )}
            <button
              onClick={toggleDiscreet}
              aria-pressed={discreet}
              className="w-10 h-10 text-lg text-gray-600 dark:text-gray-300"
              title={discreetLabel}
              aria-label={discreetLabel}
            >
              {discreet ? '◍' : '◌'}
            </button>
            <button
              onClick={toggle}
              className="w-10 h-10 text-lg text-gray-600 dark:text-gray-300"
              title={themeLabel}
              aria-label={themeLabel}
            >
              {isDark ? '☀' : '☾'}
            </button>
          </div>

          <div className="max-w-[1500px] mx-auto px-4 sm:px-6 pt-6 md:pt-8 pb-28 md:pb-8">
            <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                {TABS.find((t) => t.id === tab)?.label}
              </h2>
              {allTransactions.length > 0 && <PriceTime prices={prices} />}

              {/* The account filter only makes sense where several accounts
                  are shown side by side. */}
              {tab === 'investments' && (
                <div className="flex flex-wrap gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 w-full xl:w-auto">
                  {scopes.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setScope(s.id)}
                      className={`px-3 py-1.5 text-sm whitespace-nowrap rounded-md transition-colors flex items-center gap-2 ${
                        scope === s.id
                          ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm font-medium'
                          : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                      }`}
                    >
                      {s.color && (
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                      )}
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </header>

            {allTransactions.length > 0 && tab !== 'loans' && (
              <PriceNotice prices={prices} onFix={() => setTab('data')} />
            )}

            {renderTab()}

            <footer className="mt-10 pt-4 border-t border-gray-200 dark:border-gray-800 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400 dark:text-gray-500">
              <span>
                Version {__APP_VERSION__} · © 2026 EdouardLexx · logiciel libre, fourni sans garantie
              </span>
              <a
                href={SOURCE_URL}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-gray-600 dark:hover:text-gray-300"
              >
                Code source (AGPL-3.0)
              </a>
              <a
                href={`${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`}
                target="_blank"
                className="underline hover:text-gray-600 dark:hover:text-gray-300"
              >
                Licences des composants
              </a>
              <a
                href={`${import.meta.env.BASE_URL}confidentialite.html`}
                target="_blank"
                className="underline hover:text-gray-600 dark:hover:text-gray-300"
              >
                Confidentialité
              </a>
            </footer>
          </div>
        </div>
      </div>
      <nav
        aria-label="Pages"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-6 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 pb-[env(safe-area-inset-bottom)]"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id)
              window.scrollTo(0, 0)
            }}
            aria-label={t.label}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`relative flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] leading-tight ${
              tab === t.id
                ? 'text-blue-700 dark:text-blue-300 font-medium'
                : 'text-gray-600 dark:text-gray-400'
            }`}
          >
            <span aria-hidden className="text-lg leading-none">
              {t.icon}
            </span>
            {t.short ?? t.label}
            {t.id === 'data' && unresolvedIsins.length > 0 && (
              <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>
        ))}
      </nav>
      {syncShown && <SyncPrompt drive={drive} />}
    </div>
  )
}
