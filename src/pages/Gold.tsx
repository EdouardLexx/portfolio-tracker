import type { Position, Transaction } from '../types'
import { COIN_SPECS, TROY_OUNCE_GRAMS } from '../types'
import type { ImportOutcome } from '../hooks/usePortfolio'
import type { GoldEntry } from '../parsers/goldManual'
import { GoldForm } from '../components/entry/GoldForm'
import { BigEUR } from '../components/ui/BigEUR'
import { LineList } from '../components/ui/LineList'
import { Fact, Facts, Section } from '../components/ui/Section'
import { toneOf } from '../utils/tone'
import { formatDate } from '../utils/dates'
import {
  formatEUR,
  formatHolding,
  formatMoney,
  formatNumber,
  formatQuantity,
  formatSignedEUR,
  formatSignedPercent,
} from '../utils/formatters'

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
  const lines = transactions.filter((t) => t.account === 'gold')
  const coins = positions.filter((p) => p.accounts.includes('gold'))
  const priced = coins.filter((p) => p.priced)
  const value = priced.reduce((s, p) => s + p.currentValueEUR, 0)
  const cost = priced.reduce((s, p) => s + p.totalCostEUR, 0)
  const grams = coins.reduce((s, p) => s + p.quantity * gramsOf(p.key), 0)
  const ounceEUR = usdRate ? goldSpotUSD / usdRate : 0

  return (
    <>
      <div className="mb-10">
        <h1 className="text-lg text-muted mb-1.5">Or</h1>
        <p>
          <BigEUR value={value} />
        </p>
        {priced.length > 0 && (
          <p className="mt-3">
            <span className={`font-semibold ${toneOf(value - cost)}`}>
              {formatSignedEUR(value - cost)}
              {cost > 0 && ` (${formatSignedPercent(((value - cost) / cost) * 100)})`}
            </span>{' '}
            depuis tes achats, pour {formatHolding(grams, 1)} g d'or fin
          </p>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-x-12 gap-y-10 items-start">
        <div className="space-y-10 min-w-0">
          <Section title="Cours de l'or">
            <Facts className="md:grid-cols-2!">
              <Fact
                label="L'once"
                value={ounceEUR ? formatMoney(ounceEUR, 'EUR') : '—'}
                note={goldSpotUSD ? `${formatNumber(goldSpotUSD)} dollars` : 'cours indisponible'}
              />
              <Fact
                label="Le gramme"
                value={ounceEUR ? formatMoney(ounceEUR / TROY_OUNCE_GRAMS, 'EUR') : '—'}
                note="or fin, New York"
              />
            </Facts>
            <p className="text-[0.9375rem] text-muted mt-4 max-w-prose">
              Tes pièces sont comptées au poids d'or qu'elles contiennent. En boutique, elles se
              vendent un peu plus cher : cette prime n'est pas suivie.
            </p>
          </Section>

          {coins.length > 0 && (
            <Section title="Tes pièces">
              <ul className="-mt-2 divide-y divide-line">
                {coins.map((p) => (
                  <li key={p.key}>
                    <button
                      onClick={() => onSelect(p)}
                      className="group w-full grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3 text-left"
                    >
                      <span className="font-medium truncate group-hover:underline underline-offset-4">
                        {p.name}
                      </span>
                      <span className="text-right font-semibold whitespace-nowrap">
                        {p.priced ? formatEUR(p.currentValueEUR) : 'sans cours'}
                      </span>
                      <span className="text-[0.9375rem] text-muted">
                        {formatQuantity(p.quantity)} pièce{p.quantity > 1 ? 's' : ''},{' '}
                        {formatHolding(p.quantity * gramsOf(p.key), 1)} g
                      </span>
                      <span className={`text-right text-[0.9375rem] ${toneOf(p.priced ? p.pnlEUR : 0)}`}>
                        {p.priced &&
                          `${formatSignedEUR(p.pnlEUR)}, ${formatSignedPercent(p.pnlPercent, 1)}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <div className="space-y-10 min-w-0">
          <Section title="Ajouter un achat">
            <GoldForm addGoldEntry={addGoldEntry} meltValueEUR={meltValueEUR} />
          </Section>

          {lines.length > 0 && (
            <Section title="Achats enregistrés">
              <LineList
                onRemove={removeTransaction}
                lines={lines.map((tx) => {
                  const now = meltValueEUR(tx.symbol!) * tx.quantity
                  return {
                    id: tx.id,
                    title: tx.productName,
                    note: `${formatDate(tx.date)}, ${formatQuantity(tx.quantity)} × ${formatEUR(tx.price)}`,
                    value: formatEUR(tx.amountEUR),
                    valueNote: now ? `vaut ${formatEUR(now)}` : undefined,
                    name: `l'achat du ${formatDate(tx.date)}`,
                  }
                })}
              />
            </Section>
          )}
        </div>
      </div>
    </>
  )
}
