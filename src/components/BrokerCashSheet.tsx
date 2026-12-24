import { useState } from 'react'
import type { AccountKind } from '../types'
import type { BrokerCash } from '../parsers/savingsManual'
import { formatDate } from '../utils/dates'
import { formatEUR, formatHolding, hiddenInput } from '../utils/formatters'
import { parseDecimalInput } from '../utils/input'
import { Field } from './ui/Form'
import { IconDisc, Row } from './ui/Row'
import { Sheet } from './ui/Sheet'
import { useCloseSheet } from './ui/sheetContext'

export type SetBrokerCash = (broker: AccountKind, balanceEUR: number) => void

/** What waits at a broker, one tap away from being brought up to date. */
export function BrokerCashRow({
  cash,
  title,
  setBrokerCash,
}: {
  cash: BrokerCash
  title: string
  setBrokerCash: SetBrokerCash
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Row
        lead={<IconDisc name="cash" color="var(--color-savings)" />}
        title={title}
        note={
          !cash.date
            ? 'Ajouter ton solde'
            : cash.stale
              ? 'À mettre à jour'
              : `Au ${formatDate(cash.date)}`
        }
        value={cash.balanceEUR == null ? undefined : formatEUR(cash.balanceEUR)}
        onClick={() => setOpen(true)}
        chevron
      />
      {open && (
        <Sheet title={`Espèces ${cash.label}`} onClose={() => setOpen(false)}>
          <CashForm cash={cash} setBrokerCash={setBrokerCash} />
        </Sheet>
      )}
    </>
  )
}

function CashForm({ cash, setBrokerCash }: { cash: BrokerCash; setBrokerCash: SetBrokerCash }) {
  const close = useCloseSheet()
  const [input, setInput] = useState('')
  const [unreadable, setUnreadable] = useState(false)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const value = parseDecimalInput(input)
        if (!(value >= 0)) return setUnreadable(true)
        setBrokerCash(cash.broker, value)
        close()
      }}
      className="space-y-4"
    >
      <Field
        label={`Solde en espèces chez ${cash.label} (€)`}
        hint="Le fichier des transactions ne le contient pas : recopie-le après un achat, une vente ou un virement."
      >
        <input
          inputMode="decimal"
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setUnreadable(false)
          }}
          placeholder={formatHolding(cash.balanceEUR ?? 0)}
          className={`field ${hiddenInput()}`}
        />
      </Field>
      <button type="submit" className="btn btn-primary w-full">
        Enregistrer
      </button>
      {unreadable && <p className="note note-bad">Écris un montant, par exemple 250,00.</p>}
    </form>
  )
}
