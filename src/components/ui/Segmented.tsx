/** One choice among a few, all visible. Scrolls sideways when it must. */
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
  return (
    <div
      role="group"
      aria-label={label}
      className={`no-scrollbar flex gap-0.5 max-w-full overflow-x-auto rounded-lg bg-sunken p-1 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`flex-1 min-h-9 px-2 sm:px-3 rounded-md whitespace-nowrap text-[0.9375rem] ${
            o.id === value ? 'bg-surface font-semibold' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
