import { useState } from 'react'
import type { Position } from '../types'
import { ACCOUNTS } from '../types'
import { useIsNarrow } from '../hooks/useIsNarrow'
import { classColor, classOf } from '../utils/assetClass'
import {
  formatEUR,
  formatMoney,
  formatQuantity,
  formatSignedEUR,
  formatSignedPercent,
} from '../utils/formatters'
import { Section } from './ui/Section'
import { toneOf } from '../utils/tone'

type Sort = 'value' | 'gain' | 'percent' | 'annual' | 'day' | 'name'

const SORTS: { id: Sort; label: string }[] = [
  { id: 'value', label: 'Valeur' },
  { id: 'gain', label: 'Gain en euros' },
  { id: 'percent', label: 'Gain en %' },
  { id: 'annual', label: 'Gain par an' },
  { id: 'day', label: 'Dernière séance' },
  { id: 'name', label: 'Nom' },
]

interface PositionsTableProps {
  positions: Position[]
  showAccount: boolean
  /** Change of the last session by position, in percent. */
  dayPercent: Map<string, number>
  onSelect: (position: Position) => void
}

const accountNames = (p: Position) =>
  p.accounts.map((a) => ACCOUNTS.find((m) => m.kind === a)?.shortLabel ?? a).join(', ')

export function PositionsTable({
  positions,
  showAccount,
  dayPercent,
  onSelect,
}: PositionsTableProps) {
  const narrow = useIsNarrow()
  const [sort, setSort] = useState<Sort>('value')
  const [reversed, setReversed] = useState(false)

  const keyOf = (p: Position): number => {
    switch (sort) {
      case 'gain':
        return p.priced ? p.pnlEUR : -Infinity
      case 'percent':
        return p.priced ? p.pnlPercent : -Infinity
      case 'annual':
        return p.annualPercent ?? -Infinity
      case 'day':
        return dayPercent.get(p.key) ?? -Infinity
      default:
        return p.currentValueEUR
    }
  }
  const rows = [...positions].sort((a, b) => {
    const order = sort === 'name' ? a.name.localeCompare(b.name) : keyOf(b) - keyOf(a) || 0
    return reversed ? -order : order
  })

  const pick = (next: Sort) => {
    setReversed(next === sort ? !reversed : false)
    setSort(next)
  }

  const swatch = (p: Position) => (
    <span
      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
      style={{ backgroundColor: classColor(classOf(p.account)) }}
    />
  )

  if (narrow) {
    return (
      <Section
        title="Positions"
        aside={
          <label className="flex items-center gap-2 text-[0.9375rem]">
            <span className="text-muted">Trier par</span>
            <select
              value={sort}
              onChange={(e) => {
                setReversed(false)
                setSort(e.target.value as Sort)
              }}
              className="field w-auto! min-h-9 py-1 pr-1"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <ul className="-mt-2 divide-y divide-line">
          {rows.map((p) => {
            const shownPercent =
              sort === 'annual'
                ? p.annualPercent
                : sort === 'day'
                  ? (dayPercent.get(p.key) ?? null)
                  : p.pnlPercent
            return (
              <li key={p.key}>
                <button
                  onClick={() => onSelect(p)}
                  className="w-full grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-3 text-left"
                >
                  {swatch(p)}
                  <span className="font-medium truncate">{p.name}</span>
                  <span className="text-right font-semibold whitespace-nowrap">
                    {p.priced ? formatEUR(p.currentValueEUR) : 'sans cours'}
                  </span>
                  <span className="col-start-2 text-[0.9375rem] text-muted truncate">
                    {formatQuantity(p.quantity)} × {formatEUR(p.priced ? p.currentPriceEUR : p.avgCostEUR)}
                  </span>
                  <span
                    className={`text-right text-[0.9375rem] whitespace-nowrap ${p.priced ? toneOf(shownPercent ?? 0) : 'text-muted'}`}
                  >
                    {!p.priced
                      ? 'à corriger'
                      : `${sort === 'annual' || sort === 'day' ? '' : `${formatSignedEUR(p.pnlEUR)}, `}${
                          shownPercent == null ? '—' : formatSignedPercent(shownPercent, 1)
                        }${sort === 'annual' && shownPercent != null ? ' par an' : ''}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Section>
    )
  }

  const head = (id: Sort, label: string, right = true) => (
    <th
      className={right ? 'num' : ''}
      aria-sort={sort === id ? (reversed !== (id === 'name') ? 'ascending' : 'descending') : undefined}
    >
      <button
        onClick={() => pick(id)}
        className={`hover:text-ink ${sort === id ? 'text-ink font-semibold' : ''}`}
      >
        {sort === id && (
          <span aria-hidden>{reversed !== (id === 'name') ? '↑' : '↓'} </span>
        )}
        {label}
      </button>
    </th>
  )

  return (
    <Section title="Positions">
      <div className="overflow-x-auto">
        <table className="data">
          <thead>
            <tr>
              {head('name', 'Nom', false)}
              <th className="num">Quantité</th>
              <th className="num">Prix d'achat</th>
              <th className="num">Cours</th>
              {head('day', 'Séance')}
              {head('value', 'Valeur')}
              {head('gain', 'Gain')}
              {head('percent', 'Gain en %')}
              {head('annual', 'Par an')}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const foreign = p.currency !== 'EUR'
              const day = dayPercent.get(p.key)
              return (
                <tr
                  key={p.key}
                  onClick={() => onSelect(p)}
                  className="cursor-pointer hover:bg-sunken/60"
                >
                  <td className="max-w-72">
                    <span className="flex items-center gap-2.5">
                      {swatch(p)}
                      <span className="min-w-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelect(p)
                          }}
                          className="block max-w-full truncate font-semibold text-left"
                        >
                          {p.name}
                        </button>
                        <span className="block truncate text-muted">
                          {p.ticker || p.isin}
                          {showAccount && `, ${accountNames(p)}`}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="num">{formatQuantity(p.quantity)}</td>
                  <td className="num">
                    {formatEUR(p.avgCostEUR)}
                    {foreign && (
                      <span className="block text-muted">
                        {formatMoney(p.avgCostLocal, p.currency)}
                      </span>
                    )}
                  </td>
                  <td className="num">
                    {p.priced ? formatEUR(p.currentPriceEUR) : <span className="text-warn">sans cours</span>}
                    {p.priced && foreign && (
                      <span className="block text-muted">
                        {formatMoney(p.currentPriceLocal, p.currency)}
                      </span>
                    )}
                  </td>
                  <td className={`num ${toneOf(day ?? 0)}`}>
                    {day == null ? '—' : formatSignedPercent(day)}
                  </td>
                  <td className="num font-semibold">
                    {p.priced ? formatEUR(p.currentValueEUR) : '—'}
                  </td>
                  <td className={`num font-medium ${p.priced ? toneOf(p.pnlEUR) : 'text-muted'}`}>
                    {p.priced ? formatSignedEUR(p.pnlEUR) : '—'}
                  </td>
                  <td className={`num font-medium ${p.priced ? toneOf(p.pnlEUR) : 'text-muted'}`}>
                    {p.priced ? formatSignedPercent(p.pnlPercent) : '—'}
                  </td>
                  <td
                    className={`num ${toneOf(p.annualPercent ?? 0)}`}
                    title={p.annualPercent == null ? "Détenu depuis moins d'un an, ou sans cours" : undefined}
                  >
                    {p.annualPercent == null ? '—' : formatSignedPercent(p.annualPercent)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Section>
  )
}
