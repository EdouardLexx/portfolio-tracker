import { describe, expect, it } from 'vitest'
import { anonymizeCsv, type CsvSample } from './anonymize'

// Invented people and holdings.
const sample = (csv: string) => {
  const result = anonymizeCsv(csv)
  if ('error' in result) throw new Error(result.error)
  return result
}
const everything = (s: CsvSample) => `${s.text}\n${JSON.stringify(s.codes)}`

describe('anonymizeCsv', () => {
  const csv =
    'Date,Ticker,Type,Quantity,Titulaire,Devise,Total\n' +
    '2025-01-02,ZZAB,BUY,3,DURAND,EUR,512.37\n2025-01-03,YYCD,SELL,2,DURAND,EUR,318.94\n2025-01-04,XXEF,BUY,1,DURAND,EUR,127.61\n'

  it('gives away neither what is held nor by whom', () => {
    const out = everything(sample(csv))
    for (const secret of ['ZZAB', 'YYCD', 'XXEF', 'DURAND', '512.37']) expect(out).not.toContain(secret)
  })

  it('keeps what a parser needs: headers, operation codes, currency', () => {
    const { text, codes } = sample(csv)
    expect(text.split('\n')[0]).toBe('Date,Ticker,Type,Quantity,Titulaire,Devise,Total')
    expect(codes).toEqual([
      { column: 'Type', values: ['BUY', 'SELL'] },
      { column: 'Devise', values: ['EUR'] },
    ])
  })

  it('hides capitals under a header it does not know', () => {
    const out = everything(sample('Date,Divers,Montant\n2025-01-02,DURAND,1.50\n2025-01-03,MARTIN,2.50\n'))
    expect(out).not.toMatch(/DURAND|MARTIN/)
  })

  it('never shows the first line of a file without headers', () => {
    const out = everything(
      sample('2025-01-02;VIR DURAND;1850,32;FR7612345678901234567890123\n2025-01-03;CB MARTIN;-32,10;FR7612345678901234567890123\n')
    )
    expect(out).not.toMatch(/DURAND|MARTIN|1850,32|FR7612345678901234567890123/)
    expect(out).toContain('Colonne 1;Colonne 2;Colonne 3;Colonne 4')
  })
})
