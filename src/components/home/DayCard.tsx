import type { Position } from '../../types'
import type { DayMoves } from '../../utils/today'
import { formatSignedEUR, formatSignedPercent } from '../../utils/formatters'
import { Section } from '../ui/Section'
import { toneOf } from '../../utils/tone'

const SHOWN = 5

/** What moved the portfolio in the last session, line by line. */
export function DayCard({
  day,
  onSelect,
}: {
  day: DayMoves
  onSelect: (position: Position) => void
}) {
  const largest = Math.abs(day.moves[0]?.changeEUR ?? 0) || 1
  return (
    <Section title={day.isToday ? "Aujourd'hui" : 'À la dernière séance'}>
      <ul className="-my-1">
        {day.moves.slice(0, SHOWN).map(({ position, changeEUR, changePercent }) => (
          <li key={position.key}>
            <button
              onClick={() => onSelect(position)}
              className="group w-full grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2 text-left"
            >
              <span className="font-medium truncate group-hover:underline underline-offset-4">
                {position.name}
              </span>
              <span className={`text-right font-medium whitespace-nowrap ${toneOf(changeEUR)}`}>
                {formatSignedEUR(changeEUR)}
              </span>
              <span className="flex items-center" aria-hidden>
                <span
                  className="h-1 rounded-full"
                  style={{
                    width: `${Math.max(2, (Math.abs(changeEUR) / largest) * 100)}%`,
                    backgroundColor: changeEUR >= 0 ? 'var(--color-gain)' : 'var(--color-loss)',
                  }}
                />
              </span>
              <span className="text-right text-[0.9375rem] text-muted whitespace-nowrap">
                {formatSignedPercent(changePercent)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  )
}
