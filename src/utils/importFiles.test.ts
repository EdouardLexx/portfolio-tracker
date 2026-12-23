import { describe, expect, it } from 'vitest'
import { tx } from '../test/factory'
import type { ParseResult } from '../types'
import { buildSavingsDeposit } from '../parsers/savingsManual'
import { applyImport, parseFile, removeRows, type ParsedFile } from './importFiles'

const file = (result: Partial<ParseResult>, isSavings = false): ParsedFile => ({
  name: 'x.csv',
  kind: 'csv',
  isSavings,
  result: { transactions: [], warnings: [], ...result },
})

describe('applyImport', () => {
  it('adds what is new and counts what is known', () => {
    const [a, b] = [tx(), tx()]
    const done = applyImport([a], [file({ transactions: [a, b] })])
    expect(done).toMatchObject({ added: 1, duplicates: 1, replaced: 0 })
    expect(done.records[0]).toMatchObject({ linesInFile: 2, added: 1, duplicates: 1 })
  })

  it('lets a file rewrite its own lines, and only those of its account', () => {
    const old = tx({ account: 'ledger', orderRef: 'moved' })
    const other = tx({ account: 'pea', orderRef: 'moved' })
    const done = applyImport([old, other], [file({ supersedes: { account: 'ledger', refs: ['moved'] } })])
    expect(done.transactions).toEqual([other])
    expect(done.replaced).toBe(1)
  })

  it('does not count a Livret A twice when its statement follows a typed balance', () => {
    const typed = buildSavingsDeposit('2025-06-01', 5000, 'opening')
    const statement = [tx({ account: 'savings', date: '2025-01-01', amountEUR: 5000 })]
    const done = applyImport([typed], [file({ transactions: statement }, true)])
    expect(done.transactions).toEqual(statement)
    expect(done).toMatchObject({ added: 1, replaced: 1, savingsImported: true, openingEUR: 0 })
  })
})

describe('parseFile', () => {
  it('goes by the content, and explains what it cannot read', async () => {
    const { result } = await parseFile(new File(['a;b\n1;2\n'], 'degiro.csv'))
    expect(result.transactions).toEqual([])
    expect(result.warnings[0]).toContain('format non reconnu')
  })
})

describe('removeRows', () => {
  const twin = tx()
  const [a, b] = [tx(), tx()]

  it('drops the picked row, not its twins', () => {
    const list = [twin, { ...twin }, a]
    expect(removeRows(list, list, [1])).toEqual([twin, a])
  })

  it('drops the right rows when another tab added one meanwhile', () => {
    expect(removeRows([b, twin, twin, a], [twin, twin, a], [0, 2])).toEqual([b, twin])
  })
})
