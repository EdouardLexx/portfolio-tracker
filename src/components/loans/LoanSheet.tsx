import { useMemo, useState } from 'react'
import type { Loan } from '../../types'
import { formatDate } from '../../utils/dates'
import { formatEUR } from '../../utils/formatters'
import { buildLoanSchedule, loanStatus, type LoanInstallment, type LoanStatus } from '../../utils/loans'
import { Fact, Facts } from '../ui/Section'
import { Sheet } from '../ui/Sheet'
import { useCloseSheet } from '../ui/sheetContext'
import { SmoothChart } from '../ui/SmoothChart'
import { formatDay } from './format'

/** Everything about one loan: what is owed over time, its cost, every due date. */
export function LoanSheet({
  loan,
  today,
  onClose,
  onEdit,
  onRemove,
}: {
  loan: Loan
  today: string
  onClose: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const [cursor, setCursor] = useState<number | null>(null)
  const schedule = useMemo(() => buildLoanSchedule(loan), [loan])
  const status = useMemo(() => loanStatus(loan, schedule, today), [loan, schedule, today])
  const curve = useMemo(
    () => [{ date: loan.startDate, remainingEUR: loan.principalEUR }, ...schedule],
    [loan, schedule]
  )
  const lines = useMemo(
    () => [
      {
        id: 'owed',
        values: curve.map((p) => p.remainingEUR),
        color: 'var(--color-accent)',
        width: 3,
        fill: true,
      },
    ],
    [curve]
  )
  const phase = currentPhase(loan, schedule, status)
  const read = cursor != null ? curve[cursor] : null

  return (
    <Sheet title={loan.name} wide onClose={onClose}>
      <p className="text-muted">{read ? formatDay(read.date) : 'Reste à rembourser'}</p>
      <p className="text-4xl font-semibold tracking-[-0.04em]">
        {formatEUR(read ? read.remainingEUR : status.remainingEUR)}
      </p>
      <div className="-mx-5 sm:-mx-7 mt-3 mb-5">
        <SmoothChart
          label="Reste à rembourser au fil du temps"
          lines={lines}
          height={170}
          fromZero
          cursor={cursor}
          onCursor={setCursor}
          describe={(i) => `${formatDay(curve[i].date)} : ${formatEUR(curve[i].remainingEUR)}`}
          bleed
        />
      </div>

      {phase && <p className="note mb-5">{phase}</p>}
      <Facts>
        <Fact
          label="Déjà remboursé"
          value={formatEUR(status.principalRepaidEUR)}
          note={`et ${formatEUR(status.interestPaidEUR)} d’intérêts`}
        />
        <Fact
          label={loan.repayment === 'bullet' ? 'Intérêts mensuels' : 'Mensualité'}
          value={formatEUR(status.regularPaymentEUR)}
          note={
            loan.insuranceMonthlyEUR > 0
              ? `et ${formatEUR(loan.insuranceMonthlyEUR)} d’assurance`
              : 'hors assurance'
          }
        />
        <Fact
          label="Échéances restantes"
          value={status.leftCount}
          note={`${status.leftCount ? 'dernière' : 'terminé'} le ${formatDay(status.endDate)}`}
        />
        <Fact
          label="Coût total du crédit"
          value={formatEUR(status.totalCostEUR)}
          note={`dont ${formatEUR(status.totalInterestEUR)} d’intérêts, ${formatEUR(status.totalInsuranceEUR)} d’assurance, ${formatEUR(loan.feesEUR)} de frais`}
        />
      </Facts>
      <Actions onEdit={onEdit} onRemove={onRemove} />
      <Schedule schedule={schedule} today={today} />
    </Sheet>
  )
}

function Actions({ onEdit, onRemove }: { onEdit: () => void; onRemove: () => void }) {
  const close = useCloseSheet()
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="flex gap-2 mt-6">
      {confirming ? (
        <>
          <button
            onClick={() => {
              onRemove()
              close()
            }}
            className="btn btn-danger flex-1"
          >
            Oui, supprimer ce prêt
          </button>
          <button onClick={() => setConfirming(false)} className="btn">
            Annuler
          </button>
        </>
      ) : (
        <>
          <button onClick={onEdit} className="btn flex-1">
            Modifier
          </button>
          <button onClick={() => setConfirming(true)} className="btn btn-danger flex-1">
            Supprimer
          </button>
        </>
      )}
    </div>
  )
}

function currentPhase(
  loan: Loan,
  schedule: LoanInstallment[],
  status: LoanStatus
): string | null {
  if (!status.started) return `Fonds débloqués le ${formatDay(loan.startDate)}.`
  if (status.next?.phase !== 'deferral') return null
  const deferralEnd = schedule.filter((s) => s.phase === 'deferral').pop()?.date
  const until = deferralEnd ? ` jusqu’au ${formatDay(deferralEnd)}` : ''
  return loan.deferral === 'total'
    ? `En différé total${until} : rien à payer, les intérêts s’ajoutent au capital.`
    : `En différé partiel${until} : seuls les intérêts sont payés.`
}

function Schedule({ schedule, today }: { schedule: LoanInstallment[]; today: string }) {
  const cell = 'num'
  return (
    <>
      <h3 className="card-title mt-7 mb-2">Échéancier</h3>
      <div className="overflow-x-auto">
        <table className="data">
          <thead>
            <tr>
              <th>N°</th>
              <th>Date</th>
              <th className={cell}>Échéance</th>
              <th className={cell}>Intérêts</th>
              <th className={cell}>Capital</th>
              <th className={cell}>Assurance</th>
              <th className={cell}>Restant dû</th>
            </tr>
          </thead>
          <tbody>
            {schedule.map((s) => (
              <tr
                key={s.index}
                className={
                  s.date <= today
                    ? 'text-muted'
                    : 'text-ink'
                }
              >
                <td>{s.index}</td>
                <td className="whitespace-nowrap">
                  {formatDate(s.date)}
                  {s.phase === 'deferral' && (
                    <span className="ml-2 text-[0.9375rem] text-ink">différé</span>
                  )}
                </td>
                <td className={cell}>{formatEUR(s.paymentEUR)}</td>
                <td className={cell}>
                  {formatEUR(s.interestEUR)}
                  {s.capitalizedEUR > 0 && ' *'}
                </td>
                <td className={cell}>{formatEUR(s.principalEUR)}</td>
                <td className={cell}>{formatEUR(s.insuranceEUR)}</td>
                <td className={cell}>{formatEUR(s.remainingEUR)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {schedule.some((s) => s.capitalizedEUR > 0) && (
        <p className="text-[0.9375rem] text-muted mt-2">
          * intérêts non payés, ajoutés au capital pendant le différé total.
        </p>
      )}
    </>
  )
}
