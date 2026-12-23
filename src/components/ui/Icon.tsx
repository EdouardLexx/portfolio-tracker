/** Line icons on a 24 grid, drawn for the app: no icon font, no package. */
const PATHS = {
  wealth: 'M3 18.500c4 0 6-2 9-3s6-1.500 9-1.500M3 13c4 0 6-3 9-5s6-3.500 9-3.500M3 21h18',
  investments: 'M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z',
  savings: 'M4 10l8-6 8 6M6 10v8M10 10v8M14 10v8M18 10v8M4 20.500h16',
  gold: 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500a4.500 4.500 0 100 9 4.500 4.500 0 000-9z',
  crypto: 'M12 3l7.500 4.500v9L12 21l-7.500-4.500v-9zM12 3v18M4.500 7.500L12 12l7.500-4.500',
  loans: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  data: 'M4 7l2-3h12l2 3v13H4zM4 7h16M9 12h6',
  more: 'M4 7h16M4 12h16M4 17h16',
  add: 'M12 5v14M5 12h14',
  search: 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM15.500 15.500L20 20',
  close: 'M6 6l12 12M18 6L6 18',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  eyeOff: 'M4 4l16 16M9.500 5.900A9 9 0 0112 5.500c6 0 9.500 6.500 9.500 6.500a16 16 0 01-3 3.700M6.200 7.500A15.500 15.500 0 002.500 12S6 18.500 12 18.500a9 9 0 004-.9M9.900 10a3 3 0 004.100 4.100',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  moon: 'M20 14.500A8.500 8.500 0 019.500 4a8.500 8.500 0 1010.500 10.500z',
  refresh: 'M20 12a8 8 0 11-2.500-5.800M20 3.500V8h-4.500',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M12 17.500v-6M9.500 14L12 11.500l2.500 2.500',
  cash: 'M3 6.500h18v11H3zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM6 12h.01M18 12h.01',
  trash: 'M4.500 7h15M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500',
  chevron: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  goal: 'M5 21V4M5 4.500h12l-2.500 4 2.500 4H5',
  drive: 'M7 18a4.500 4.500 0 01-.6-8.960 6 6 0 0111.500 1.300A3.900 3.900 0 0117.500 18z',
  chart: 'M4 17l5-6 4 3 7-8',
  fees: 'M5 19L19 5M7.500 5.500a2 2 0 100 4 2 2 0 000-4zM16.500 14.500a2 2 0 100 4 2 2 0 000-4z',
  shield: 'M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z',
  clock: 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500V12l3 2',
  minus: 'M5 12h14',
  check: 'M4.500 12.500l5 5 10-11',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, className = 'w-5 h-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
