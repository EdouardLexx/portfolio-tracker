import { useThumb } from '../../hooks/useThumb'

/** One choice among a few. The thumb slides to the one picked. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
}: {
  /** What is being chosen, for screen readers. */
  label: string
  options: { id: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  const { bar, thumb } = useThumb<HTMLDivElement>('[aria-pressed="true"]', value)

  return (
    <div
      ref={bar}
      role="group"
      aria-label={label}
      className={`no-scrollbar relative flex max-w-full overflow-x-auto rounded-full bg-sunken p-1 ${className}`}
    >
      {thumb && (
        <span
          aria-hidden
          className="absolute inset-y-1 left-0 rounded-full bg-thumb shadow-[0_1px_4px_rgb(10_12_18/0.12)] transition-[transform,width] duration-400 ease-soft"
          style={thumb}
        />
      )}
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`relative flex-1 min-h-9 px-2 sm:px-2.5 rounded-full whitespace-nowrap text-[0.9375rem] font-medium transition-colors duration-200 ${
            o.id === value ? 'text-ink' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
