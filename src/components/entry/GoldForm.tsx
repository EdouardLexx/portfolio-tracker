import { useState } from 'react'
import { COIN_SPECS } from '../../types'
import type { ImportOutcome } from '../../hooks/usePortfolio'
import type { GoldEntry } from '../../parsers/goldManual'
import { localToday } from '../../utils/dates'
import { formatMoney } from '../../utils/formatters'
import { parseDecimalInput } from '../../utils/input'
import { Field, Outcome } from '../ui/Form'

export function GoldForm({
  addGoldEntry,
  meltValueEUR,
}: {
  addGoldEntry: (entry: GoldEntry) => Promise<ImportOutcome>
  meltValueEUR: (coinId: string) => number
}) {
  const [coinId, setCoinId] = useState(COIN_SPECS[0].id)
  const [date, setDate] = useState(localToday())
  const [quantity, setQuantity] = useState('1')
  const [paid, setPaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)
  const melt = meltValueEUR(coinId)
  const refuse = (message: string) => setOutcome({ ok: false, warnings: [], message })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const count = parseDecimalInput(quantity)
    if (!(count > 0)) return refuse('Indique une quantité de pièces supérieure à zéro.')

    // An unreadable amount must not pass for an empty one, which would record
    // the gold price of the day in its place.
    const totalPaidEUR = paid.trim() ? parseDecimalInput(paid) : undefined
    if (totalPaidEUR !== undefined && !(totalPaidEUR > 0)) {
      return refuse('Montant payé illisible : écris seulement le nombre, par exemple 450 ou 1 250,50.')
    }

    setBusy(true)
    setOutcome(null)
    try {
      const result = await addGoldEntry({ coinId, date, quantity: count, totalPaidEUR })
      setOutcome(result)
      if (!result.ok) return
      setQuantity('1')
      setPaid('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 max-w-xl">
      <Field
        label="Pièce"
        hint={melt ? `Contient pour ${formatMoney(melt, 'EUR')} d'or au cours actuel` : undefined}
      >
        <select value={coinId} onChange={(e) => setCoinId(e.target.value)} className="field">
          {COIN_SPECS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nombre de pièces">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="field"
          />
        </Field>
        <Field label="Date d'achat">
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
      <Field
        label="Payé au total (€), facultatif"
        hint="Sans montant, l'achat est compté au cours de l'or de ce jour-là."
      >
        <input
          inputMode="decimal"
          value={paid}
          onChange={(e) => setPaid(e.target.value)}
          className="field"
        />
      </Field>
      <button type="submit" disabled={busy} className="btn btn-primary">
        {busy ? 'Ajout…' : 'Ajouter'}
      </button>
      {outcome && <Outcome outcome={outcome} />}
    </form>
  )
}
