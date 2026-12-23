import { useState } from 'react'
import type { Transaction } from '../types'
import type { ImportOutcome } from '../hooks/usePortfolio'
import type { SavingsBalance } from '../parsers/savingsManual'
import { isOpeningBalance, savingsBalance } from '../parsers/savingsManual'
import { MovementForm } from '../components/entry/MovementForm'
import { BigEUR } from '../components/ui/BigEUR'
import { Field } from '../components/ui/Form'
import { LineList } from '../components/ui/LineList'
import { Fact, Facts, Section } from '../components/ui/Section'
import { toneOf } from '../utils/tone'
import { formatDate, localToday } from '../utils/dates'
import { formatEUR, formatHolding, formatNumber, formatSignedEUR, hiddenInput } from '../utils/formatters'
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
  setSavingsBalance: (balanceEUR: number) => void
  removeTransaction: (id: string) => void
}

export function SavingsPage({
  transactions,
  savings,
  savingsRate,
  addSavingsDeposit,
  addCashMovement,
  setSavingsBalance,
  removeTransaction,
}: SavingsPageProps) {
  const rows = transactions.filter((t) => t.account === 'savings')
  const interestRows = rows.filter((t) => t.interestEUR != null)
  // A statement carries its own interest lines; a hand-typed balance is only
  // needed when no statement has been imported.
  const fromStatement = interestRows.length > 0
  const { paidInEUR, interestEUR, balanceEUR } = savingsBalance(rows, savings)

  const moves = transactions.filter((t) => t.account === 'cash')
  const cash = moves.reduce((s, t) => s + t.amountEUR, 0)

  return (
    <>
      <div className="mb-10">
        <h1 className="text-lg text-muted mb-1.5">Épargne</h1>
        <p>
          <BigEUR value={balanceEUR + cash} />
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-x-12 gap-y-12 items-start">
        <div className="space-y-8 min-w-0">
          <Section title="Livret A">
            <Facts className="md:grid-cols-2!">
              <Fact
                label="Solde"
                value={formatEUR(balanceEUR)}
                note={
                  fromStatement
                    ? "d'après ton relevé"
                    : savings
                      ? `saisi le ${new Date(savings.updatedAt).toLocaleDateString('fr-FR')}`
                      : 'somme de tes versements'
                }
              />
              <Fact
                label="Intérêts reçus"
                value={formatSignedEUR(interestEUR)}
                tone={toneOf(interestEUR)}
                note={`sur ${formatEUR(paidInEUR)} versés`}
              />
              <Fact
                label="Taux en vigueur"
                value={savingsRate ? `${formatNumber(savingsRate.rate)} %` : '—'}
                note={
                  savingsRate
                    ? `depuis le ${formatDate(savingsRate.since)}, selon la Caisse des Dépôts`
                    : 'indisponible pour le moment'
                }
              />
            </Facts>
          </Section>

          {!fromStatement &&
            (rows.length === 0 ? (
              <OpeningForm addSavingsDeposit={addSavingsDeposit} />
            ) : (
              <BalanceForm balanceEUR={balanceEUR} setSavingsBalance={setSavingsBalance} />
            ))}

          <div>
            <h3 className="font-semibold mb-3">Ajouter un mouvement</h3>
            <MovementForm
              words={{ in: 'Versement', out: 'Retrait' }}
              onSubmit={(date, amount) => addSavingsDeposit(date, amount)}
            />
          </div>

          {rows.length > 0 && (
            <div>
              <h3 className="font-semibold mb-1">Mouvements</h3>
              {fromStatement && (
                <p className="text-muted mb-1">
                  Pour les mettre à jour, importe un relevé plus récent : les opérations déjà
                  connues seront ignorées.
                </p>
              )}
              <LineList
                onRemove={removeTransaction}
                lines={rows.map((tx) => {
                  // Interest rows carry their amount apart: `amountEUR` is 0.
                  const shown = tx.interestEUR ?? tx.amountEUR
                  return {
                    id: tx.id,
                    title: isOpeningBalance(tx)
                      ? 'Solde de départ'
                      : tx.interestEUR != null
                        ? 'Intérêts'
                        : tx.amountEUR >= 0
                          ? 'Versement'
                          : 'Retrait',
                    note: formatDate(tx.date),
                    value: (
                      <span className={tx.interestEUR != null ? 'text-gain' : ''}>
                        {formatSignedEUR(shown)}
                      </span>
                    ),
                    name: `le mouvement du ${formatDate(tx.date)}`,
                  }
                })}
              />
            </div>
          )}
        </div>

        <div className="space-y-8 min-w-0">
          <Section title="Cash">
            <Facts className="md:grid-cols-2!">
              <Fact label="Billets détenus" value={formatEUR(cash)} />
            </Facts>
          </Section>
          <div>
            <h3 className="font-semibold mb-3">Ajouter un mouvement</h3>
            <MovementForm words={{ in: 'Reçu', out: 'Dépensé' }} onSubmit={addCashMovement} />
          </div>
          {moves.length > 0 && (
            <div>
              <h3 className="font-semibold mb-1">Mouvements</h3>
              <LineList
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
        </div>
      </div>
    </>
  )
}

function OpeningForm({
  addSavingsDeposit,
}: Pick<SavingsPageProps, 'addSavingsDeposit'>) {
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
        setError(result.ok ? null : result.message)
      }}
    >
      <h3 className="font-semibold">Commencer par ton solde actuel</h3>
      <p className="text-muted mt-1 mb-3 max-w-prose">
        Il sert de point de départ : les intérêts se mesureront à partir de là. Tu peux aussi
        importer le relevé CSV de ton livret, avec le bouton Ajouter.
      </p>
      <div className="grid grid-cols-2 gap-3 max-w-md mb-4">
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
      <button type="submit" className="btn btn-primary">
        Enregistrer
      </button>
      {error && <p className="note note-bad mt-4">{error}</p>}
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
  const [input, setInput] = useState('')
  const [state, setState] = useState<'saved' | 'unreadable' | null>(null)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const value = parseDecimalInput(input)
        if (!(value >= 0)) return setState('unreadable')
        setSavingsBalance(value)
        setInput('')
        setState('saved')
      }}
    >
      <h3 className="font-semibold">Mettre à jour le solde</h3>
      <p className="text-muted mt-1 mb-3 max-w-prose">
        Recopie le solde affiché par ta banque : l'écart avec tes versements donne les intérêts.
      </p>
      <div className="flex gap-2 max-w-md">
        <input
          inputMode="decimal"
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setState(null)
          }}
          placeholder={formatHolding(balanceEUR)}
          aria-label="Solde affiché par ta banque, en euros"
          className={`field ${hiddenInput()}`}
        />
        <button type="submit" className="btn btn-primary">
          Enregistrer
        </button>
      </div>
      <p role="status" className="mt-2 empty:hidden">
        {state === 'saved' && <span className="text-gain">Solde enregistré.</span>}
        {state === 'unreadable' && (
          <span className="text-loss">
            Écris le solde affiché par ta banque, par exemple 5 100,00.
          </span>
        )}
      </p>
    </form>
  )
}
