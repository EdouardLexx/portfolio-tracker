import type { Transaction } from '../types'
import { OPENING_SOURCE } from '../types'
import { costOf } from './cost'

const MS_PER_YEAR = 1000 * 60 * 60 * 24 * 365.25

export interface CashFlow {
  date: string
  /** Positive when put in, negative when taken out. */
  amount: number
}

export function yearsSince(date: string, now = Date.now()): number {
  return (now - new Date(date).getTime()) / MS_PER_YEAR
}

export interface WealthStats {
  years: number
  firstDate: string
  contributedTotal: number
  currentValue: number
  gain: number
  /**
   * Yearly pace, null under a year of history: a month carried over twelve
   * turns one deposit into a fortune.
   */
  pace: {
    contributedPerYear: number
    /** Money-weighted annual return (IRR), null when it cannot be solved. */
    annualReturn: number | null
    growthPerYear: number
  } | null
}

/**
 * Money-weighted return over the real cash-flow history. A simple
 * value/cost ratio would overstate it: money added last month has not had
 * the same time to work as money added two years ago.
 */
export function annualisedReturn(
  flows: CashFlow[],
  currentValue: number,
  now = Date.now()
): number | null {
  if (!flows.length || currentValue < 0) return null

  const terms = flows.map((f) => ({ amount: f.amount, years: yearsSince(f.date, now) }))
  if (terms.every((t) => t.years <= 0)) return null

  // Future value of every contribution at rate r, compared to what is held.
  const gap = (r: number) =>
    terms.reduce((s, t) => s + t.amount * Math.pow(1 + r, t.years), 0) - currentValue

  let lo = -0.99
  let hi = 10
  if (gap(lo) * gap(hi) > 0) return null

  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    if (gap(mid) > 0) hi = mid
    else lo = mid
  }
  const r = (lo + hi) / 2
  return Number.isFinite(r) ? r : null
}

/** Yearly return in percent, or null when held for less than a year. */
export function annualPercentOf(flows: CashFlow[], currentValue: number): number | null {
  const first = flows.map((f) => f.date).sort()[0]
  if (!first || yearsSince(first) < 1) return null
  const rate = annualisedReturn(flows, currentValue)
  return rate == null ? null : rate * 100
}

export function wealthStats(
  transactions: Transaction[],
  currentValue: number
): WealthStats | null {
  const flows = transactions
    .map((t) => ({ date: t.date, amount: costOf(t) }))
    .filter((f) => f.amount !== 0)
  if (!flows.length) return null

  const firstDate = flows.map((f) => f.date).sort()[0]
  const years = yearsSince(firstDate)
  const contributedTotal = flows.reduce((s, f) => s + f.amount, 0)
  // A starting balance was saved before the history begins: it is wealth, not
  // the pace at which it grows.
  const openingEUR = transactions
    .filter((t) => t.source === OPENING_SOURCE)
    .reduce((s, t) => s + t.amountEUR, 0)

  return {
    years,
    firstDate,
    contributedTotal,
    currentValue,
    gain: currentValue - contributedTotal,
    pace:
      years < 1
        ? null
        : {
            contributedPerYear: (contributedTotal - openingEUR) / years,
            annualReturn: annualisedReturn(flows, currentValue),
            growthPerYear: (currentValue - openingEUR) / years,
          },
  }
}

export interface ProjectionPoint {
  year: number
  label: string
  central: number
  low: number
  high: number
  /** Contributions only, to show what comes from saving vs from returns. */
  contributed: number
}

/**
 * Compounds the current wealth forward while adding the usual yearly
 * contribution. The band is the same model at ±`spread` of return, so the
 * width shows how much the outcome hangs on an assumption nobody controls.
 */
export function project(
  currentValue: number,
  contributionPerYear: number,
  annualReturn: number,
  horizonYears = 10,
  spread = 0.02
): ProjectionPoint[] {
  const startYear = new Date().getFullYear()

  const at = (rate: number, year: number) => {
    const growth = Math.pow(1 + rate, year)
    const contributions =
      Math.abs(rate) < 1e-6
        ? contributionPerYear * year
        : contributionPerYear * ((growth - 1) / rate)
    return currentValue * growth + contributions
  }

  return Array.from({ length: horizonYears + 1 }, (_, year) => ({
    year,
    label: String(startYear + year),
    central: Math.round(at(annualReturn, year)),
    low: Math.round(at(Math.max(annualReturn - spread, -0.5), year)),
    high: Math.round(at(annualReturn + spread, year)),
    contributed: Math.round(currentValue + contributionPerYear * year),
  }))
}
