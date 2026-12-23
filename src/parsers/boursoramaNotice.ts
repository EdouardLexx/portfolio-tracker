import type { Transaction, ParseResult } from '../types'
import { parseFrenchNumber, makeTransactionId } from './shared'

/**
 * Boursorama "avis d'opéré" (OPERATION DE BOURSE) notices.
 *
 * One notice = one execution. We read the flattened text rather than the
 * table layout: the PDF has no real table structure, and label/value pairs
 * ("Cours exécuté : 12,3456 EUR") are reliable anchors, whereas column
 * positions shift between template versions.
 */

export function isBoursoramaNotice(text: string): boolean {
  return (
    /OPERATION\s+DE\s+BOURSE/i.test(text) ||
    /Références de votre compte titres/i.test(text)
  )
}

/**
 * Reads the gross/net pair from the totals row. Fees are derived as
 * net − gross so commission and the French FTT always add up, whichever
 * of them the notice happens to print.
 */
function readTotals(flat: string): { gross: number; net: number } {
  const after = flat.split(/Montant net au débit de votre compte/i)[1] ?? ''
  const values = [
    ...after.matchAll(/(\d{1,3}(?:[\s.]\d{3})*,\d{2})(?!\d)\s*EUR/g),
  ].map((m) => parseFrenchNumber(m[1]))

  if (!values.length) return { gross: 0, net: 0 }
  return { gross: values[0], net: values[values.length - 1] }
}

/**
 * "1 250 NOM DU TITRE" → 1250 shares, but "10 360 CAPITAL" → 10 shares of
 * "360 CAPITAL": the thousands space looks the same in both. The amount paid
 * settles it.
 */
function splitQuantity(text: string, expected: number): { quantity: number; name: string } | null {
  const readings = [/^(\d+)\s+(.+)$/, /^(\d{1,3}(?:[ .]\d{3})+)\s+(.+)$/].flatMap((pattern) => {
    const m = text.match(pattern)
    return m ? [{ quantity: Number(m[1].replace(/\D/g, '')), name: m[2].trim() }] : []
  })
  if (!readings.length) return null
  if (!expected) return readings[0]
  const gap = (r: { quantity: number }) => Math.abs(r.quantity - expected)
  return readings.reduce((best, r) => (gap(r) < gap(best) ? r : best))
}

function firstMatch(text: string, patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = text.match(re)
    if (m) return m[1]
  }
  return null
}

export function parseBoursoramaNotice(
  text: string,
  fileName: string
): ParseResult {
  const warnings: string[] = []
  const flat = text.replace(/\s+/g, ' ').trim()

  if (!isBoursoramaNotice(flat)) {
    return {
      transactions: [],
      warnings: [`${fileName} : ce PDF n'est pas un avis d'opéré Boursorama.`],
    }
  }

  const isSale = /VENTE\s+COMPTANT/i.test(flat)
  if (isSale) {
    return {
      transactions: [],
      warnings: [
        `${fileName} : avis de VENTE — les ventes ne sont pas encore gérées, opération ignorée.`,
      ],
    }
  }

  const account = /Compte\s+PEA/i.test(flat) ? 'pea' : 'boursorama'

  const isin = firstMatch(flat, [/Code ISIN\s*:?\s*([A-Z]{2}[A-Z0-9]{9}\d)/i])
  if (!isin) {
    return {
      transactions: [],
      warnings: [`${fileName} : code ISIN introuvable.`],
    }
  }

  // Execution date, then quantity, then the product name. The time sits
  // between date and quantity in pdf.js output but on its own line in other
  // extractors, so it is optional here.
  const execMatch = flat.match(
    /(\d{2}\/\d{2}\/\d{4})\s+(?:(\d{2}:\d{2}:\d{2})\s+)?(\d+\s+.+?)\s+Référence\s*:/i
  )
  const dateStr = execMatch?.[1] ?? null

  const timeStr =
    execMatch?.[2] ?? firstMatch(flat, [/(\d{2}:\d{2}:\d{2})/]) ?? '00:00:00'

  const price = parseFrenchNumber(
    firstMatch(flat, [/Cours exécuté\s*:?\s*([\d .,]+?)\s*EUR/i])
  )

  // The totals row prints every label first, then every value, in the same
  // column order: gross, commission, [French FTT], net. So anchor on the last
  // label and read the trailing values rather than each label individually.
  const totals = readTotals(flat)
  const gross = totals.gross
  const net = totals.net
  const line = execMatch ? splitQuantity(execMatch[3], price ? gross / price : 0) : null
  const quantity = line?.quantity ?? NaN
  let productName = line?.name ?? ''
  const orderRef =
    firstMatch(flat, [/Référence\s*:?\s*(\d{6,})/i]) ?? `${dateStr}-${isin}`

  if (!dateStr || !Number.isFinite(quantity) || quantity <= 0) {
    return {
      transactions: [],
      warnings: [`${fileName} : date ou quantité illisible.`],
    }
  }
  if (!price) {
    return {
      transactions: [],
      warnings: [`${fileName} : cours exécuté illisible.`],
    }
  }

  // The product name sometimes swallows the "Type d'ordre" label; trim it.
  productName = productName
    .replace(/\s*Code ISIN.*$/i, '')
    .replace(/\s*Type d'ordre.*$/i, '')
    .trim()
  if (!productName) productName = isin

  if (gross && Math.abs(quantity * price - gross) > 0.02 * gross) {
    warnings.push(
      `${fileName} : ${quantity} titres au cours lu ne donnent pas le montant de l'avis. Vérifie cette ligne.`
    )
  }

  const [dd, mm, yyyy] = dateStr.split('/')
  const date = `${yyyy}-${mm}-${dd}`

  const grossLocal = gross || quantity * price
  const amountEUR = net || grossLocal
  const fees = Math.max(0, Math.round((amountEUR - grossLocal) * 100) / 100)

  const tx: Transaction = {
    id: makeTransactionId({
      account,
      orderRef,
      date,
      time: timeStr,
      isin,
      quantity,
      price,
      amountEUR,
    }),
    account,
    date,
    time: timeStr,
    isin,
    productName,
    quantity,
    price,
    currency: 'EUR',
    grossLocal,
    amountEUR,
    brokerFeesEUR: fees,
    fxFeesEUR: 0,
    feesEUR: fees,
    orderRef,
    source: fileName,
  }

  return { transactions: [tx], warnings }
}
