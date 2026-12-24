import type { Position } from '../../types'
import { classOf } from '../../utils/assetClass'
import { formatSignedEUR, formatSignedPercent } from '../../utils/formatters'
import type { DayMoves } from '../../utils/today'
import { toneOf } from '../../utils/tone'
import { Monogram, Row } from '../ui/Row'
import { Section } from '../ui/Section'

/** What moved the portfolio in the last session: three on a phone, five with room. */
export function DayCard({
  day,
  onSelect,
}: {
  day: DayMoves
  onSelect: (position: Position) => void
}) {
  return (
    <Section
      title={day.isToday ? "Aujourd'hui" : 'Dernière séance'}
      aside={
        <span className={`font-semibold ${toneOf(day.totalEUR)}`}>
          {formatSignedEUR(day.totalEUR)}
        </span>
      }
    >
      {day.moves.slice(0, 5).map(({ position, changeEUR, changePercent }, i) => (
        <div key={position.key} className={i > 2 ? 'hidden lg:block' : ''}>
          <Row
            lead={<Monogram name={position.name} kind={classOf(position.account)} />}
            title={position.name}
            value={<span className={toneOf(changeEUR)}>{formatSignedEUR(changeEUR)}</span>}
            valueNote={formatSignedPercent(changePercent)}
            onClick={() => onSelect(position)}
          />
        </div>
      ))}
    </Section>
  )
}
