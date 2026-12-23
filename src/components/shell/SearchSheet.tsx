import { useState } from 'react'
import type { Position } from '../../types'
import type { Page } from '../../hooks/useRoute'
import { classOf, type AssetClass } from '../../utils/assetClass'
import { formatEUR } from '../../utils/formatters'
import { Icon, type IconName } from '../ui/Icon'
import { IconDisc, Monogram } from '../ui/Row'
import { CloseButton, Sheet } from '../ui/Sheet'
import { NAV } from './nav'

export interface Command {
  label: string
  icon: IconName
  run: () => void
}

interface Hit {
  key: string
  label: string
  note?: string
  /** Ticker and ISIN: searched, not shown. */
  codes?: string
  icon?: IconName
  kind?: AssetClass
  run: () => void
}

/** Accents and capitals do not matter: "epargne" finds « Épargne ». */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function SearchSheet({
  positions,
  commands,
  onSelect,
  go,
  onClose,
}: {
  positions: Position[]
  commands: Command[]
  onSelect: (position: Position) => void
  go: (page: Page) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)

  const all: Hit[] = [
    ...[...positions]
      .sort((a, b) => b.currentValueEUR - a.currentValueEUR)
      .map((p) => ({
        key: p.key,
        label: p.name,
        note: p.priced ? formatEUR(p.currentValueEUR) : 'sans cours',
        codes: `${p.ticker} ${p.isin}`,
        kind: classOf(p.account),
        run: () => onSelect(p),
      })),
    ...NAV.map((n) => ({ key: n.id, label: n.label, icon: n.icon, run: () => go(n.id) })),
    ...commands.map((c) => ({ key: c.label, ...c })),
  ]
  const words = plain(query).split(/\s+/).filter(Boolean)
  const hits = all
    .filter((h) => words.every((w) => plain(`${h.label} ${h.codes ?? ''}`).includes(w)))
    .slice(0, words.length ? 10 : 6)
  const chosen = Math.min(at, hits.length - 1)

  const run = (hit: Hit | undefined) => {
    if (!hit) return
    onClose()
    hit.run()
  }

  return (
    <Sheet title="Rechercher" onClose={onClose} bare>
      <div className="flex items-center gap-2 -mx-1">
        <Icon name="search" className="w-5 h-5 text-muted" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded
          aria-controls="search-hits"
          aria-activedescendant={hits.length ? `hit-${chosen}` : undefined}
          aria-label="Rechercher un titre, une page ou une action"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setAt(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setAt(Math.min(hits.length - 1, chosen + 1))
            else if (e.key === 'ArrowUp') setAt(Math.max(0, chosen - 1))
            else if (e.key === 'Enter') run(hits[chosen])
            else return
            e.preventDefault()
          }}
          placeholder="Un titre, une page, une action"
          className="flex-1 min-w-0 min-h-11 bg-transparent text-lg outline-none placeholder:text-muted"
        />
        <CloseButton />
      </div>
      <ul id="search-hits" role="listbox" className="mt-3 min-h-80">
        {hits.map((h, i) => (
          <li
            key={h.key}
            id={`hit-${i}`}
            role="option"
            aria-selected={i === chosen}
            onClick={() => run(h)}
            onPointerMove={() => setAt(i)}
            className={`flex items-center gap-3 min-h-14 px-3 -mx-3 rounded-2xl cursor-pointer ${
              i === chosen ? 'bg-sunken' : ''
            }`}
          >
            {h.icon ? (
              <IconDisc name={h.icon} />
            ) : (
              <Monogram name={h.label} kind={h.kind ?? 'stocks'} />
            )}
            <span className="font-medium truncate">{h.label}</span>
            {h.note && (
              <span className="ml-auto text-[0.9375rem] text-muted whitespace-nowrap truncate max-w-[45%]">
                {h.note}
              </span>
            )}
          </li>
        ))}
        {!hits.length && <li className="py-6 text-muted">Rien ne correspond à « {query} ».</li>}
      </ul>
    </Sheet>
  )
}
