import type { ImportRecord, ParseResult, Transaction } from '../types'
import { parseDegiroCsv } from '../parsers/degiroCsv'
import { parseLedgerCsv, isLedgerCsv } from '../parsers/ledgerCsv'
import { parseTradeRepublicCsv, isTradeRepublicCsv } from '../parsers/tradeRepublicCsv'
import {
  parseBoursoramaAccountCsv,
  isBoursoramaAccountCsv,
} from '../parsers/boursoramaAccountCsv'
import { replaceTypedSavings } from '../parsers/savingsManual'
import { mergeTransactions } from '../parsers/shared'

export interface ParsedFile {
  name: string
  kind: 'csv' | 'pdf'
  result: ParseResult
  /** A Livret A statement: it takes over from what was typed by hand. */
  isSavings: boolean
}

/** Reads each file with the parser its content calls for, never its name. */
export async function parseFile(file: File): Promise<ParsedFile> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  const parsed = (result: ParseResult, isSavings = false): ParsedFile => ({
    name: file.name,
    kind: isPdf ? 'pdf' : 'csv',
    result,
    isSavings,
  })

  if (isPdf) {
    // pdf.js is heavy: loaded on the first PDF, not on every start.
    const { parseBoursoramaPdf } = await import('../parsers/boursoramaPdf')
    return parsed(await parseBoursoramaPdf(file))
  }
  const text = await file.text()
  if (isLedgerCsv(text)) return parsed(await parseLedgerCsv(text, file.name))
  if (isTradeRepublicCsv(text)) return parsed(parseTradeRepublicCsv(text, file.name))
  if (isBoursoramaAccountCsv(text)) {
    return parsed(parseBoursoramaAccountCsv(text, file.name), true)
  }
  return parsed(parseDegiroCsv(text, file.name))
}

export interface AppliedImport {
  transactions: Transaction[]
  records: ImportRecord[]
  added: number
  duplicates: number
  /** Stored lines replaced by the files' own version. */
  replaced: number
  /** A Livret A statement was among the files: the typed balance is obsolete. */
  savingsImported: boolean
  /** Livret A balance older than the statement, kept as a starting balance. */
  openingEUR: number
}

/** Adds parsed files to the stored lines. Pure: nothing is saved here. */
export function applyImport(
  stored: Transaction[],
  files: ParsedFile[],
  now = new Date()
): AppliedImport {
  const incoming = files.flatMap((f) => f.result.transactions)
  const incomingIds = new Set(incoming.map((t) => t.id))
  const superseded = new Set(
    files.flatMap(({ result: { supersedes: s } }) => s?.refs.map((ref) => `${s.account}|${ref}`) ?? [])
  )
  // A file that restates its lines (sales since the last import) drops the
  // stored versions it no longer yields.
  const current = stored.filter(
    (t) => !superseded.has(`${t.account}|${t.orderRef}`) || incomingIds.has(t.id)
  )

  const statement = files.filter((f) => f.isSavings).flatMap((f) => f.result.transactions)
  const savings = replaceTypedSavings(current, statement)
  const { merged, added, duplicates } = mergeTransactions(
    savings.kept,
    savings.opening ? [...incoming, savings.opening] : incoming
  )

  // Attribute the added/duplicate split across the files of this batch.
  let remaining = Math.min(added, incoming.length)
  const records = files.map(({ name, kind, result }): ImportRecord => {
    const take = Math.min(result.transactions.length, remaining)
    remaining -= take
    return {
      id: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      kind,
      account: result.transactions[0]?.account ?? result.supersedes?.account ?? 'degiro',
      importedAt: now.toISOString(),
      linesInFile: result.transactions.length,
      added: take,
      duplicates: result.transactions.length - take,
    }
  })

  return {
    transactions: merged,
    records: records.reverse(),
    added: Math.min(added, incoming.length),
    duplicates,
    replaced: stored.length - current.length + savings.replaced,
    savingsImported: statement.length > 0,
    openingEUR: savings.opening?.amountEUR ?? 0,
  }
}

/**
 * Drops rows picked on screen from the stored list. Both are the same list
 * unless another tab wrote meanwhile; each picked row then takes out one
 * stored line of the same identity, never its twins.
 */
export function removeRows(
  stored: Transaction[],
  shown: Transaction[],
  indices: number[]
): Transaction[] {
  const drop = new Set(indices)
  if (stored.length === shown.length && stored.every((t, i) => t.id === shown[i].id)) {
    return stored.filter((_, i) => !drop.has(i))
  }
  const left = new Map<string, number>()
  for (const i of drop) {
    if (shown[i]) left.set(shown[i].id, (left.get(shown[i].id) ?? 0) + 1)
  }
  return stored.filter((t) => {
    const n = left.get(t.id) ?? 0
    if (n) left.set(t.id, n - 1)
    return !n
  })
}
