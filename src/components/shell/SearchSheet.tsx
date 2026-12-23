import { useState } from 'react'
import type { Position } from '../../types'
import type { Page } from '../../hooks/useRoute'
import { classColor, classOf } from '../../utils/assetClass'
import { formatEUR } from '../../utils/formatters'
import { Icon, type IconName } from '../ui/Icon'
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
  color?: string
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
        color: classColor(classOf(p.account)),
        run: () => onSelect(p),
      })),
    ...NAV.map((n) => ({ key: n.id, label: n.label, icon: n.icon, run: () => go(n.id) })),
    ...commands.map((c) => ({ key: c.label, ...c })),
  ]
  const words = plain(query).split(/\s+/).filter(Boolean)
  const hits = all
    .filter((h) => words.every((w) => plain(`${h.label} ${h.codes ?? ''}`).includes(w)))
    .slice(0, 12)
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
        <CloseButton onClick={onClose} />
      </div>
      <ul id="search-hits" role="listbox" className="mt-2 border-t border-line pt-2 min-h-80">
        {hits.map((h, i) => (
          <li
            key={h.key}
            id={`hit-${i}`}
            role="option"
            aria-selected={i === chosen}
            onClick={() => run(h)}
            onPointerMove={() => setAt(i)}
            className={`flex items-center gap-3 min-h-12 px-3 -mx-3 rounded-lg cursor-pointer ${
              i === chosen ? 'bg-sunken' : ''
            }`}
          >
            {h.icon ? (
              <Icon name={h.icon} />
            ) : (
              <span className="w-5 flex justify-center">
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: h.color }} />
              </span>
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
