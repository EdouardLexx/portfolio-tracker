import { formatSignedRoundEUR } from '../../utils/formatters'

const HEIGHT = 112
/** A month close to zero still shows it was there. */
const MIN = 3

/** The gain of each month, up or down from one line. A tap picks a month. */
export function MonthBars({
  months,
  picked,
  onPick,
}: {
  months: { id: string; label: string; name: string; value: number }[]
  picked: string
  onPick: (id: string) => void
}) {
  const up = Math.max(0, ...months.map((m) => m.value))
  const down = Math.max(0, ...months.map((m) => -m.value))
  const scale = up + down > 0 ? HEIGHT / (up + down) : 0
  const zero = up * scale

  return (
    <div role="group" aria-label="Gain mois par mois" className="flex gap-1 mt-5 -mx-1">
      {months.map((m) => {
        const size = Math.max(MIN, Math.abs(m.value) * scale)
        const on = m.id === picked
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={on}
            aria-label={`${m.name} : ${formatSignedRoundEUR(m.value)}`}
            title={`${m.name} : ${formatSignedRoundEUR(m.value)}`}
            onClick={() => onPick(m.id)}
            className="group flex-1 min-w-0 max-w-12"
          >
            <span className="block relative" style={{ height: HEIGHT + MIN }}>
              <span
                className={`absolute inset-x-[12%] rounded-md transition-[top,height,opacity] duration-400 ease-soft ${
                  m.value < 0 ? 'bg-loss' : 'bg-gain'
                } ${on ? '' : 'opacity-35 group-hover:opacity-60'}`}
                style={{ top: m.value < 0 ? zero : zero - size + (zero < size ? size - zero : 0), height: size }}
              />
            </span>
            <span
              className={`block text-center text-[0.8125rem] pt-1.5 pb-1 ${on ? 'font-semibold' : 'text-muted'}`}
            >
              {m.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
