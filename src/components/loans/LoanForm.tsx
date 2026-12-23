import { useMemo, useState } from 'react'
import type { LoanDeferral, LoanKind, LoanRepayment } from '../../types'
import { LOAN_KINDS } from '../../types'
import { localToday } from '../../utils/dates'
import { formatEUR, hiddenInput } from '../../utils/formatters'
import { buildLoanSchedule, effectiveDeferral, loanStatus, paymentMismatch } from '../../utils/loans'
import { Field } from '../ui/Form'
import { formatMonths } from './format'
import { EMPTY_FORM, fromForm, type FormState } from './formState'

export function LoanForm({
  initial,
  editing,
  onSubmit,
}: {
  initial: FormState
  editing: boolean
  onSubmit: (form: FormState) => string | null
}) {
  const [form, setForm] = useState<FormState>(initial)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  // Live preview, so a wrong rate or duration shows before saving.
  const preview = useMemo(() => {
    const loan = fromForm(form, 'preview')
    if (typeof loan === 'string') return null
    const schedule = buildLoanSchedule(loan)
    const status = loanStatus(loan, schedule, localToday())
    return { loan, status, mismatch: paymentMismatch(loan, status) }
  }, [form])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const failure = onSubmit(form)
    setError(failure)
    if (!failure && !editing) setForm(EMPTY_FORM)
  }

  const amortizing = form.repayment === 'amortizing'
  const [hasOptions] = useState(
    () => initial.deferral !== 'none' || !!(initial.insurance || initial.fees || initial.bankPayment)
  )

  return (
    <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4">
      <Field label="Nom">
        <input
          className="field"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="ex. Prêt étudiant"
        />
      </Field>
      <Field label="Type">
        <select
          className="field"
          value={form.kind}
          onChange={(e) => set('kind', e.target.value as LoanKind)}
        >
          {LOAN_KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Organisme prêteur" hint="facultatif">
        <input
          className="field"
          value={form.lender}
          onChange={(e) => set('lender', e.target.value)}
        />
      </Field>
      <Field label="Date de déblocage des fonds" hint="le jour où l'argent a été reçu">
        <input
          type="date"
          className="field"
          value={form.startDate}
          onChange={(e) => set('startDate', e.target.value)}
        />
      </Field>

      <Field label="Montant emprunté (€)">
        <input
          inputMode="decimal"
          className={`field ${hiddenInput()}`}
          value={form.principal}
          onChange={(e) => set('principal', e.target.value)}
        />
      </Field>
      <Field label="Taux nominal annuel (%)" hint="hors assurance, pas le TAEG">
        <input
          inputMode="decimal"
          className="field"
          value={form.rate}
          onChange={(e) => set('rate', e.target.value)}
        />
      </Field>
      <Field
        label="Durée totale (mois)"
        hint={
          Number(form.duration) > 0
            ? `${formatMonths(Number(form.duration))}, différé compris`
            : 'différé compris'
        }
      >
        <input
          inputMode="numeric"
          className="field"
          value={form.duration}
          onChange={(e) => set('duration', e.target.value)}
        />
      </Field>
      <Field label="Remboursement">
        <select
          className="field"
          value={form.repayment}
          onChange={(e) => set('repayment', e.target.value as LoanRepayment)}
        >
          <option value="amortizing">Échéances constantes</option>
          <option value="bullet">In fine (capital à la fin)</option>
        </select>
      </Field>

      <details open={hasOptions} className="sm:col-span-2">
        <summary className="link list-none w-fit min-h-11 flex items-center">
          Différé, assurance et frais
        </summary>
        <div className="grid sm:grid-cols-2 gap-4 mt-2">
      {amortizing && (
        <>
          <Field label="Type de différé">
            <select
              className="field"
              value={form.deferral}
              onChange={(e) => set('deferral', e.target.value as LoanDeferral)}
            >
              <option value="none">Aucun</option>
              <option value="partial">Partiel : intérêts seuls</option>
              <option value="total">Total : rien à payer</option>
            </select>
          </Field>
          {form.deferral !== 'none' && (
            <Field
              label="Durée du différé (mois)"
              hint={
                form.deferral === 'total'
                  ? 'les intérêts s’ajoutent au capital'
                  : 'seuls les intérêts sont payés'
              }
            >
              <input
                inputMode="numeric"
                className="field"
                value={form.deferralMonths}
                onChange={(e) => set('deferralMonths', e.target.value)}
              />
            </Field>
          )}
        </>
      )}

      <Field label="Assurance emprunteur (€/mois)" hint="facultatif">
        <input
          inputMode="decimal"
          className={`field ${hiddenInput()}`}
          value={form.insurance}
          onChange={(e) => set('insurance', e.target.value)}
        />
      </Field>
      <Field label="Frais de dossier et garantie (€)" hint="facultatif, payés une fois">
        <input
          inputMode="decimal"
          className={`field ${hiddenInput()}`}
          value={form.fees}
          onChange={(e) => set('fees', e.target.value)}
        />
      </Field>
      <Field
        label="Mensualité selon la banque (€)"
        hint="facultatif, hors assurance : sert à vérifier la saisie"
      >
        <input
          inputMode="decimal"
          className={`field ${hiddenInput()}`}
          value={form.bankPayment}
          onChange={(e) => set('bankPayment', e.target.value)}
        />
      </Field>
        </div>
      </details>

      <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          className="btn btn-primary w-full sm:w-auto"
        >
          {editing ? 'Enregistrer les modifications' : 'Ajouter l’emprunt'}
        </button>
        {preview && (
          <span className="text-muted">
            {preview.loan.repayment === 'bullet' ? 'Intérêts mensuels' : 'Mensualité calculée'}
            {effectiveDeferral(preview.loan) > 0 ? ' après le différé' : ''} :{' '}
            <strong className="text-ink">
              {formatEUR(preview.status.regularPaymentEUR)}
            </strong>
            {preview.loan.insuranceMonthlyEUR > 0 &&
              ` + ${formatEUR(preview.loan.insuranceMonthlyEUR)} d’assurance`}
          </span>
        )}
      </div>

      {preview?.mismatch != null && (
        <p className="sm:col-span-2 note note-warn">
          Le calcul donne {formatEUR(preview.status.regularPaymentEUR)}, ta banque indique{' '}
          {formatEUR(preview.loan.bankPaymentEUR ?? 0)}. Vérifie le taux, la durée et le
          différé ; la mensualité de la banque doit être saisie hors assurance.
        </p>
      )}
      {error && (
        <p className="sm:col-span-2 note note-bad">
          {error}
        </p>
      )}
    </form>
  )
}
