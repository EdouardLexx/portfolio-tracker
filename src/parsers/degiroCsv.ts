import Papa from 'papaparse'
import type { Transaction, ParseResult } from '../types'
import { decimalMark, makeTransactionId, parseNumber } from './shared'

const headerOf = (csvText: string) =>
  (csvText.replace(/^\uFEFF/, '').split('\n')[0] ?? '').toUpperCase()

/**
 * DEGIRO "Transactions" export, in French or in English: one row per
 * execution line. The quantity column tells it from the account statement,
 * which also has a date and a product but lists cash movements.
 */
export function isDegiroCsv(csvText: string): boolean {
  const header = headerOf(csvText)
  return header.includes('DATE') && /PRODUI?C?T/.test(header) && header.includes('QUANTIT')
}

/** DEGIRO "Relevé de compte" / "Account statement": nothing to import there. */
export function isDegiroStatement(csvText: string): boolean {
  const header = headerOf(csvText)
  return (
    header.includes('DATE') &&
    /PRODUI?C?T/.test(header) &&
    header.includes('DESCRIPTION') &&
    !header.includes('QUANTIT')
  )
}

/** Columns holding prices and amounts. */
const AMOUNTS = [7, 9, 11, 13, 14]

export function parseDegiroCsv(csvText: string, fileName: string): ParseResult {
  const warnings: string[] = []

  if (isDegiroStatement(csvText)) {
    return {
      transactions: [],
      warnings: [
        `${fileName} : c'est le relevé de compte DEGIRO. Il faut l'export « Transactions » (Activité → Transactions → Exporter).`,
      ],
    }
  }
  if (!isDegiroCsv(csvText)) {
    return {
      transactions: [],
      warnings: [
        `${fileName} : format non reconnu. La liste des fichiers acceptés est juste en dessous.`,
      ],
    }
  }

  const result = Papa.parse(csvText, { header: false, skipEmptyLines: true })
  const rows = (result.data as string[][]).slice(1)
  const decimal = decimalMark(rows.flatMap((row) => AMOUNTS.map((i) => row[i])))
  const number = (value: string | undefined) => parseNumber(value, decimal)

  const transactions: Transaction[] = []

  for (const row of rows) {
    if (!row[0] || !row[2] || !row[6]) continue

    const quantity = number(row[6])
    if (!quantity) continue
    const sale = quantity < 0

    const [dd, mm, yyyy] = row[0].split('-')
    const date = `${yyyy}-${mm}-${dd}`

    const price = number(row[7])
    const currency = row[8] || 'EUR'
    const gross = Math.abs(number(row[9]))
    const valueEUR = Math.abs(number(row[11]))
    const fxFeesEUR = Math.abs(number(row[13]))
    const brokerFeesEUR = Math.abs(number(row[14]))
    // A buy is stored at its gross amount, as in the file; its fees join the
    // cost in `costOf`. A sale brings in what is left after its fees, as a
    // negative amount.
    const grossLocal = sale ? -gross : gross
    const amountEUR = sale ? -(valueEUR - fxFeesEUR - brokerFeesEUR) : valueEUR
    const orderRef = row[16] || `${date}-${row[3]}`

    transactions.push({
      id: makeTransactionId({
        account: 'degiro',
        orderRef,
        date,
        time: row[1] || '00:00:00',
        isin: row[3],
        quantity,
        price,
        amountEUR,
      }),
      account: 'degiro',
      date,
      time: row[1] || '00:00:00',
      isin: row[3],
      productName: row[2],
      quantity,
      price,
      currency,
      grossLocal,
      amountEUR,
      brokerFeesEUR,
      fxFeesEUR,
      feesEUR: brokerFeesEUR + fxFeesEUR,
      orderRef,
      source: fileName,
    })
  }

  return { transactions, warnings }
}
