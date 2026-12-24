import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePortfolio, type ImportOutcome, type Scope } from './hooks/usePortfolio'
import { useDiscreet } from './hooks/useDiscreet'
import { useGoal } from './hooks/useGoal'
import { useRoute } from './hooks/useRoute'
import { useTheme } from './hooks/useTheme'
import { ACCOUNTS, BROKER_KINDS, SAVINGS_KINDS, type Position } from './types'
import { brokerCash } from './parsers/savingsManual'
import { DataPage } from './pages/Data'
import { GoldPage } from './pages/Gold'
import { InvestmentsPage } from './pages/Investments'
import { LoansPage } from './pages/Loans'
import { SavingsPage } from './pages/Savings'
import { WealthPage } from './pages/Wealth'
import { DriveIcon } from './components/DriveIcon'
import { AddSheet } from './components/entry/AddSheet'
import { FileDrop } from './components/entry/FileDrop'
import { PositionSheet } from './components/PositionSheet'
import { PriceNotice } from './components/PriceStatus'
import { BottomNav, MoreSheet, TopNav } from './components/shell/Navigation'
import { SearchSheet } from './components/shell/SearchSheet'
import { Welcome } from './components/shell/Welcome'
import { SyncPrompt } from './components/SyncPrompt'
import { Outcome } from './components/ui/Form'
import { Icon } from './components/ui/Icon'
import { IconDisc, Row } from './components/ui/Row'
import { formatSyncTime } from './utils/dates'
import { shareColors } from './utils/shares'
import { dayMoves } from './utils/today'

// AGPL §13: a modified version offered to users must point to its own source.
const SOURCE_URL = 'https://github.com/EdouardLexx/portfolio-tracker'

export default function App() {
  const { page, go } = useRoute()
  const [scope, setScope] = useState<Scope>('all')
  const { isDark, toggle: toggleTheme } = useTheme()
  const { discreet, toggle: toggleDiscreet } = useDiscreet()
  const { goal, setGoal } = useGoal()
  const [panel, setPanel] = useState<'add' | 'search' | 'more' | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [dropped, setDropped] = useState<ImportOutcome | null>(null)

  const p = usePortfolio(scope)
  const { drive, prices, importFiles, allPositions, currentTransactions, quotes } = p
  const empty = !p.allTransactions.length && !p.loans.length

  const wealthDay = useMemo(
    () => dayMoves(allPositions, quotes, currentTransactions),
    [allPositions, quotes, currentTransactions]
  )
  const scopeDay = useMemo(
    () => dayMoves(p.positions, quotes, p.transactions),
    [p.positions, quotes, p.transactions]
  )

  // Given out over the whole portfolio, whatever account is on screen.
  const colors = useMemo(
    () => shareColors(allPositions.filter((x) => !SAVINGS_KINDS.includes(x.account))),
    [allPositions]
  )

  // Only offer scopes that actually hold something, plus the combined view.
  const scopes: { id: Scope; label: string }[] = [
    { id: 'all', label: 'Tout' },
    ...ACCOUNTS.filter(
      (a) => !SAVINGS_KINDS.includes(a.kind) && p.accountsPresent.includes(a.kind)
    ).map((a) => ({ id: a.kind as Scope, label: a.shortLabel })),
  ]

  const open = useCallback((position: Position) => setSelected(position.key), [])
  const close = useCallback(() => setPanel(null), [])
  const detail = selected ? allPositions.find((x) => x.key === selected) : undefined

  const importDropped = useCallback(
    async (files: File[]) => {
      setPanel(null)
      setDropped({ ok: true, added: 0, warnings: [], message: 'Lecture des fichiers…' })
      setDropped(
        await importFiles(files).catch((err: unknown) => ({
          ok: false,
          warnings: [],
          message: err instanceof Error ? err.message : 'Lecture des fichiers impossible.',
        }))
      )
    },
    [importFiles]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSelected(null)
        setPanel((now) => (now === 'search' ? null : 'search'))
      }
    }
    // The back button leaves nothing open over the page it goes to.
    const onPage = () => {
      setPanel(null)
      setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', onPage)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', onPage)
    }
  }, [])

  const syncShown = drive.status !== 'unavailable'
  const syncLabel =
    drive.status === 'off'
      ? 'Connecter Google Drive'
      : drive.status === 'syncing'
        ? 'Synchronisation…'
        : drive.status === 'error'
          ? 'Erreur de synchro, réessayer'
          : drive.pending
            ? 'Modifications à envoyer sur Drive'
            : drive.status === 'synced'
              ? `Synchronisé ${formatSyncTime(drive.lastSyncAt)}`
              : 'Se reconnecter à Drive'
  const syncAlert =
    drive.status === 'error' || drive.status === 'signed-out' || (syncShown && drive.pending)

  const discreetLabel = discreet ? 'Afficher les montants' : 'Masquer les montants'
  const themeLabel = isDark ? 'Passer en clair' : 'Passer en sombre'

  function renderPage() {
    if (page === 'epargne') {
      return (
        <SavingsPage
          transactions={p.allTransactions}
          savings={p.savings}
          savingsRate={p.savingsRate}
          addSavingsDeposit={p.addSavingsDeposit}
          addCashMovement={p.addCashMovement}
          setBrokerCash={p.setBrokerCash}
          setSavingsBalance={p.setSavingsBalance}
          removeTransaction={p.removeTransaction}
        />
      )
    }
    if (page === 'or') {
      return (
        <GoldPage
          transactions={p.allTransactions}
          positions={allPositions}
          goldSpotUSD={p.goldSpotUSD}
          usdRate={p.rates.USD}
          meltValueEUR={p.meltValueEUR}
          addGoldEntry={p.addGoldEntry}
          removeTransaction={p.removeTransaction}
          onSelect={open}
        />
      )
    }
    if (page === 'emprunts') {
      return <LoansPage loans={p.loans} saveLoan={p.saveLoan} removeLoan={p.removeLoan} />
    }
    if (page === 'donnees') {
      return (
        <DataPage
          transactions={p.allTransactions}
          positions={allPositions}
          imports={p.imports}
          symbols={p.symbols}
          unresolvedIsins={p.unresolvedIsins}
          importFiles={importFiles}
          removeTransactionsAt={p.removeTransactionsAt}
          setLineSymbol={p.setLineSymbol}
          exportBackup={p.exportBackup}
          restoreBackup={p.restoreBackup}
          drive={drive}
          resetData={p.resetData}
        />
      )
    }

    if (empty || (page === 'placements' && !p.summary && scope === 'all')) {
      return <Welcome importFiles={importFiles} drive={drive} onAdd={() => setPanel('add')} />
    }
    // Without a single price yet, a total would only show what is missing.
    if (prices.pending) {
      return (
        <div role="status" className="grid lg:grid-cols-6 gap-4 lg:gap-5" aria-label="Lecture des cours">
          <div className="lg:col-span-4 card h-100 motion-safe:animate-pulse" />
          <div className="lg:col-span-2 card h-100 motion-safe:animate-pulse" />
        </div>
      )
    }
    if (page === 'placements' && p.summary) {
      return (
        <InvestmentsPage
          scope={scope}
          scopes={scopes}
          onScope={setScope}
          summary={p.summary}
          positions={p.positions}
          transactions={p.transactions}
          market={p.marketHistory}
          spHistory={p.spHistory}
          ndxHistory={p.ndxHistory}
          day={scopeDay}
          colors={colors}
          onSelect={open}
          cash={
            scope !== 'all' && BROKER_KINDS.includes(scope)
              ? brokerCash(p.allTransactions, scope)
              : null
          }
          setBrokerCash={p.setBrokerCash}
        />
      )
    }
    if (page === 'placements') {
      return (
        <div>
          <p className="mb-4">Ce compte ne contient plus rien.</p>
          <button onClick={() => setScope('all')} className="btn">
            Voir tous les comptes
          </button>
        </div>
      )
    }
    return (
      <WealthPage
        transactions={p.wealthTransactions}
        positions={allPositions}
        market={p.marketHistory}
        colors={colors}
        loans={p.loans}
        day={wealthDay}
        goal={goal}
        setGoal={setGoal}
        onSelect={open}
        go={go}
      />
    )
  }

  const nav = { page, go, alert: prices.unpriced.length > 0 && !prices.loading }

  return (
    <div className="min-h-dvh flex flex-col">
      <a
        href="#contenu"
        onClick={(e) => {
          // The address after `#` is the page: only move the focus.
          e.preventDefault()
          document.getElementById('contenu')?.focus()
        }}
        className="btn btn-primary absolute left-2 -top-20 focus:top-2 z-50"
      >
        Aller au contenu
      </a>

      <header className="glass sticky top-0 z-30">
        <div className="page w-full flex items-center justify-between h-15 lg:h-18 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <button
            onClick={() => go('patrimoine')}
            aria-label="Portefeuille, retour au patrimoine"
            className="flex items-center min-h-11 min-w-11 justify-self-start"
          >
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="w-8 h-8" />
          </button>
          <TopNav {...nav} />
          <div className="flex items-center justify-self-end -mr-2.5 lg:mr-0">
            <button
              onClick={() => setPanel('search')}
              aria-label="Rechercher"
              title="Rechercher (Ctrl K)"
              className="btn btn-quiet btn-icon"
            >
              <Icon name="search" />
            </button>
            <button
              onClick={toggleDiscreet}
              aria-pressed={discreet}
              aria-label="Masquer les montants"
              title={discreetLabel}
              className="btn btn-quiet btn-icon"
            >
              <Icon name={discreet ? 'eyeOff' : 'eye'} />
            </button>
            {syncShown && (
              <button
                onClick={drive.syncNow}
                disabled={drive.status === 'syncing'}
                aria-label={syncLabel}
                title={syncLabel}
                className="btn btn-quiet btn-icon relative"
              >
                <DriveIcon
                  className={`w-5 h-5 ${drive.status === 'syncing' ? 'motion-safe:animate-pulse' : ''}`}
                />
                {syncAlert && (
                  <span
                    className={`absolute top-2 right-2 w-2 h-2 rounded-full ${
                      drive.status === 'error' ? 'bg-loss' : 'bg-gold'
                    }`}
                  />
                )}
              </button>
            )}
            <button
              onClick={() => setPanel('more')}
              aria-label="Réglages"
              title="Réglages"
              className="btn btn-quiet btn-icon hidden! lg:inline-flex!"
            >
              <Icon name="more" />
            </button>
            <button
              onClick={() => setPanel('add')}
              className="btn btn-primary ml-2 hidden! lg:inline-flex!"
            >
              <Icon name="add" className="w-4.5 h-4.5" />
              Ajouter
            </button>
          </div>
        </div>
      </header>

      <main id="contenu" tabIndex={-1} className="page w-full flex-1 pt-2 lg:pt-4 pb-8 outline-none">
        {p.allTransactions.length > 0 && page !== 'emprunts' && (
          <PriceNotice prices={prices} onFix={() => go('donnees')} />
        )}
        {/* A new page fades in; the frame around it does not move. */}
        <div key={page} className="appear">
          {renderPage()}
        </div>
      </main>

      <footer className="page w-full pb-28 lg:pb-8 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[0.8125rem] text-muted">
        <span>Version {__APP_VERSION__}, © 2026 EdouardLexx</span>
        <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="hover:text-ink">
          Code source (AGPL-3.0)
        </a>
        <a
          href={`${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`}
          target="_blank"
          className="hover:text-ink"
        >
          Licences
        </a>
        <a
          href={`${import.meta.env.BASE_URL}confidentialite.html`}
          target="_blank"
          className="hover:text-ink"
        >
          Confidentialité
        </a>
      </footer>

      <BottomNav {...nav} onAdd={() => setPanel('add')} onMore={() => setPanel('more')} />

      {panel === 'more' && (
        <MoreSheet go={go} alert={nav.alert} onClose={close}>
          <Row
            lead={<IconDisc name={isDark ? 'sun' : 'moon'} />}
            title={themeLabel}
            onClick={toggleTheme}
          />
          {p.allTransactions.length > 0 && (
            <Row
              lead={<IconDisc name="refresh" />}
              title="Actualiser les cours"
              note={
                prices.loading
                  ? 'Lecture en cours…'
                  : prices.at
                    ? `Lus ${formatSyncTime(prices.at)}`
                    : 'Pas encore lus'
              }
              onClick={prices.refresh}
            />
          )}
        </MoreSheet>
      )}
      {panel === 'add' && (
        <AddSheet
          onClose={close}
          onLoan={() => {
            close()
            go('emprunts')
          }}
          importFiles={importFiles}
          addSavingsDeposit={p.addSavingsDeposit}
          addCashMovement={p.addCashMovement}
          addGoldEntry={p.addGoldEntry}
          meltValueEUR={p.meltValueEUR}
        />
      )}
      {panel === 'search' && (
        <SearchSheet
          positions={allPositions}
          onSelect={open}
          go={go}
          onClose={close}
          commands={[
            { label: 'Ajouter', icon: 'add', run: () => setPanel('add') },
            { label: discreetLabel, icon: discreet ? 'eye' : 'eyeOff', run: toggleDiscreet },
            { label: themeLabel, icon: isDark ? 'sun' : 'moon', run: toggleTheme },
            { label: 'Actualiser les cours', icon: 'refresh', run: prices.refresh },
          ]}
        />
      )}
      {detail && (
        <PositionSheet
          key={detail.key}
          position={detail}
          transactions={currentTransactions}
          onClose={() => setSelected(null)}
        />
      )}
      <FileDrop onFiles={importDropped} />

      <div className="fixed z-40 inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:left-auto sm:w-104 lg:bottom-6 lg:right-6 grid gap-3 pointer-events-none *:pointer-events-auto">
        {dropped && (
          <div className="relative rounded-3xl bg-surface shadow-[0_8px_40px_rgb(10_12_18/0.18)] p-2 appear">
            <Outcome outcome={dropped} className="pr-12!" />
            <button
              onClick={() => setDropped(null)}
              aria-label="Fermer"
              className="btn btn-quiet btn-icon absolute top-2 right-2"
            >
              <Icon name="close" />
            </button>
          </div>
        )}
        {syncShown && <SyncPrompt drive={drive} />}
      </div>
    </div>
  )
}
