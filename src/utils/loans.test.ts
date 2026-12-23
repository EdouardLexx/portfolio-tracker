import { expect, it } from 'vitest'
import type { Loan } from '../types'
import { buildLoanSchedule, debtOn } from './loans'

const loan = (over: Partial<Loan>): Loan => ({
  id: 'l',
  name: 'Prêt',
  kind: 'other',
  lender: '',
  principalEUR: 10_000,
  annualRatePercent: 5,
  durationMonths: 12,
  startDate: '2024-01-31',
  repayment: 'amortizing',
  deferral: 'none',
  deferralMonths: 0,
  insuranceMonthlyEUR: 0,
  feesEUR: 0,
  bankPaymentEUR: null,
  ...over,
})

it.each([
  [100_000, 3, 240, 554.6],
  [10_000, 5, 12, 856.07],
])('repays %i € at %i %% over %i months', (principalEUR, annualRatePercent, durationMonths, payment) => {
  const schedule = buildLoanSchedule(loan({ principalEUR, annualRatePercent, durationMonths }))
  expect(schedule[0].paymentEUR).toBe(payment)
  expect(schedule.at(-1)!.remainingEUR).toBe(0)
})

it('owes nothing before the funds arrive nor after the last payment', () => {
  const l = loan({})
  const schedule = buildLoanSchedule(l)
  expect(['2024-01-30', '2024-01-31', '2025-01-31'].map((d) => debtOn(l, schedule, d))).toEqual([0, 10_000, 0])
  expect(schedule[0].date).toBe('2024-02-29')
})
