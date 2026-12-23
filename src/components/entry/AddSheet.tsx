import { useState } from 'react'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import type { GoldEntry } from '../../parsers/goldManual'
import { Icon, type IconName } from '../ui/Icon'
import { Sheet } from '../ui/Sheet'
import { GoldForm } from './GoldForm'
import { ImportZone } from './ImportZone'
import { MovementForm } from './MovementForm'

type Step = 'import' | 'savings' | 'cash' | 'gold'

const CHOICES: { id: Step | 'loan'; icon: IconName; label: string; note: string }[] = [
  { id: 'import', icon: 'file', label: 'Des relevés', note: 'PDF ou CSV de ta banque ou de ton courtier' },
  { id: 'savings', icon: 'savings', label: 'Un mouvement du Livret A', note: 'versement ou retrait' },
  { id: 'cash', icon: 'cash', label: 'Du cash', note: 'billets reçus ou dépensés' },
  { id: 'gold', icon: 'gold', label: "Un achat d'or", note: 'pièces, au prix payé ou au cours du jour' },
  { id: 'loan', icon: 'loans', label: 'Un emprunt', note: 'étudiant, conso ou auto' },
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
        <ul className="divide-y divide-line -mt-2">
          {CHOICES.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => (c.id === 'loan' ? onLoan() : setStep(c.id))}
                className="group w-full flex items-center gap-4 py-3.5 text-left"
              >
                <Icon name={c.icon} className="w-6 h-6" />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold group-hover:underline underline-offset-4">
                    {c.label}
                  </span>
                  <span className="block text-muted">{c.note}</span>
                </span>
                <Icon name="chevron" className="w-4.5 h-4.5 text-muted" />
              </button>
            </li>
          ))}
        </ul>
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
        <button onClick={() => setStep(null)} className="link mt-6">
          Ajouter autre chose
        </button>
      )}
    </Sheet>
  )
}
