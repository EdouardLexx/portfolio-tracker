import { useState } from 'react'
import type { Transaction } from '../types'
import type { ImportOutcome } from '../hooks/usePortfolio'
import type { SavingsBalance } from '../parsers/savingsManual'
import { brokerCash, isOpeningBalance, savingsBalance } from '../parsers/savingsManual'
import { BROKER_KINDS, CASH_SYMBOL } from '../types'
import { BrokerCashRow, type SetBrokerCash } from '../components/BrokerCashSheet'
import { MovementForm } from '../components/entry/MovementForm'
import { Field } from '../components/ui/Form'
import { Hero, Pill } from '../components/ui/Hero'
import { Icon } from '../components/ui/Icon'
import { LineList } from '../components/ui/LineList'
import { IconDisc } from '../components/ui/Row'
import { Sheet } from '../components/ui/Sheet'
import { useCloseSheet } from '../components/ui/sheetContext'
import { formatDate, localToday } from '../utils/dates'
import {
  formatEUR,
  formatHolding,
  formatNumber,
  formatSignedEUR,
  hiddenInput,
} from '../utils/formatters'
import { parseDecimalInput } from '../utils/input'

interface SavingsPageProps {
  transactions: Transaction[]
  savings: SavingsBalance | null
  savingsRate: { rate: number; since: string } | null
  addSavingsDeposit: (
    date: string,
    amountEUR: number,
    kind?: 'deposit' | 'opening'
  ) => ImportOutcome
  addCashMovement: (date: string, amountEUR: number) => ImportOutcome
  setBrokerCash: SetBrokerCash
  setSavingsBalance: (balanceEUR: number) => void
  removeTransaction: (id: string) => void
}

type Panel = 'savings-in' | 'savings-out' | 'balance' | 'opening' | 'cash-in' | 'cash-out'

export function SavingsPage({
  transactions,
  savings,
  savingsRate,
  addSavingsDeposit,
  addCashMovement,
  setBrokerCash,
  setSavingsBalance,
  removeTransaction,
}: SavingsPageProps) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const rows = transactions.filter((t) => t.account === 'savings')
  // A statement carries its own interest lines; a hand-typed balance is only
  // needed when no statement has been imported.
  const fromStatement = rows.some((t) => t.interestEUR != null)
  const { interestEUR, balanceEUR } = savingsBalance(rows, savings)
  const moves = transactions.filter((t) => t.symbol === CASH_SYMBOL)
  const cash = moves.reduce((s, t) => s + t.amountEUR, 0)
  const brokers = BROKER_KINDS.map((kind) => brokerCash(transactions, kind)).filter(
    (b) => b.balanceEUR != null
  )
  const waiting = brokers.reduce((s, b) => s + (b.balanceEUR ?? 0), 0)
  const close = () => setPanel(null)

  const action = (id: Panel, label: string, icon: 'add' | 'minus' | 'refresh') => (
    <button onClick={() => setPanel(id)} className="btn btn-small min-h-11! flex-1">
      <Icon name={icon} className="w-4.5 h-4.5" />
      {label}
    </button>
  )

  return (
    <>
      <div className="px-1 pt-1 mb-5">
        <Hero label="Épargne" value={balanceEUR + cash + waiting}>
          {Math.abs(interestEUR) >= 0.005 && (
            <>
              <Pill tone={interestEUR}>{formatSignedEUR(interestEUR)}</Pill>
              <span className="text-[0.9375rem] text-muted">d'intérêts</span>
            </>
          )}
        </Hero>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 lg:gap-5 items-start">
        <section className="card">
          <div className="flex items-center gap-3.5">
            <IconDisc name="savings" color="var(--color-savings)" />
            <div className="flex-1 min-w-0">
              <h2 className="card-title">Livret A</h2>
              <p className="text-[0.9375rem] text-muted truncate">
                {savingsRate ? `${formatNumber(savingsRate.rate)} % par an` : 'Taux indisponible'}
              </p>
            </div>
            <p className="text-xl font-semibold whitespace-nowrap">{formatEUR(balanceEUR)}</p>
          </div>
          {rows.length === 0 ? (
            <div className="mt-4">
              <p className="text-muted mb-3">
                Commence par ton solde actuel, ou importe le relevé de ton livret avec le bouton
                Ajouter.
              </p>
              <button onClick={() => setPanel('opening')} className="btn btn-primary w-full">
                Indiquer mon solde
              </button>
            </div>
          ) : (
            <>
              <div className="flex gap-2 mt-4 mb-5">
                {action('savings-in', 'Verser', 'add')}
                {action('savings-out', 'Retirer', 'minus')}
                {!fromStatement && action('balance', 'Solde', 'refresh')}
              </div>
              <LineList
                title="Mouvements"
                onRemove={removeTransaction}
                lines={rows.map((tx) => ({
                  id: tx.id,
                  title: isOpeningBalance(tx)
                    ? 'Solde de départ'
                    : tx.interestEUR != null
                      ? 'Intérêts'
                      : tx.amountEUR >= 0
                        ? 'Versement'
                        : 'Retrait',
                  note: formatDate(tx.date),
                  // Interest rows carry their amount apart: `amountEUR` is 0.
                  value: (
                    <span className={tx.interestEUR != null ? 'text-gain' : ''}>
                      {formatSignedEUR(tx.interestEUR ?? tx.amountEUR)}
                    </span>
                  ),
                  name: `le mouvement du ${formatDate(tx.date)}`,
                }))}
              />
            </>
          )}
        </section>

        <section className="card">
          <div className="flex items-center gap-3.5">
            <IconDisc name="cash" color="var(--color-savings)" />
            <div className="flex-1 min-w-0">
              <h2 className="card-title">Cash</h2>
              <p className="text-[0.9375rem] text-muted">Billets</p>
            </div>
            <p className="text-xl font-semibold whitespace-nowrap">{formatEUR(cash)}</p>
          </div>
          <div className="flex gap-2 mt-4">
            {action('cash-in', 'Reçu', 'add')}
            {action('cash-out', 'Dépensé', 'minus')}
          </div>
          {moves.length > 0 && (
            <div className="mt-5">
              <LineList
                title="Mouvements"
                onRemove={removeTransaction}
                lines={moves.map((tx) => ({
                  id: tx.id,
                  title: tx.amountEUR >= 0 ? 'Reçu' : 'Dépensé',
                  note: formatDate(tx.date),
                  value: formatSignedEUR(tx.amountEUR),
                  name: `le mouvement du ${formatDate(tx.date)}`,
                }))}
              />
            </div>
          )}
        </section>

        {brokers.length > 0 && (
          <section className="card">
            <h2 className="card-title mb-1">Espèces chez tes courtiers</h2>
            {brokers.map((b) => (
              <BrokerCashRow key={b.broker} title={b.label} cash={b} setBrokerCash={setBrokerCash} />
            ))}
          </section>
        )}
      </div>

      {(panel === 'savings-in' || panel === 'savings-out') && (
        <Sheet title="Livret A" onClose={close}>
          <MovementForm
            words={{ in: 'Versement', out: 'Retrait' }}
            start={panel === 'savings-in' ? 'in' : 'out'}
            onSubmit={(date, amount) => addSavingsDeposit(date, amount)}
          />
        </Sheet>
      )}
      {(panel === 'cash-in' || panel === 'cash-out') && (
        <Sheet title="Cash" onClose={close}>
          <MovementForm
            words={{ in: 'Reçu', out: 'Dépensé' }}
            start={panel === 'cash-in' ? 'in' : 'out'}
            onSubmit={addCashMovement}
          />
        </Sheet>
      )}
      {panel === 'balance' && (
        <Sheet title="Solde du Livret A" onClose={close}>
          <BalanceForm balanceEUR={balanceEUR} setSavingsBalance={setSavingsBalance} />
        </Sheet>
      )}
      {panel === 'opening' && (
        <Sheet title="Ton solde actuel" onClose={close}>
          <OpeningForm addSavingsDeposit={addSavingsDeposit} />
        </Sheet>
      )}
    </>
  )
}

function OpeningForm({ addSavingsDeposit }: Pick<SavingsPageProps, 'addSavingsDeposit'>) {
  const close = useCloseSheet()
  const [date, setDate] = useState(localToday())
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const value = parseDecimalInput(amount)
        if (!(value > 0)) return setError('Indique le solde actuel de ton livret.')
        const result = addSavingsDeposit(date, value, 'opening')
        if (!result.ok) return setError(result.message)
        close()
      }}
      className="space-y-4"
    >
      <p className="text-muted">Il sert de départ : les intérêts se mesureront à partir de là.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Solde (€)">
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="5 000"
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
        Enregistrer
      </button>
      {error && <p className="note note-bad">{error}</p>}
    </form>
  )
}

function BalanceForm({
  balanceEUR,
  setSavingsBalance,
}: {
  balanceEUR: number
  setSavingsBalance: (balanceEUR: number) => void
}) {
  const close = useCloseSheet()
  const [input, setInput] = useState('')
  const [unreadable, setUnreadable] = useState(false)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const value = parseDecimalInput(input)
        if (!(value >= 0)) return setUnreadable(true)
        setSavingsBalance(value)
        close()
      }}
      className="space-y-4"
    >
      <Field
        label="Solde affiché par ta banque (€)"
        hint="L'écart avec tes versements donne les intérêts."
      >
        <input
          inputMode="decimal"
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setUnreadable(false)
          }}
          placeholder={formatHolding(balanceEUR)}
          className={`field ${hiddenInput()}`}
        />
      </Field>
      <button type="submit" className="btn btn-primary w-full">
        Enregistrer
      </button>
      {unreadable && <p className="note note-bad">Écris un montant, par exemple 5 100,00.</p>}
    </form>
  )
}
