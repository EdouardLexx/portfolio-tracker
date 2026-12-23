import { describe, expect, it } from 'vitest'
import { symbols, tx } from '../test/factory'
import type { SymbolInfo, Transaction } from '../types'
import { createBackup, parseBackup, type BackupData } from './backup'
import { ConflictError, mergeThreeWay, runSync, type RemoteStore } from './sync'

const data = (transactions: Transaction[], over: Partial<BackupData> = {}): BackupData => ({
  transactions,
  imports: [],
  symbols: {},
  savings: null,
  loans: [],
  ...over,
})
const ids = (d: BackupData) => d.transactions.map((t) => t.id).sort()

function drive(): RemoteStore & { text: () => string } {
  let copy: string | null = null
  let version = 0
  return {
    text: () => copy!,
    read: async () => (copy == null ? null : { text: copy, version: String(version) }),
    write: async (text, expected) => {
      if ((copy == null ? null : String(version)) !== expected) throw new ConflictError()
      copy = text
      version++
    },
  }
}

const [a, b, c] = [tx(), tx(), tx()]

describe('sync between two devices', () => {
  it('fills a new device, then carries additions and deletions', async () => {
    const store = drive()
    const one = await runSync(store, data([a, b]), null)
    const two = await runSync(store, data([]), null)
    expect(ids(two.merged)).toEqual(ids(data([a, b])))

    await runSync(store, data([b, c]), one.merged)
    const after = await runSync(store, data([a, b]), two.merged)
    expect(ids(after.merged)).toEqual(ids(data([b, c])))
  })

  it('counts once a line added on both sides', () => {
    expect(mergeThreeWay(data([]), data([a]), data([a])).transactions).toHaveLength(1)
  })
})

describe('symbols', () => {
  const found = symbols()
  const chosen = symbols({ symbol: 'RIGHT.PA', manual: true })
  const table = (s: Record<string, SymbolInfo>) => data([], { symbols: s })
  const symbolOf = (d: BackupData) => Object.values(d.symbols)[0]?.symbol

  it('prefer the user’s choice to a lookup, wherever it was made', () => {
    expect(symbolOf(mergeThreeWay(null, table(found), table(chosen)))).toBe('RIGHT.PA')
    expect(symbolOf(mergeThreeWay(table(found), table(found), table(chosen)))).toBe('RIGHT.PA')
  })

  it('let the user go back to the lookup', () => {
    expect(symbolOf(mergeThreeWay(table(chosen), table(found), table(chosen)))).toBe('FIC.PA')
  })
})

describe('backup files', () => {
  const read = (d: BackupData, version?: number) => {
    const backup = { ...createBackup(d), ...(version ? { version } : {}) }
    const result = parseBackup(JSON.stringify(backup))
    if ('error' in result) throw new Error(result.error)
    return result.backup
  }

  it('come back as they were', () => {
    const d = data([a, b], { symbols: symbols(), savings: { balanceEUR: 10, updatedAt: '2025-01-01', includedEUR: 0 } })
    expect(read(d).data.savings).toEqual(d.savings)
    expect(ids(read(d).data)).toEqual(ids(d))
  })

  it('bring old lines to today’s model', () => {
    const old = tx({ account: 'degiro', source: 'avis.pdf', id: 'degiro|1' })
    expect(read(data([old])).data.transactions[0]).toMatchObject({ account: 'boursorama', id: 'boursorama|1' })
    expect(read(data([], { symbols: symbols({ currency: 'GBp' }) })).data.symbols).toEqual(symbols({ currency: 'GBP' }))
  })

  it('ask for the new version only when an older one could not read them', () => {
    expect(createBackup(data([a])).version).toBe(1)
    expect(createBackup(data([tx({ account: 'boursorama' })])).version).toBe(2)
    expect(parseBackup(JSON.stringify({ ...createBackup(data([])), version: 3 }))).toHaveProperty('error')
  })
})
