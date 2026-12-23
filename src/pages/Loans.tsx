import { useMemo, useState } from 'react'
import type { Loan } from '../types'
import { EMPTY_FORM, fromForm, toForm, type FormState } from '../components/loans/formState'
import { LoanForm } from '../components/loans/LoanForm'
import { LoanSheet } from '../components/loans/LoanSheet'
import { formatDay } from '../components/loans/format'
import { Hero } from '../components/ui/Hero'
import { Icon } from '../components/ui/Icon'
import { Ring } from '../components/ui/Ring'
import { Section } from '../components/ui/Section'
import { Sheet } from '../components/ui/Sheet'
import { localToday } from '../utils/dates'
import { formatEUR, formatNumber } from '../utils/formatters'
import { buildLoanSchedule, loanStatus, paymentMismatch } from '../utils/loans'

interface LoansPageProps {
  loans: Loan[]
  saveLoan: (loan: Loan) => boolean
  removeLoan: (id: string) => void
}

type Panel = { kind: 'form' | 'detail'; id: string | null }

export function LoansPage({ loans, saveLoan, removeLoan }: LoansPageProps) {
  const today = localToday()
  const [panel, setPanel] = useState<Panel | null>(null)
  const chosen = loans.find((l) => l.id === panel?.id) ?? null

  const cards = useMemo(
    () => loans.map((loan) => ({ loan, status: loanStatus(loan, buildLoanSchedule(loan), today) })),
    [loans, today]
  )
  const remaining = cards.reduce((s, c) => s + (c.status.started ? c.status.remainingEUR : 0), 0)
  const monthly = cards.reduce(
    (s, { status: { next } }) => s + (next ? next.paymentEUR + next.insuranceEUR : 0),
    0
  )

  function submit(form: FormState): string | null {
    const loan = fromForm(form, chosen?.id ?? crypto.randomUUID())
    if (typeof loan === 'string') return loan
    if (!saveLoan(loan)) {
      return 'Enregistrement impossible : le stockage du navigateur est plein ou bloqué.'
    }
    setPanel(null)
    return null
  }

  if (!loans.length) {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight px-1 pt-1">Emprunts</h1>
        <p className="text-muted px-1 mt-1.5 mb-5 max-w-prose">
          Recopie les conditions de ton offre de prêt : le reste à rembourser, l’échéancier et le
          coût se calculent tout seuls. Les prêts immobiliers ne sont pas encore gérés.
        </p>
        <Section className="max-w-2xl">
          <LoanForm initial={EMPTY_FORM} editing={false} onSubmit={submit} />
        </Section>
      </>
    )
  }

  return (
    <>
      <div className="px-1 pt-1 mb-5 flex flex-wrap items-end justify-between gap-4">
        <Hero label="Reste à rembourser" value={remaining}>
          <span className="text-muted">{formatEUR(monthly)} aux prochaines échéances</span>
        </Hero>
        <button
          onClick={() => setPanel({ kind: 'form', id: null })}
          className="btn w-full sm:w-auto bg-surface!"
        >
          <Icon name="add" className="w-4.5 h-4.5" />
          Ajouter un emprunt
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 lg:gap-5 items-start">
        {cards.map(({ loan, status }) => {
          const owed = status.principalRepaidEUR + status.remainingEUR
          const percent = owed > 0 ? (status.principalRepaidEUR / owed) * 100 : 0
          const mismatch = paymentMismatch(loan, status)
          return (
            <section key={loan.id} className="card">
              <button
                onClick={() => setPanel({ kind: 'detail', id: loan.id })}
                className="w-full flex items-center gap-5 text-left"
              >
                <Ring percent={percent} label="Part remboursée">
                  {formatNumber(percent, 0)} %
                </Ring>
                <span className="flex-1 min-w-0">
                  <span className="block card-title truncate">{loan.name}</span>
                  <span className="block text-2xl font-semibold tracking-tight mt-1">
                    {formatEUR(status.remainingEUR)}
                  </span>
                  <span className="block text-[0.9375rem] text-muted">
                    {status.next
                      ? `${formatEUR(status.next.paymentEUR + status.next.insuranceEUR)} le ${formatDay(status.next.date)}`
                      : 'Prêt remboursé'}
                  </span>
                </span>
                <Icon name="chevron" className="w-4 h-4 text-muted opacity-70" />
              </button>
              {mismatch != null && (
                <p className="note note-warn mt-4">
                  La mensualité calculée ({formatEUR(status.regularPaymentEUR)}) ne correspond pas à
                  celle de ta banque ({formatEUR(loan.bankPaymentEUR ?? 0)}). Vérifie le taux, la
                  durée et le différé.
                </p>
              )}
            </section>
          )
        })}
      </div>

      {panel?.kind === 'detail' && chosen && (
        <LoanSheet
          key={chosen.id}
          loan={chosen}
          today={today}
          onClose={() => setPanel(null)}
          onEdit={() => setPanel({ kind: 'form', id: chosen.id })}
          onRemove={() => removeLoan(chosen.id)}
        />
      )}
      {panel?.kind === 'form' && (
        <Sheet
          key="form"
          title={chosen ? `Modifier « ${chosen.name} »` : 'Ajouter un emprunt'}
          wide
          onClose={() => setPanel(null)}
        >
          <LoanForm
            initial={chosen ? toForm(chosen) : EMPTY_FORM}
            editing={chosen != null}
            onSubmit={submit}
          />
        </Sheet>
      )}
    </>
  )
}
