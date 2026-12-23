import { useMemo, useState } from 'react'
import type { Transaction } from '../../types'
import { formatNumber, formatRoundEUR, hiddenInput } from '../../utils/formatters'
import { paymentToReach, yearsToReach } from '../../utils/goal'
import { parseDecimalInput } from '../../utils/input'
import { wealthStats } from '../../utils/projection'
import { Section } from '../ui/Section'

/** Used when the history gives no return of its own. */
const DEFAULT_RATE = 0.04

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
  const [editing, setEditing] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState(false)
  const pace = useMemo(() => wealthStats(transactions, value)?.pace ?? null, [transactions, value])

  if (!goal || editing) {
    return (
      <Section title="Objectif">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const next = parseDecimalInput(input)
            setError(!(next > 0))
            if (!(next > 0)) return
            setGoal(next)
            setEditing(false)
          }}
        >
          <label>
            <span className="block mb-2 text-muted max-w-prose">
              Fixe un montant à atteindre : tu verras où tu en es, et quand tu y seras à ton rythme
              actuel.
            </span>
            <span className="flex flex-wrap gap-2">
              <input
                autoFocus={editing}
                inputMode="decimal"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="50 000"
                aria-label="Montant à atteindre, en euros"
                className={`field max-w-44 ${editing ? hiddenInput() : ''}`}
              />
              <button type="submit" className="btn btn-primary">
                Fixer l'objectif
              </button>
              {editing && goal && (
                <button
                  type="button"
                  onClick={() => {
                    setGoal(null)
                    setEditing(false)
                    setInput('')
                  }}
                  className="btn btn-quiet"
                >
                  Retirer
                </button>
              )}
            </span>
          </label>
          {error && <p className="mt-2 text-loss">Écris un montant, par exemple 50 000.</p>}
        </form>
      </Section>
    )
  }

  const percent = Math.max(0, Math.min(100, (value / goal) * 100))
  const rate = Math.max(-0.5, Math.min(0.08, pace?.annualReturn ?? DEFAULT_RATE))
  const years = pace ? yearsToReach(value, pace.contributedPerYear, rate, goal) : null
  const five = pace && years != null && years > 5 ? paymentToReach(value, rate, goal, 5) / 12 : null

  return (
    <Section
      title={`Objectif : ${formatRoundEUR(goal)}`}
      aside={
        <button
          onClick={() => {
            setInput(String(goal).replace('.', ','))
            setEditing(true)
          }}
          className="link"
        >
          Modifier
        </button>
      }
    >
      <div
        role="progressbar"
        aria-label="Objectif atteint"
        aria-valuenow={Math.round(percent)}
        className="h-4 rounded-[4px] bg-sunken overflow-hidden"
      >
        <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-3 text-lg font-semibold">
        {value >= goal
          ? 'Objectif atteint'
          : `${formatNumber(percent, 0)} %, il manque ${formatRoundEUR(goal - value)}`}
      </p>
      {value < goal && (
        <p className="mt-1 text-muted max-w-prose">
          {!pace
            ? "La date estimée apparaîtra après un an d'historique."
            : years == null
              ? "À ton rythme actuel, il n'est pas atteint : il faudrait verser davantage."
              : `À ton rythme actuel, tu y seras vers ${inYears(years)} (${formatRoundEUR(pace.contributedPerYear / 12)} versés par mois, ${formatNumber(rate * 100, 1)} % par an).`}
          {five != null && ` Pour l'atteindre en cinq ans : ${formatRoundEUR(five)} par mois.`}
        </p>
      )}
    </Section>
  )
}
