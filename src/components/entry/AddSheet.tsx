import { useState } from 'react'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import type { GoldEntry } from '../../parsers/goldManual'
import type { IconName } from '../ui/Icon'
import { IconDisc, Row } from '../ui/Row'
import { Sheet } from '../ui/Sheet'
import { GoldForm } from './GoldForm'
import { ImportZone } from './ImportZone'
import { MovementForm } from './MovementForm'

type Step = 'import' | 'savings' | 'cash' | 'gold'

const CHOICES: { id: Step | 'loan'; icon: IconName; label: string; note: string; color: string }[] = [
  { id: 'import', icon: 'file', label: 'Des relevés', note: 'PDF ou CSV de ta banque', color: 'var(--color-accent)' },
  { id: 'savings', icon: 'savings', label: 'Un mouvement du Livret A', note: 'versement ou retrait', color: 'var(--color-savings)' },
  { id: 'cash', icon: 'cash', label: 'Du cash', note: 'billets reçus ou dépensés', color: 'var(--color-savings)' },
  { id: 'gold', icon: 'gold', label: "Un achat d'or", note: 'pièces', color: 'var(--color-gold)' },
  { id: 'loan', icon: 'loans', label: 'Un emprunt', note: 'étudiant, conso ou auto', color: 'var(--color-crypto)' },
]

/** One button for everything that can be added, from any page. */
export function AddSheet({
  onClose,
  onLoan,
  importFiles,
  addSavingsDeposit,
  addCashMovement,
  addGoldEntry,
  meltValueEUR,
}: {
  onClose: () => void
  onLoan: () => void
  importFiles: (files: File[]) => Promise<ImportOutcome>
  addSavingsDeposit: (date: string, amountEUR: number) => ImportOutcome
  addCashMovement: (date: string, amountEUR: number) => ImportOutcome
  addGoldEntry: (entry: GoldEntry) => Promise<ImportOutcome>
  meltValueEUR: (coinId: string) => number
}) {
  const [step, setStep] = useState<Step | null>(null)

  return (
    <Sheet
      title={step ? CHOICES.find((c) => c.id === step)!.label : 'Ajouter'}
      onClose={onClose}
    >
      {!step && (
        <div className="-mt-1">
          {CHOICES.map((c) => (
            <Row
              key={c.id}
              lead={<IconDisc name={c.icon} color={c.color} />}
              title={c.label}
              note={c.note}
              onClick={() => (c.id === 'loan' ? onLoan() : setStep(c.id))}
              chevron
            />
          ))}
        </div>
      )}
      {step === 'import' && <ImportZone importFiles={importFiles} />}
      {step === 'savings' && (
        <MovementForm words={{ in: 'Versement', out: 'Retrait' }} onSubmit={addSavingsDeposit} />
      )}
      {step === 'cash' && (
        <MovementForm words={{ in: 'Reçu', out: 'Dépensé' }} onSubmit={addCashMovement} />
      )}
      {step === 'gold' && <GoldForm addGoldEntry={addGoldEntry} meltValueEUR={meltValueEUR} />}
      {step && (
        <button onClick={() => setStep(null)} className="link mt-5 min-h-11">
          Ajouter autre chose
        </button>
      )}
    </Sheet>
  )
}
