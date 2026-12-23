import { useState } from 'react'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import { localToday } from '../../utils/dates'
import { parseDecimalInput } from '../../utils/input'
import { Field, Outcome } from '../ui/Form'
import { Segmented } from '../ui/Segmented'

/**
 * Money in or out of the Livret A or the cash held. The direction is a choice
 * of its own: nobody should have to type a minus sign on a phone keyboard,
 * which often has none.
 */
export function MovementForm({
  words,
  start = 'in',
  onSubmit,
}: {
  /** What an entry and an exit are called here. */
  words: { in: string; out: string }
  start?: 'in' | 'out'
  onSubmit: (date: string, amountEUR: number) => ImportOutcome
}) {
  const [direction, setDirection] = useState<'in' | 'out'>(start)
  const [date, setDate] = useState(localToday())
  const [amount, setAmount] = useState('')
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const value = parseDecimalInput(amount)
        if (!Number.isFinite(value) || value === 0) {
          setOutcome({ ok: false, warnings: [], message: 'Écris un montant, par exemple 250 ou 1 200,50.' })
          return
        }
        // A minus typed all the same still means money out.
        const out = direction === 'out' || value < 0
        const result = onSubmit(date, out ? -Math.abs(value) : value)
        setOutcome(result)
        if (result.ok) setAmount('')
      }}
      className="space-y-4"
    >
      <Segmented
        label="Sens du mouvement"
        options={[
          { id: 'in', label: words.in },
          { id: 'out', label: words.out },
        ]}
        value={direction}
        onChange={setDirection}
        className="w-full"
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Montant (€)">
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="250"
            className="field"
          />
        </Field>
        <Field label="Date">
          <input
            type="date"
            required
            value={date}
            max={localToday()}
            onChange={(e) => setDate(e.target.value)}
            className="field"
          />
        </Field>
      </div>
      <button type="submit" className="btn btn-primary w-full">
        Ajouter
      </button>
      {outcome && <Outcome outcome={outcome} />}
    </form>
  )
}
