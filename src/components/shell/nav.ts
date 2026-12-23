import type { Page } from '../../hooks/useRoute'
import type { IconName } from '../ui/Icon'

export const NAV: { id: Page; label: string; icon: IconName }[] = [
  { id: 'patrimoine', label: 'Patrimoine', icon: 'wealth' },
  { id: 'placements', label: 'Placements', icon: 'investments' },
  { id: 'epargne', label: 'Épargne', icon: 'savings' },
  { id: 'or', label: 'Or', icon: 'gold' },
  { id: 'emprunts', label: 'Emprunts', icon: 'loans' },
  { id: 'donnees', label: 'Données', icon: 'data' },
]
