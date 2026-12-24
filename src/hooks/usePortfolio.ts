import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  AccountKind,
  Loan,
  PortfolioSummary,
  Position,
  SymbolInfo,
  Transaction,
} from '../types'
import { SAVINGS_KINDS } from '../types'
import { fetchHistory, fetchInstrument, fetchLivretARate } from '../api/stockApi'
import { parseDegiroCsv } from '../parsers/degiroCsv'
import {
  GOLD_SPOT_SYMBOL,
  buildGoldTransaction,
  coinValueEUR,
  goldQuotes,
  type GoldEntry,
} from '../parsers/goldManual'
import {
  buildCashMovement,
  brokerCashMovement,
  buildSavingsDeposit,
  cashQuotes,
  savingsBalance,
  savingsQuote,
  typeBalance,
  typedInterest,
} from '../parsers/savingsManual'
import { sortTransactionsDesc } from '../parsers/shared'
import { createBackup, mergeBackup, type Backup, type BackupData } from '../utils/backup'
import { buildPositions, buildSummary, filterByAccount } from '../utils/calculations'
import { localToday } from '../utils/dates'
import { formatEUR } from '../utils/formatters'
import { applyImport, parseFile, removeRows, type ParsedFile } from '../utils/importFiles'
import { applySplits } from '../utils/splits'
import { clearAllData, clearLegacyData, loadPortfolio } from '../utils/store'
import { useDriveSync } from './useDriveSync'
import { useMarketData } from './useMarketData'
import { usePortfolioStore } from './usePortfolioStore'

export interface ImportOutcome {
  ok: boolean
  message: string
  warnings: string[]
  added?: number
  duplicates?: number
}

export type Scope = AccountKind | 'all'

const NOT_SAVED: ImportOutcome = {
  ok: false,
  warnings: [],
  message: "Impossible d'enregistrer les données (stockage du navigateur indisponible).",
}

const s = (n: number) => (n > 1 ? 's' : '')

/**
 * `public/Transactions.csv`, a local DEGIRO export used as starting data
 * when nothing is stored yet. Empty when the file does not exist.
 */
async function readBundledCsv(): Promise<Transaction[]> {
  // The online version is built by the CI, where the file never exists.
  if (import.meta.env.VITE_API_BASE) return []
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}Transactions.csv`)
    // Without the file, Vite's SPA fallback answers 200 with index.html.
    if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return []
    const { transactions } = parseDegiroCsv(await res.text(), 'Transactions.csv')
    return sortTransactionsDesc(transactions)
  } catch {
    return []
  }
}

/**
 * The orchestrator: what is stored (`usePortfolioStore`), what the market says
 * (`useMarketData`), what they add up to, and every action of the user.
 */
export function usePortfolio(scope: Scope) {
  const store = usePortfolioStore()
  const { data, commitTransactions, commitImports, commitSymbols, commitLoans, commitSavings } = store
  const { transactions: allTransactions, symbols, savings, loans, imports } = data

  const [savingsRate, setSavingsRate] = useState<{ rate: number; since: string } | null>(null)
  // Without stored data, the bundled CSV (if any) is fetched before anything
  // can be priced.
  const [ready, setReady] = useState(() => allTransactions.length > 0)

  const { market, loading, error, settled, refresh, reset } = useMarketData(
    allTransactions,
    symbols,
    ready,
    commitSymbols
  )
  const { rates, history, fxHistory, spHistory, ndxHistory, splits } = market

  const seedFromBundledCsv = useCallback(() => {
    readBundledCsv().then((seeded) => {
      // The user may have imported something meanwhile: theirs comes first.
      if (seeded.length) commitTransactions((stored) => (stored.length ? stored : seeded))
      setReady(true)
    })
  }, [commitTransactions])

  useEffect(() => {
    clearLegacyData()
    // Published by the Caisse des Dépôts; missing rate is not fatal.
    fetchLivretARate()
      .then(setSavingsRate)
      .catch(() => setSavingsRate(null))
    if (!loadPortfolio().transactions.length) seedFromBundledCsv()
  }, [seedFromBundledCsv])

  // --- What it all adds up to

  /** Every line in today's shares; the stored ones stay as brokers wrote them. */
  const currentTransactions = useMemo(
    () => applySplits(allTransactions, symbols, splits),
    [allTransactions, symbols, splits]
  )

  // The scoped view feeds the Investissements page only, where a savings
  // account has no place — Patrimoine reads everything instead.
  const transactions = useMemo(
    () =>
      filterByAccount(currentTransactions, scope).filter(
        (t) => !SAVINGS_KINDS.includes(t.account)
      ),
    [currentTransactions, scope]
  )

  const goldSpotUSD = market.quotes.find((q) => q.symbol === GOLD_SPOT_SYMBOL)?.price ?? 0

  // Gold coins, the Livret A and cash have no listing: their quotes are built
  // here, so the rest of the code treats them as any other line.
  const quotes = useMemo(() => {
    const coinIds = [
      ...new Set(allTransactions.filter((t) => t.account === 'gold').map((t) => t.symbol!)),
    ]
    const deposits = allTransactions.filter((t) => t.account === 'savings')
    return [
      ...market.quotes,
      ...goldQuotes(coinIds, goldSpotUSD, rates.USD),
      ...(deposits.length
        ? [
            savingsQuote(
              savingsBalance(deposits, savings).balanceEUR,
              deposits.filter((t) => t.quantity > 0).length
            ),
          ]
        : []),
      ...cashQuotes(allTransactions),
    ]
  }, [market.quotes, goldSpotUSD, rates, allTransactions, savings])

  const positions: Position[] = useMemo(
    () => buildPositions(transactions, symbols, quotes, rates),
    [transactions, symbols, quotes, rates]
  )
  const allPositions: Position[] = useMemo(
    () => buildPositions(currentTransactions, symbols, quotes, rates),
    [currentTransactions, symbols, quotes, rates]
  )

  // Kept once everything is sold: the gains made do not vanish with the lines.
  const summary: PortfolioSummary | null = useMemo(
    () => (transactions.length ? buildSummary(positions, transactions) : null),
    [positions, transactions]
  )

  /** With the interest of a typed Livret A balance, which no line carries. */
  const wealthTransactions = useMemo(() => {
    const interest = typedInterest(currentTransactions, savings)
    return interest ? [...currentTransactions, interest] : currentTransactions
  }, [currentTransactions, savings])

  const accountsPresent = useMemo(
    () => [...new Set(allTransactions.map((t) => t.account))],
    [allTransactions]
  )

  const unresolvedIsins = useMemo(
    () =>
      [...new Set(allTransactions.filter((t) => !t.symbol).map((t) => t.isin))].filter(
        (isin) => isin && !symbols[isin]
      ),
    [allTransactions, symbols]
  )

  // --- Actions

  const importFiles = useCallback(
    async (files: File[]): Promise<ImportOutcome> => {
      const parsed: ParsedFile[] = []
      for (const file of files) parsed.push(await parseFile(file))
      const warnings = parsed.flatMap((f) => f.result.warnings)
      const linesRead = parsed.reduce((sum, f) => sum + f.result.transactions.length, 0)

      // Applied to what is stored now: reading the files took time.
      let done = applyImport(loadPortfolio().transactions, parsed)
      if (!linesRead && !done.replaced) {
        return {
          ok: false,
          warnings,
          message: warnings[0] ?? 'Aucune transaction lisible dans le ou les fichiers fournis.',
        }
      }
      const saved = commitTransactions((stored) => {
        done = applyImport(stored, parsed)
        return done.transactions
      })
      if (!saved) return { ...NOT_SAVED, warnings }
      commitImports(done.records)
      // Imported statements are authoritative; drop any typed balance.
      if (done.savingsImported) commitSavings(null)
      setReady(true)

      const { added, duplicates, replaced, openingEUR } = done
      return {
        ok: true,
        added,
        duplicates,
        warnings: openingEUR
          ? [
              ...warnings,
              `Le relevé du Livret A ne remonte pas à son ouverture : ${formatEUR(openingEUR)} de solde antérieur sont gardés comme solde de départ.`,
            ]
          : warnings,
        message:
          (added
            ? `${added} transaction${s(added)} ajoutée${s(added)} sur ${linesRead} lue${s(linesRead)}, ${duplicates} déjà connue${s(duplicates)}.`
            : duplicates
              ? `Aucune nouveauté : les ${duplicates} transaction${s(duplicates)} lue${s(duplicates)} étaient déjà enregistrées.`
              : 'Aucun titre encore détenu dans ce fichier.') +
          (replaced
            ? ` ${replaced} ancienne${s(replaced)} ligne${s(replaced)} remplacée${s(replaced)} par la version du fichier.`
            : ''),
      }
    },
    [commitTransactions, commitImports, commitSavings]
  )

  /**
   * A line typed by hand is always added: two identical movements on the same
   * day are two movements, unlike two identical lines of a re-imported file.
   */
  const addLine = useCallback(
    (tx: Transaction, message: string): ImportOutcome => {
      if (!commitTransactions((stored) => sortTransactionsDesc([tx, ...stored]))) return NOT_SAVED
      setReady(true)
      return { ok: true, added: 1, warnings: [], message }
    },
    [commitTransactions]
  )

  /** Current melt value of one coin, zero while the gold price is unknown. */
  const meltValueEUR = useCallback(
    (coinId: string) => coinValueEUR(coinId, goldSpotUSD, rates.USD),
    [goldSpotUSD, rates]
  )

  const addGoldEntry = useCallback(
    async (entry: GoldEntry): Promise<ImportOutcome> => {
      let unitPrice = 0
      if (!entry.totalPaidEUR) {
        // Price the purchase at the gold price of that day, unless a real
        // amount paid was given — coins usually carry a dealer premium.
        try {
          const [spot, fx] = await Promise.all([
            fetchHistory(GOLD_SPOT_SYMBOL, entry.date),
            fetchHistory('EURUSD=X', entry.date),
          ])
          unitPrice = coinValueEUR(entry.coinId, spot[0]?.close ?? 0, fx[0]?.close)
        } catch {
          /* handled below, with a day that has no price yet */
        }
        // Bought today, before the first price of the day.
        if (!unitPrice && entry.date === localToday()) unitPrice = meltValueEUR(entry.coinId)
        if (!unitPrice) {
          return {
            ok: false,
            warnings: [],
            message:
              "Cours de l'or indisponible à cette date : indique le montant payé. Rien n'a été enregistré.",
          }
        }
      }
      return addLine(
        buildGoldTransaction(entry, unitPrice),
        `${entry.quantity} pièce${s(entry.quantity)} ajoutée${s(entry.quantity)}.`
      )
    },
    [addLine, meltValueEUR]
  )

  const addSavingsDeposit = useCallback(
    (date: string, amountEUR: number, kind: 'deposit' | 'opening' = 'deposit'): ImportOutcome => {
      const opening = kind === 'opening'
      const outcome = addLine(
        buildSavingsDeposit(date, amountEUR, kind),
        opening ? 'Solde de départ enregistré.' : 'Mouvement enregistré.'
      )
      // The opening movement now carries the balance: a typed one would
      // otherwise be read as interest on top of it.
      if (outcome.ok && opening) commitSavings(null)
      return outcome
    },
    [addLine, commitSavings]
  )

  const addCashMovement = useCallback(
    (date: string, amountEUR: number) =>
      addLine(buildCashMovement(date, amountEUR), 'Mouvement enregistré.'),
    [addLine]
  )

  /** Sets what is waiting at a broker, as its site shows it. */
  const setBrokerCash = useCallback(
    (broker: AccountKind, balanceEUR: number) =>
      void commitTransactions((stored) => {
        const move = brokerCashMovement(stored, broker, balanceEUR)
        return move ? sortTransactionsDesc([move, ...stored]) : stored
      }),
    [commitTransactions]
  )

  const setSavingsBalance = useCallback(
    (balanceEUR: number) => commitSavings(typeBalance(loadPortfolio().transactions, balanceEUR)),
    [commitSavings]
  )

  /** Adds the loan, or replaces the one with the same id. */
  const saveLoan = useCallback(
    (loan: Loan): boolean =>
      commitLoans((stored) =>
        stored.some((l) => l.id === loan.id)
          ? stored.map((l) => (l.id === loan.id ? loan : l))
          : [...stored, loan]
      ),
    [commitLoans]
  )

  const removeLoan = useCallback(
    (id: string) => void commitLoans((stored) => stored.filter((l) => l.id !== id)),
    [commitLoans]
  )

  /** Deletes exact rows, addressed by their position in `allTransactions`. */
  const removeTransactionsAt = useCallback(
    (indices: number[]) => {
      if (indices.length) commitTransactions((stored) => removeRows(stored, allTransactions, indices))
    },
    [allTransactions, commitTransactions]
  )

  const removeTransaction = useCallback(
    (id: string) => {
      // Split fills of one order share an id on purpose (that is how the
      // dedup counts them), so only the first match is dropped here.
      const index = allTransactions.findIndex((t) => t.id === id)
      if (index >= 0) removeTransactionsAt([index])
    },
    [allTransactions, removeTransactionsAt]
  )

  /**
   * Ties a line to the listing the user names, once Yahoo has quoted it; an
   * empty symbol hands the choice back to the lookup.
   */
  const setLineSymbol = useCallback(
    async (key: string, symbol: string): Promise<string | null> => {
      if (!symbol) {
        commitSymbols(({ [key]: _dropped, ...rest }) => rest)
        return null
      }
      try {
        const info = await fetchInstrument(symbol)
        if (!info.price) return `Yahoo Finance ne donne pas de cours pour ${symbol}.`
        const chosen: SymbolInfo = {
          isin: key,
          symbol: info.symbol,
          currency: info.currency,
          name: info.name,
          manual: true,
        }
        commitSymbols((stored) => ({ ...stored, [key]: chosen }))
        return null
      } catch {
        return `Yahoo Finance ne connaît pas « ${symbol} », ou ne répond pas pour le moment.`
      }
    },
    [commitSymbols]
  )

  // --- Backup and sync

  const { replaceAll } = store
  const applyData = useCallback(
    (next: BackupData): boolean => {
      if (!replaceAll(next)) return false
      setReady(true)
      return true
    },
    [replaceAll]
  )

  const drive = useDriveSync(data, applyData, ready)

  /** Everything stored, as a file-ready backup. */
  const exportBackup = useCallback((): Backup => createBackup(loadPortfolio()), [])

  /** Merge adds what this device lacks; replace mirrors the file exactly. */
  const restoreBackup = useCallback(
    (backup: Backup, mode: 'merge' | 'replace'): ImportOutcome => {
      const merge = mode === 'merge' ? mergeBackup(loadPortfolio(), backup.data) : null
      const next = merge ? merge.data : backup.data
      if (!applyData(next)) return NOT_SAVED

      if (!merge) {
        const n = next.transactions.length
        const l = next.loans.length
        return {
          ok: true,
          warnings: [],
          message: `Sauvegarde restaurée : ${n} ligne${s(n)} et ${l} emprunt${s(l)}.`,
        }
      }
      const { addedTransactions: a, knownTransactions: k, addedLoans: l } = merge
      return {
        ok: true,
        added: a + l,
        duplicates: k,
        warnings: [],
        message: `Fusion terminée : ${a} ligne${s(a)} ajoutée${s(a)}, ${k} déjà présente${s(k)}, ${l} emprunt${s(l)} ajouté${s(l)}.`,
      }
    },
    [applyData]
  )

  const { forgetBase } = drive
  const resetData = useCallback(() => {
    // The Drive copy is not wiped with this device: without a base, the next
    // sync brings it back in full instead of reading the reset as deletions.
    forgetBase()
    replaceAll({ transactions: [], imports: [], symbols: {}, savings: null, loans: [] })
    clearAllData()
    reset()
    setReady(false)
    seedFromBundledCsv()
  }, [replaceAll, reset, seedFromBundledCsv, forgetBase])

  // --- State of the prices

  const listed = allPositions.filter((p) => !SAVINGS_KINDS.includes(p.account))
  const quotedAt = new Map(market.quotes.map((q) => [q.symbol, q.at]))
  const prices = {
    /** Last successful reading, empty if there never was one. */
    at: market.at,
    loading,
    error,
    refresh,
    /** Nothing to show yet: the very first prices are on their way. */
    pending: !settled && !market.at && allTransactions.some((t) => !SAVINGS_KINDS.includes(t.account)),
    /** Left out of the totals. */
    unpriced: listed.filter((p) => !p.priced),
    /** Valued at an older price, for want of a fresh one. */
    outdated: listed.flatMap((p) => {
      const at = quotedAt.get(p.ticker)
      return p.priced && at && at < market.at ? [{ position: p, at }] : []
    }),
  }

  /** One object for every curve, so they all recompute at the same moments. */
  const marketHistory = useMemo(
    () => ({ history, fxHistory, rates, symbols }),
    [history, fxHistory, rates, symbols]
  )

  return {
    allTransactions,
    currentTransactions,
    transactions,
    wealthTransactions,
    positions,
    allPositions,
    summary,
    marketHistory,
    quotes: market.quotes,
    spHistory,
    ndxHistory,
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
    setBrokerCash,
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
  }
}

export type PriceState = ReturnType<typeof usePortfolio>['prices']
