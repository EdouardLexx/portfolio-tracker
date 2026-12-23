import type { ReactNode } from 'react'
import { useState } from 'react'
import type { Page } from '../../hooks/useRoute'
import { Icon, type IconName } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { NAV } from './nav'

/** Pages with a place of their own in the bar of a phone; the rest is in "Plus". */
const IN_BAR: Page[] = ['patrimoine', 'placements', 'epargne']

interface NavProps {
  page: Page
  go: (page: Page) => void
  /** Something on the Données page asks for attention. */
  alert: boolean
}

const Dot = () => <span className="w-2 h-2 rounded-full bg-gold" />

export function TopNav({ page, go, alert }: NavProps) {
  return (
    <nav aria-label="Pages" className="hidden lg:flex gap-1">
      {NAV.map((n) => (
        <button
          key={n.id}
          onClick={() => go(n.id)}
          aria-current={n.id === page ? 'page' : undefined}
          className={`relative flex items-center gap-1.5 min-h-11 px-3 ${
            n.id === page
              ? 'font-semibold after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-ink'
              : 'text-muted hover:text-ink'
          }`}
        >
          {n.label}
          {n.id === 'donnees' && alert && <Dot />}
        </button>
      ))}
    </nav>
  )
}

export function BottomNav({
  page,
  go,
  alert,
  onAdd,
  tools,
}: NavProps & { onAdd: () => void; tools: (close: () => void) => ReactNode }) {
  const [more, setMore] = useState(false)
  const close = () => setMore(false)
  const others = NAV.filter((n) => !IN_BAR.includes(n.id))
  const inMore = others.some((n) => n.id === page)

  const tab = (label: string, icon: IconName, active: boolean, onClick: () => void, dot = false) => (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative flex flex-col items-center justify-center gap-0.5 min-h-14 text-[0.8125rem] ${
        active ? 'font-semibold' : 'text-muted'
      }`}
    >
      <Icon name={icon} className="w-6 h-6" />
      {label}
      {dot && (
        <span className="absolute top-1.5 left-1/2 ml-3">
          <Dot />
        </span>
      )}
    </button>
  )

  return (
    <>
      <nav
        aria-label="Pages"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-ground border-t border-line pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 max-w-lg mx-auto">
          {tab('Patrimoine', 'wealth', page === 'patrimoine', () => go('patrimoine'))}
          {tab('Placements', 'investments', page === 'placements', () => go('placements'))}
          <button
            onClick={onAdd}
            aria-label="Ajouter"
            className="self-center justify-self-center w-12 h-12 rounded-full bg-ink text-ground flex items-center justify-center"
          >
            <Icon name="add" className="w-6 h-6" />
          </button>
          {tab('Épargne', 'savings', page === 'epargne', () => go('epargne'))}
          {tab('Plus', 'more', inMore, () => setMore(true), alert)}
        </div>
      </nav>
      {more && (
        <Sheet title="Plus" onClose={close}>
          <ul className="divide-y divide-line -mt-2 mb-4">
            {others.map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => {
                    close()
                    go(n.id)
                  }}
                  aria-current={n.id === page ? 'page' : undefined}
                  className="w-full flex items-center gap-4 min-h-14 text-left text-lg font-medium"
                >
                  <Icon name={n.icon} className="w-6 h-6" />
                  <span className="flex-1">{n.label}</span>
                  {n.id === 'donnees' && alert && (
                    <span className="tag bg-warn-soft text-warn">à vérifier</span>
                  )}
                  <Icon name="chevron" className="w-4.5 h-4.5 text-muted" />
                </button>
              </li>
            ))}
          </ul>
          {tools(close)}
        </Sheet>
      )}
    </>
  )
}
