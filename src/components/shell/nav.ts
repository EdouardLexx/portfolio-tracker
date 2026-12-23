import type { Page } from '../../hooks/useRoute'
import type { IconName } from '../ui/Icon'

export const NAV: { id: Page; label: string; icon: IconName; color: string }[] = [
  { id: 'patrimoine', label: 'Patrimoine', icon: 'wealth', color: 'var(--color-accent)' },
  { id: 'placements', label: 'Placements', icon: 'investments', color: 'var(--color-stocks)' },
  { id: 'epargne', label: 'Épargne', icon: 'savings', color: 'var(--color-savings)' },
  { id: 'or', label: 'Or', icon: 'gold', color: 'var(--color-gold)' },
  { id: 'emprunts', label: 'Emprunts', icon: 'loans', color: 'var(--color-crypto)' },
  { id: 'donnees', label: 'Données', icon: 'data', color: 'var(--color-muted)' },
]
