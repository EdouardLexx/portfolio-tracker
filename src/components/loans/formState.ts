import type { Loan, LoanDeferral, LoanKind, LoanRepayment } from '../../types'
import { parseDecimalInput } from '../../utils/input'

export interface FormState {
  name: string
  kind: LoanKind
  lender: string
  principal: string
  rate: string
  duration: string
  startDate: string
  repayment: LoanRepayment
  deferral: LoanDeferral
  deferralMonths: string
  insurance: string
  fees: string
  bankPayment: string
}

export const EMPTY_FORM: FormState = {
  name: '',
  kind: 'student',
  lender: '',
  principal: '',
  rate: '',
  duration: '',
  startDate: '',
  repayment: 'amortizing',
  deferral: 'none',
  deferralMonths: '',
  insurance: '',
  fees: '',
  bankPayment: '',
}

export function toForm(loan: Loan): FormState {
  const text = (n: number) => String(n).replace('.', ',')
  return {
    name: loan.name,
    kind: loan.kind,
    lender: loan.lender,
    principal: text(loan.principalEUR),
    rate: text(loan.annualRatePercent),
    duration: String(loan.durationMonths),
    startDate: loan.startDate,
    repayment: loan.repayment,
    deferral: loan.deferral,
    deferralMonths: loan.deferral === 'none' ? '' : String(loan.deferralMonths),
    insurance: loan.insuranceMonthlyEUR ? text(loan.insuranceMonthlyEUR) : '',
    fees: loan.feesEUR ? text(loan.feesEUR) : '',
    bankPayment: loan.bankPaymentEUR != null ? text(loan.bankPaymentEUR) : '',
  }
}

/** Builds the loan, or explains the first field that stops it. */
export function fromForm(form: FormState, id: string): Loan | string {
  const principal = parseDecimalInput(form.principal)
  const rate = parseDecimalInput(form.rate)
  const duration = Number(form.duration)
  const hasDeferral = form.repayment === 'amortizing' && form.deferral !== 'none'
  const deferralMonths = hasDeferral ? Number(form.deferralMonths) : 0
  const insurance = form.insurance.trim() ? parseDecimalInput(form.insurance) : 0
  const fees = form.fees.trim() ? parseDecimalInput(form.fees) : 0
  const bankPayment = form.bankPayment.trim() ? parseDecimalInput(form.bankPayment) : null

  if (!form.name.trim()) return 'Donne un nom à ce prêt.'
  if (!(principal > 0)) return 'Indique le montant emprunté.'
  if (!Number.isFinite(rate) || rate < 0 || rate >= 30) {
    return 'Indique le taux nominal annuel, en pourcentage (0 pour un prêt à taux zéro).'
  }
  if (!Number.isInteger(duration) || duration < 1 || duration > 480) {
    return 'Indique la durée totale en mois (entre 1 et 480).'
  }
  if (!form.startDate) return 'Indique la date de déblocage des fonds.'
  if (hasDeferral && (!Number.isInteger(deferralMonths) || deferralMonths < 1)) {
    return 'Indique la durée du différé en mois.'
  }
  if (hasDeferral && deferralMonths >= duration) {
    return 'Le différé doit être plus court que la durée totale du prêt.'
  }
  if (!Number.isFinite(insurance) || insurance < 0) return 'Assurance : montant invalide.'
  if (!Number.isFinite(fees) || fees < 0) return 'Frais : montant invalide.'
  if (bankPayment != null && !(bankPayment > 0)) return 'Mensualité de la banque : montant invalide.'

  return {
    id,
    name: form.name.trim(),
    kind: form.kind,
    lender: form.lender.trim(),
    principalEUR: principal,
    annualRatePercent: rate,
    durationMonths: duration,
    startDate: form.startDate,
    repayment: form.repayment,
    deferral: hasDeferral ? form.deferral : 'none',
    deferralMonths,
    insuranceMonthlyEUR: insurance,
    feesEUR: fees,
    bankPaymentEUR: bankPayment,
  }
}
