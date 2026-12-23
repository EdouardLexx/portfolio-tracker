import { useMemo, useState } from 'react'
import type { Transaction } from '../../types'
import { formatNumber, formatRoundEUR, hiddenInput } from '../../utils/formatters'
import { paymentToReach, yearsToReach } from '../../utils/goal'
import { parseDecimalInput } from '../../utils/input'
import { wealthStats } from '../../utils/projection'
import { Field } from '../ui/Form'
import { Ring } from '../ui/Ring'
import { Section } from '../ui/Section'
import { Sheet } from '../ui/Sheet'
import { useCloseSheet } from '../ui/sheetContext'

/** Used when the history gives no return of its own. */
const DEFAULT_RATE = 0.04
/** A few good years are not a promise: nothing above this is carried forward. */
const MAX_RATE = 0.08

function inYears(years: number): string {
  const date = new Date()
  date.setMonth(date.getMonth() + Math.ceil(years * 12))
  return date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
}

/** A target, how far it is, and when the current pace gets there. */
export function GoalCard({
  goal,
  setGoal,
  value,
  transactions,
}: {
  goal: number | null
  setGoal: (goal: number | null) => void
  value: number
  transactions: Transaction[]
}) {
  const [open, setOpen] = useState(false)
  const pace = useMemo(() => wealthStats(transactions, value)?.pace ?? null, [transactions, value])
  const rate = Math.max(-0.5, Math.min(MAX_RATE, pace?.annualReturn ?? DEFAULT_RATE))
  const years = goal && pace ? yearsToReach(value, pace.contributedPerYear, rate, goal) : null
  const five =
    goal && pace && value < goal && (years == null || years > 5)
      ? paymentToReach(value, rate, goal, 5) / 12
      : null

  return (
    <Section
      title="Objectif"
      aside={
        goal != null && (
          <button onClick={() => setOpen(true)} className="link min-h-9">
            Modifier
          </button>
        )
      }
    >
      {goal == null ? (
        <div>
          <p className="text-muted mb-4">
            Fixe un montant à atteindre et vois quand tu y seras, à ton rythme.
          </p>
          <button onClick={() => setOpen(true)} className="btn btn-primary">
            Fixer un objectif
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-5">
          <Ring percent={(value / goal) * 100} label="Objectif atteint">
            {formatNumber(Math.min(100, (value / goal) * 100), 0)} %
          </Ring>
          <div className="min-w-0">
            <p className="text-xl font-semibold tracking-tight">{formatRoundEUR(goal)}</p>
            <p className="text-muted mt-0.5">
              {value >= goal
                ? 'Objectif atteint'
                : !pace
                  ? "Date estimée après un an d'historique"
                  : years == null
                    ? 'Hors de portée à ton rythme actuel'
                    : `Vers ${inYears(years)} à ce rythme`}
            </p>
          </div>
        </div>
      )}

      {open && (
        <Sheet title="Objectif" onClose={() => setOpen(false)}>
          <GoalForm goal={goal} setGoal={setGoal} />
          {goal != null && pace && value < goal && (
            <p className="text-[0.9375rem] text-muted mt-5">
              L'estimation prolonge tes versements ({formatRoundEUR(pace.contributedPerYear / 12)}{' '}
              par mois) avec un rendement de {formatNumber(rate * 100, 1)} % par an, plafonné à{' '}
              {formatNumber(MAX_RATE * 100, 0)} %.
              {five != null && ` Pour l'atteindre en cinq ans : ${formatRoundEUR(five)} par mois.`}
            </p>
          )}
        </Sheet>
      )}
    </Section>
  )
}

function GoalForm({ goal, setGoal }: { goal: number | null; setGoal: (goal: number | null) => void }) {
  const close = useCloseSheet()
  const [input, setInput] = useState(goal ? String(goal).replace('.', ',') : '')
  const [error, setError] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const next = parseDecimalInput(input)
        setError(!(next > 0))
        if (!(next > 0)) return
        setGoal(next)
        close()
      }}
      className="space-y-4"
    >
      <Field label="Montant à atteindre (€)">
        <input
          autoFocus
          inputMode="decimal"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="50 000"
          className={`field text-xl! font-semibold ${goal ? hiddenInput() : ''}`}
        />
      </Field>
      {error && <p className="text-loss">Écris un montant, par exemple 50 000.</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary flex-1">
          Enregistrer
        </button>
        {goal != null && (
          <button
            type="button"
            onClick={() => {
              setGoal(null)
              close()
            }}
            className="btn"
          >
            Retirer
          </button>
        )}
      </div>
    </form>
  )
}
