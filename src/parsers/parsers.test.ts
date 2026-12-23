import { beforeEach, describe, expect, it, vi } from 'vitest'
import { days } from '../test/factory'
import { mergeTransactions, decimalMark, parseFrenchNumber } from './shared'
import { isDegiroCsv, parseDegiroCsv } from './degiroCsv'
import { parseBoursoramaNotice } from './boursoramaNotice'
import { parseBoursoramaAccountCsv } from './boursoramaAccountCsv'
import { parseLedgerCsv } from './ledgerCsv'
import { parseTradeRepublicCsv } from './tradeRepublicCsv'

vi.mock('../api/stockApi', () => ({
  fetchHistory: vi.fn(async (symbol: string) =>
    symbol === 'EURUSD=X' ? days(['2025-01-03', 1.25]) : days(['2025-01-03', 0.8])
  ),
}))
beforeEach(() => vi.clearAllMocks())

// Every file below is invented; only the layouts are real.
describe('DEGIRO', () => {
  const FR =
    'Date,Heure,Produit,Code ISIN,Place boursière,Lieu d’exécution,Quantité,Cours,,Montant devise locale,,Montant EUR,Taux de change,Frais AutoFX,Frais de courtage,Montant négocié EUR,ID Ordre\n'
  const EN =
    'Date,Time,Product,ISIN,Reference exchange,Venue,Quantity,Price,,Local value,,Value EUR,Exchange rate,AutoFX Fee,Transaction fees EUR,Total EUR,Order ID\n'

  it('reads buys at their gross amount and sales net of fees', () => {
    const { transactions } = parseDegiroCsv(
      FR +
        '02-01-2025,10:00,FICTIF SA,FR0000000001,EPA,XPAR,10,"100,00",EUR,"-1000,00",EUR,"-1000,00",,"0,00","-2,00","-1002,00",A\n' +
        '03-02-2025,11:30,FICTIF SA,FR0000000001,EPA,XPAR,-4,"1.250,50",EUR,"5002,00",EUR,"5002,00",,"-1,00","-2,00","4999,00",B\n',
      'x.csv'
    )
    expect(transactions).toMatchObject([
      { date: '2025-01-02', quantity: 10, price: 100, amountEUR: 1000, feesEUR: 2 },
      { date: '2025-02-03', quantity: -4, price: 1250.5, amountEUR: -4999, feesEUR: 3 },
    ])
  })

  it('keeps the identity of lines imported by earlier versions', () => {
    const { transactions } = parseDegiroCsv(
      FR + '02-01-2025,10:00,FICTIF SA,FR0000000001,EPA,XPAR,10,"100,00",EUR,"-1000,00",EUR,"-1000,00",,"0,00","-2,00","-1002,00",A\n',
      'x.csv'
    )
    expect(transactions[0].id).toBe('degiro|A|2025-01-02|10:00|FR0000000001|10|100.0000|1000.00')
  })

  it('accepts the English export, decimal points included', () => {
    const { transactions } = parseDegiroCsv(
      EN + '02-01-2025,10:00,FICTIONAL INC,US0000000001,NDQ,XNAS,10,12.345,USD,-123.45,USD,-117.57,1.05,-0.29,-2.00,-119.86,A\n',
      'x.csv'
    )
    expect(transactions[0]).toMatchObject({ price: 12.345, currency: 'USD', amountEUR: 117.57, feesEUR: 2.29 })
  })

  it('refuses the account statement and says which file to export', () => {
    const statement =
      'Date,Heure,Date de,Produit,Code ISIN,Description,FX,Mouvements,,Solde,,ID Ordre\n' +
      '02-01-2025,10:00,02-01-2025,FICTIF SA,US0000000001,Opération de change,"1,0823",USD,"-108,23",USD,"0,00",abc\n'
    expect(isDegiroCsv(statement)).toBe(false)
    const { transactions, warnings } = parseDegiroCsv(statement, 'Account.csv')
    expect(transactions).toEqual([])
    expect(warnings[0]).toContain('relevé de compte')
  })
})

describe('numbers', () => {
  it('tells the decimal mark from the first clear case', () => {
    expect(decimalMark(['1,234', '217,37'])).toBe(',')
    expect(decimalMark(['1,234', '217.37'])).toBe('.')
    expect(decimalMark(['1.234,56'])).toBe(',')
    expect(decimalMark(['1,234.56'])).toBe('.')
    expect(decimalMark([undefined, ''])).toBe(',')
  })
  it('reads French amounts', () => {
    expect(['1 234,56', '1.234,56', '-50', ''].map(parseFrenchNumber)).toEqual([1234.56, 1234.56, -50, 0])
  })
})

describe('Boursorama notice', () => {
  const notice = (line: string, gross: string, net: string, account = 'Compte PEA') =>
    `OPERATION DE BOURSE Références de votre compte titres ${account} ACHAT COMPTANT 15/01/2025 10:00:00 ${line} Référence : 123456789 ` +
    `Code ISIN : FR0000000001 Cours exécuté : 10,00 EUR Montant brut Commission Montant net au débit de votre compte ${gross} EUR 5,00 EUR ${net} EUR`

  it('reads a quantity written with a thousands space', () => {
    const { transactions, warnings } = parseBoursoramaNotice(notice('1 250 FICTIF SA', '12 500,00', '12 505,00'), 'a.pdf')
    expect(transactions[0]).toMatchObject({ quantity: 1250, productName: 'FICTIF SA', amountEUR: 12505, feesEUR: 5, account: 'pea' })
    expect(warnings).toEqual([])
  })

  it('does not swallow a name that starts with a number', () => {
    const { transactions } = parseBoursoramaNotice(notice('10 360 FICTIF', '100,00', '105,00'), 'a.pdf')
    expect(transactions[0]).toMatchObject({ quantity: 10, productName: '360 FICTIF' })
  })

  it('files an ordinary account under its own name', () => {
    const { transactions } = parseBoursoramaNotice(notice('12 FICTIF SA', '120,00', '125,00', 'Compte titres'), 'a.pdf')
    expect(transactions[0].account).toBe('boursorama')
  })
})

describe('Boursorama account export', () => {
  const head = 'Date opération;Date valeur;Libellé;S;Catégorie;X;Montant;C;Numéro;Libellé compte;Solde\n'
  const row = (date: string, label: string, amount: string, account: string) =>
    `${date};${date};${label};;Virements;;${amount};;1;${account};0,00\n`

  it('keeps the Livret A only', () => {
    const { transactions, warnings } = parseBoursoramaAccountCsv(
      head +
        row('2025-02-01', 'VIR', '500,00', 'LIVRET A') +
        row('2025-01-15', 'CB MAGASIN', '-30,00', 'BOURSOBANK') +
        row('2024-12-31', 'INTER.BRUTS', '12,50', 'LIVRET A'),
      'l.csv'
    )
    expect(transactions.map((t) => [t.amountEUR, t.interestEUR])).toEqual([[500, undefined], [0, 12.5]])
    expect(warnings[0]).toContain('1 lignes')
  })

  it('refuses a current account', () => {
    const { transactions, warnings } = parseBoursoramaAccountCsv(head + row('2025-01-15', 'CB MAGASIN', '-30,00', 'BOURSOBANK'), 'c.csv')
    expect(transactions).toEqual([])
    expect(warnings[0]).toContain('BOURSOBANK')
  })
})

describe('Ledger Live', () => {
  const head =
    'Operation Date,Status,Currency Ticker,Operation Type,Operation Amount,Operation Fees,Operation Hash,Account Name,Account xpub,Countervalue Ticker,Countervalue at Operation Date,Countervalue at CSV Export\n'
  const row = (type: string, hash: string, over: { cv?: string; value?: number; ticker?: string } = {}) =>
    `2025-01-03T10:00:00.000Z,Confirmed,${over.ticker ?? 'BTC'},${type},0.5,0,${hash},A,x,${over.cv ?? 'USD'},${over.value ?? 1000},0\n`

  it('converts each line from its own currency', async () => {
    const { transactions } = await parseLedgerCsv(head + row('IN', 'a') + row('IN', 'b', { cv: 'GBP' }), 'x.csv')
    expect(transactions.map((t) => t.amountEUR)).toEqual([800, 1250])
  })

  it('does not count a transfer between own accounts as a purchase', async () => {
    const { transactions, warnings, supersedes } = await parseLedgerCsv(
      head + row('IN', 'bought') + row('OUT', 'moved') + row('IN', 'moved'),
      'x.csv'
    )
    expect(transactions.map((t) => t.orderRef)).toEqual(['bought'])
    expect(warnings.join()).toContain('1 transfert(s) entre tes propres comptes')
    expect(supersedes).toEqual({ account: 'ledger', refs: ['moved'] })
  })

  it('still counts what an exchange brought in under one operation', async () => {
    const { transactions } = await parseLedgerCsv(head + row('OUT', 'swap') + row('IN', 'swap', { ticker: 'UNI' }), 'x.csv')
    expect(transactions.map((t) => t.symbol)).toEqual(['UNI-EUR'])
  })
})

describe('Trade Republic', () => {
  const head = 'datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_currency,transaction_id\n'
  const row = (date: string, category: string, type: string, shares: string, amount: string, id: string) =>
    `${date}T10:00:00Z,${date},DEFAULT,${category},${type},STOCK,FICTIF,FR0000000001,${shares},100,${amount},-1.00,,EUR,EUR,${id}\n`

  it('includes fees in a buy and takes them off a sale', () => {
    const { transactions } = parseTradeRepublicCsv(
      head + row('2025-01-02', 'TRADING', 'BUY', '10', '-1000', 'a') + row('2025-02-03', 'TRADING', 'SELL', '-4', '600', 'b'),
      'x.csv'
    )
    expect(transactions.map((t) => [t.quantity, t.amountEUR])).toEqual([[-4, -599], [10, 1001]])
  })

  it('keeps a welcome share apart from a split booked years later', () => {
    const { transactions } = parseTradeRepublicCsv(
      head +
        row('2023-01-02', 'CORPORATE_ACTION', 'BONUS', '1', '', 'gift') +
        row('2025-06-10', 'CORPORATE_ACTION', 'SPLIT', '9', '', 'split'),
      'x.csv'
    )
    expect(transactions.map((t) => [t.date, t.quantity])).toEqual([['2025-06-10', 9], ['2023-01-02', 1]])
  })
})

describe('mergeTransactions', () => {
  const twin = parseDegiroCsv(
    'Date,Heure,Produit,Code ISIN,P,L,Quantité,Cours,,M,,E,T,A,F,N,ID\n' +
      '02-01-2025,10:00,FICTIF,FR0000000001,,,1,"10,00",EUR,"-10,00",EUR,"-10,00",,,,,A\n'.repeat(2),
    'x.csv'
  ).transactions

  it('adds nothing when a file is imported again, and keeps identical fills', () => {
    expect(mergeTransactions([], twin).added).toBe(2)
    expect(mergeTransactions(twin, twin)).toMatchObject({ added: 0, duplicates: 2 })
    expect(mergeTransactions(twin.slice(0, 1), twin).added).toBe(1)
  })
})
