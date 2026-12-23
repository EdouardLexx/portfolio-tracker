import { useState } from 'react'
import type { Position, Transaction } from '../types'
import { COIN_SPECS, TROY_OUNCE_GRAMS } from '../types'
import type { ImportOutcome } from '../hooks/usePortfolio'
import type { GoldEntry } from '../parsers/goldManual'
import { GoldForm } from '../components/entry/GoldForm'
import { Hero, Pill } from '../components/ui/Hero'
import { Icon } from '../components/ui/Icon'
import { LineList } from '../components/ui/LineList'
import { IconDisc, Row } from '../components/ui/Row'
import { Section } from '../components/ui/Section'
import { Sheet } from '../components/ui/Sheet'
import { formatDate } from '../utils/dates'
import {
  formatEUR,
  formatHolding,
  formatMoney,
  formatQuantity,
  formatSignedEUR,
  formatSignedPercent,
} from '../utils/formatters'
import { toneOf } from '../utils/tone'

interface GoldPageProps {
  transactions: Transaction[]
  positions: Position[]
  goldSpotUSD: number
  /** Undefined until the exchange rate is known. */
  usdRate: number | undefined
  meltValueEUR: (coinId: string) => number
  addGoldEntry: (entry: GoldEntry) => Promise<ImportOutcome>
  removeTransaction: (id: string) => void
  onSelect: (position: Position) => void
}

const gramsOf = (coinId: string | undefined) =>
  COIN_SPECS.find((c) => c.id === coinId)?.fineGoldGrams ?? 0

export function GoldPage({
  transactions,
  positions,
  goldSpotUSD,
  usdRate,
  meltValueEUR,
  addGoldEntry,
  removeTransaction,
  onSelect,
}: GoldPageProps) {
  const [adding, setAdding] = useState(false)
  const lines = transactions.filter((t) => t.account === 'gold')
  const coins = positions.filter((p) => p.accounts.includes('gold'))
  const priced = coins.filter((p) => p.priced)
  const value = priced.reduce((s, p) => s + p.currentValueEUR, 0)
  const cost = priced.reduce((s, p) => s + p.totalCostEUR, 0)
  const grams = coins.reduce((s, p) => s + p.quantity * gramsOf(p.key), 0)
  const ounceEUR = usdRate ? goldSpotUSD / usdRate : 0

  return (
    <>
      <div className="px-1 pt-1 mb-5 flex flex-wrap items-end justify-between gap-4">
        <Hero label="Or" value={value}>
          {priced.length > 0 && (
            <>
              <Pill tone={value - cost}>
                {formatSignedEUR(value - cost)}
                {cost > 0 && ` (${formatSignedPercent(((value - cost) / cost) * 100, 1)})`}
              </Pill>
              <span className="text-[0.9375rem] text-muted">{formatHolding(grams, 1)} g d'or fin</span>
            </>
          )}
        </Hero>
        <button onClick={() => setAdding(true)} className="btn btn-primary w-full sm:w-auto">
          <Icon name="add" className="w-4.5 h-4.5" />
          Ajouter un achat
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 lg:gap-5 items-start">
        <div className="grid gap-4 lg:gap-5 min-w-0">
          {coins.length > 0 && (
            <Section title="Tes pièces">
              {coins.map((p) => (
                <Row
                  key={p.key}
                  lead={<IconDisc name="gold" color="var(--color-gold)" />}
                  title={p.name}
                  note={`${formatQuantity(p.quantity)} pièce${p.quantity > 1 ? 's' : ''}`}
                  value={p.priced ? formatEUR(p.currentValueEUR) : 'Sans cours'}
                  valueNote={
                    p.priced && (
                      <span className={toneOf(p.pnlEUR)}>{formatSignedPercent(p.pnlPercent, 1)}</span>
                    )
                  }
                  onClick={() => onSelect(p)}
                />
              ))}
            </Section>
          )}
          <Section title="Cours de l'or">
            <Row
              title="Le gramme"
              value={ounceEUR ? formatMoney(ounceEUR / TROY_OUNCE_GRAMS, 'EUR') : '—'}
            />
            <Row
              title="L'once"
              value={ounceEUR ? formatMoney(ounceEUR, 'EUR') : '—'}
            />
            <p className="text-[0.875rem] text-muted mt-2">
              Tes pièces sont comptées au poids d'or qu'elles contiennent, sans la prime des
              boutiques.
            </p>
          </Section>
        </div>

        {lines.length > 0 && (
          <section className="card">
            <LineList
              title="Achats"
              onRemove={removeTransaction}
              lines={lines.map((tx) => {
                const now = meltValueEUR(tx.symbol!) * tx.quantity
                return {
                  id: tx.id,
                  title: tx.productName,
                  note: `${formatDate(tx.date)}, ${formatQuantity(tx.quantity)} pièce${tx.quantity > 1 ? 's' : ''}`,
                  value: formatEUR(tx.amountEUR),
                  valueNote: now ? `vaut ${formatEUR(now)}` : undefined,
                  name: `l'achat du ${formatDate(tx.date)}`,
                }
              })}
            />
          </section>
        )}
      </div>

      {adding && (
        <Sheet title="Achat d'or" onClose={() => setAdding(false)}>
          <GoldForm addGoldEntry={addGoldEntry} meltValueEUR={meltValueEUR} />
        </Sheet>
      )}
    </>
  )
}
