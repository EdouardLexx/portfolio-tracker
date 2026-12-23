import type { ReactNode } from 'react'

const R = 42
const LENGTH = 2 * Math.PI * R

/** Progress as a ring that fills itself. */
export function Ring({ percent, label, children }: { percent: number; label: string; children?: ReactNode }) {
  const share = Math.max(0, Math.min(100, percent)) / 100
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      className="relative w-28 h-28 shrink-0"
    >
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--color-sunken)" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="10"
          strokeLinecap={share > 0 ? 'round' : 'butt'}
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - share)}
          className="transition-[stroke-dashoffset] duration-700 ease-soft"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold">
        {children}
      </span>
    </div>
  )
}
