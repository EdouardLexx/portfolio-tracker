import type { ReactNode } from 'react'
import type { Page } from '../../hooks/useRoute'
import { useThumb } from '../../hooks/useThumb'
import { Icon, type IconName } from '../ui/Icon'
import { IconDisc, Row } from '../ui/Row'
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

export const Dot = ({ className = '' }: { className?: string }) => (
  <span className={`w-2 h-2 rounded-full bg-gold ${className}`} />
)

export function TopNav({ page, go, alert }: NavProps) {
  const { bar, thumb } = useThumb<HTMLElement>('[aria-current="page"]', page)
  return (
    <nav ref={bar} aria-label="Pages" className="hidden lg:flex relative rounded-full bg-sunken p-1">
      {thumb && (
        <span
          aria-hidden
          className="absolute inset-y-1 left-0 rounded-full bg-thumb shadow-[0_1px_4px_rgb(10_12_18/0.12)] transition-[transform,width] duration-400 ease-soft"
          style={thumb}
        />
      )}
      {NAV.map((n) => (
        <button
          key={n.id}
          onClick={() => go(n.id)}
          aria-current={n.id === page ? 'page' : undefined}
          className={`relative flex items-center gap-1.5 min-h-9 px-3 xl:px-4 rounded-full font-medium text-[0.9375rem] transition-colors duration-200 ${
            n.id === page ? 'text-ink' : 'text-muted hover:text-ink'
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
  onMore,
}: NavProps & { onAdd: () => void; onMore: () => void }) {
  const tab = (label: string, icon: IconName, active: boolean, onClick: () => void, dot = false) => (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative flex flex-col items-center justify-center gap-0.5 min-h-15 text-[0.6875rem] font-medium transition-[color,transform] duration-200 active:scale-95 ${
        active ? 'text-accent' : 'text-muted'
      }`}
    >
      <Icon name={icon} className="w-6 h-6" />
      {label}
      {dot && <Dot className="absolute top-2 left-1/2 ml-3" />}
    </button>
  )

  return (
    <nav
      aria-label="Pages"
      className="lg:hidden glass fixed bottom-0 inset-x-0 z-30 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        {tab('Patrimoine', 'wealth', page === 'patrimoine', () => go('patrimoine'))}
        {tab('Placements', 'investments', page === 'placements', () => go('placements'))}
        <button
          onClick={onAdd}
          aria-label="Ajouter"
          className="btn btn-primary btn-icon w-12! h-12 self-center justify-self-center"
        >
          <Icon name="add" className="w-6 h-6" />
        </button>
        {tab('Épargne', 'savings', page === 'epargne', () => go('epargne'))}
        {tab('Plus', 'more', !IN_BAR.includes(page), onMore, alert)}
      </div>
    </nav>
  )
}

/** The pages a phone has no room for, then the settings, on every screen. */
export function MoreSheet({
  go,
  alert,
  onClose,
  children,
}: Omit<NavProps, 'page'> & { onClose: () => void; children: ReactNode }) {
  return (
    <Sheet title="Plus" onClose={onClose}>
      <div className="lg:hidden mb-3">
        {NAV.filter((n) => !IN_BAR.includes(n.id)).map((n) => (
          <Row
            key={n.id}
            lead={<IconDisc name={n.icon} color={n.color} />}
            title={n.label}
            value={
              n.id === 'donnees' && alert ? (
                <span className="tag bg-warn-soft text-warn">à vérifier</span>
              ) : undefined
            }
            onClick={() => {
              onClose()
              go(n.id)
            }}
            chevron
          />
        ))}
      </div>
      {children}
    </Sheet>
  )
}
