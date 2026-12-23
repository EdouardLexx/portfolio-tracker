/** Text colour of a gain or a loss; the sign beside it says the same. */
export const toneOf = (value: number) =>
  value > 0 ? 'text-gain' : value < 0 ? 'text-loss' : 'text-muted'
