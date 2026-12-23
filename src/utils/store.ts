import type { Transaction, ImportRecord, SymbolInfo, Loan } from '../types'
import type { SavingsBalance } from '../parsers/savingsManual'
import type { BackupData } from './backup'
import type { MarketSnapshot } from './marketData'
import { upgradeSymbols, upgradeTransactions } from './upgrade'

const KEY_TX = 'portfolio.transactions.v2'
const KEY_IMPORTS = 'portfolio.imports.v2'
const KEY_SYMBOLS = 'portfolio.symbols.v1'
const KEY_SAVINGS = 'portfolio.savings.v1'
const KEY_LOANS = 'portfolio.loans.v1'
const KEY_SYNC = 'portfolio.sync.v1'
const KEY_SYNC_BASE = 'portfolio.syncBase.v1'
const KEY_MARKET = 'portfolio.market.v1'
const LEGACY_KEYS = [
  'portfolio.transactions.v1',
  'portfolio.imports.v1',
  'portfolio.tickerOverrides.v1',
]

/**
 * localStorage can throw outright (private mode, blocked site data), so every
 * read and write is guarded and falls back to an empty value.
 */
function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadTransactions(): Transaction[] | null {
  const stored = read<Transaction[] | null>(KEY_TX, null)
  return Array.isArray(stored) ? upgradeTransactions(stored) : null
}

export function saveTransactions(txs: Transaction[]): boolean {
  return write(KEY_TX, txs)
}

export function loadImports(): ImportRecord[] {
  return read<ImportRecord[]>(KEY_IMPORTS, [])
}

export function saveImports(records: ImportRecord[]): boolean {
  return write(KEY_IMPORTS, records)
}

export function loadSymbols(): Record<string, SymbolInfo> {
  return upgradeSymbols(read<Record<string, SymbolInfo>>(KEY_SYMBOLS, {}))
}

export function saveSymbols(map: Record<string, SymbolInfo>): boolean {
  return write(KEY_SYMBOLS, map)
}

export function loadSavings(): SavingsBalance | null {
  return read<SavingsBalance | null>(KEY_SAVINGS, null)
}

export function saveSavings(balance: SavingsBalance): boolean {
  return write(KEY_SAVINGS, balance)
}

export function clearSavings() {
  try {
    localStorage.removeItem(KEY_SAVINGS)
  } catch {
    /* nothing we can do */
  }
}

export function loadLoans(): Loan[] {
  const stored = read<Loan[] | null>(KEY_LOANS, null)
  return Array.isArray(stored) ? stored : []
}

export function saveLoans(loans: Loan[]): boolean {
  return write(KEY_LOANS, loans)
}

/**
 * Everything the user's portfolio is made of, straight from storage. Another
 * tab may have written since this one last rendered: whoever is about to
 * change something starts from here, not from what is on screen.
 */
export function loadPortfolio(): BackupData {
  return {
    transactions: loadTransactions() ?? [],
    imports: loadImports(),
    symbols: loadSymbols(),
    savings: loadSavings(),
    loans: loadLoans(),
  }
}

/** Calls back when another tab changes the portfolio, or its synced base. */
export function onPortfolioChange(
  changed: () => void,
  keys = [KEY_TX, KEY_IMPORTS, KEY_SYMBOLS, KEY_SAVINGS, KEY_LOANS]
): () => void {
  // No key: the whole storage was cleared.
  const listen = (e: StorageEvent) => {
    if (e.key === null || keys.includes(e.key)) changed()
  }
  window.addEventListener('storage', listen)
  return () => window.removeEventListener('storage', listen)
}

export const onSyncBaseChange = (changed: () => void) =>
  onPortfolioChange(changed, [KEY_SYNC_BASE, KEY_SYNC])

/**
 * Last known prices, so the app opens on real figures instead of waiting for
 * the market. A cache: losing it costs one loading time.
 */
export function loadMarket(): MarketSnapshot | null {
  const stored = read<MarketSnapshot | null>(KEY_MARKET, null)
  return stored && Array.isArray(stored.quotes) && stored.rates ? stored : null
}

export function saveMarket(market: MarketSnapshot): boolean {
  return write(KEY_MARKET, market)
}

export interface SyncSettings {
  enabled: boolean
  lastSyncAt: string | null
}

export function loadSyncSettings(): SyncSettings {
  const stored = read<Partial<SyncSettings> | null>(KEY_SYNC, null)
  return { enabled: stored?.enabled === true, lastSyncAt: stored?.lastSyncAt ?? null }
}

export function saveSyncSettings(settings: SyncSettings): boolean {
  return write(KEY_SYNC, settings)
}

/**
 * What this device and the Drive copy held when they last agreed: the
 * reference that tells a deletion from a line the other side never had.
 */
export function loadSyncBase(): BackupData | null {
  const base = read<BackupData | null>(KEY_SYNC_BASE, null)
  return (
    base && {
      ...base,
      transactions: upgradeTransactions(base.transactions),
      symbols: upgradeSymbols(base.symbols),
    }
  )
}

export function saveSyncBase(base: BackupData): boolean {
  return write(KEY_SYNC_BASE, base)
}

/** Without a base, the next sync keeps everything from both sides. */
export function clearSyncBase() {
  try {
    localStorage.removeItem(KEY_SYNC_BASE)
  } catch {
    /* nothing we can do */
  }
}

export function clearSync() {
  clearSyncBase()
  try {
    localStorage.removeItem(KEY_SYNC)
  } catch {
    /* nothing we can do */
  }
}

/** Drops the v1 keys once the v2 model is in place. */
export function clearLegacyData() {
  for (const key of LEGACY_KEYS) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* nothing we can do */
    }
  }
}

export function clearAllData() {
  for (const key of [
    KEY_TX,
    KEY_IMPORTS,
    KEY_SYMBOLS,
    KEY_SAVINGS,
    KEY_LOANS,
    KEY_MARKET,
    ...LEGACY_KEYS,
  ]) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* nothing we can do */
    }
  }
}
