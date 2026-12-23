export function formatDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function formatMonths(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (!years) return `${rest} mois`
  const y = `${years} an${years > 1 ? 's' : ''}`
  return rest ? `${y} et ${rest} mois` : y
}
