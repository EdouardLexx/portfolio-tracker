import { useMemo, useState } from 'react'
import { useProfiles } from '../../hooks/useProfiles'
import type { Position } from '../../types'
import { formatDate } from '../../utils/dates'
import {
  OTHERS,
  UNKNOWN,
  buildExposure,
  slicesOfParts,
  type CompanyPart,
  type Exposure,
} from '../../utils/exposure'
import { formatEUR, formatNumber } from '../../utils/formatters'
import { WEIGHTS_AS_OF } from '../../utils/marketIndexes'
import { Section } from '../ui/Section'
import { Segmented } from '../ui/Segmented'
import { ShareRing } from '../ui/ShareRing'
import { Sheet } from '../ui/Sheet'

type View = 'countries' | 'sectors' | 'currencies' | 'companies'

const VIEWS: { id: View; label: string }[] = [
  { id: 'countries', label: 'Pays' },
  { id: 'sectors', label: 'Secteurs' },
  { id: 'currencies', label: 'Devises' },
  { id: 'companies', label: 'Sociétés' },
]
const OTHERS_LABEL = { countries: 'Autres pays', sectors: 'Autres secteurs', currencies: 'Autres monnaies' }
/** Companies listed before the rest has to be asked for. */
const LISTED = 6

/** What the money is really in, once the funds are opened. */
export function ExposureCard({
  positions,
  onSelect,
}: {
  positions: Position[]
  onSelect: (position: Position) => void
}) {
  const { profiles, error, retry } = useProfiles(positions)
  const exposure = useMemo(
    () => (profiles ? buildExposure(positions, profiles) : null),
    [positions, profiles]
  )
  const [view, setView] = useState<View>('countries')
  const [help, setHelp] = useState(false)

  if (profiles && !exposure) return null
  const readable = exposure?.countries.some((p) => p.id !== UNKNOWN) || exposure?.sectors.some((p) => p.id !== UNKNOWN)

  return (
    <Section
      title="Ton exposition réelle"
      aside={
        exposure &&
        readable && (
          <button onClick={() => setHelp(true)} className="link min-h-9 whitespace-nowrap">
            Comment ?
          </button>
        )
      }
    >
      {!exposure ? (
        <div role="status" aria-label="Lecture de tes fonds" className="h-80 rounded-2xl bg-sunken motion-safe:animate-pulse" />
      ) : !readable ? (
        <div>
          <p className="text-muted mb-4">{error ?? 'Yahoo Finance ne détaille aucun de ces titres.'}</p>
          <button onClick={retry} className="btn">
            Réessayer
          </button>
        </div>
      ) : (
        <>
          <Segmented label="Répartition par" options={VIEWS} value={view} onChange={setView} className="mb-5" />
          {view === 'companies' ? (
            <Companies exposure={exposure} onSelect={onSelect} />
          ) : (
            <Parts key={view} view={view} exposure={exposure} />
          )}
        </>
      )}
      {help && (
        <Sheet title="D'où viennent ces chiffres" onClose={() => setHelp(false)}>
          <div className="space-y-3">
            <p>
              Chaque fonds est ouvert, et son contenu s'ajoute aux actions que tu détiens en direct.
              Or, crypto et épargne n'y sont pas comptés.
            </p>
            <p>
              <span className="font-medium">Secteurs et sociétés</span> viennent de Yahoo Finance. Un
              fonds ne publie que ses dix premières lignes : ta part dans une société peut donc être
              un peu plus élevée. Quand il n'en publie aucune, elles sont lues dans un fonds qui suit
              le même indice.
            </p>
            <p>
              <span className="font-medium">Pays</span> : la composition publiée des indices, au{' '}
              {formatDate(WEIGHTS_AS_OF)}. Elle bouge lentement, mais les chiffres sont arrondis.
            </p>
            <p>
              <span className="font-medium">Devises</span> : la monnaie du pays de chaque entreprise,
              pas celle de la cotation. Un fonds Monde coté en euros dépend surtout du dollar.
            </p>
            <p className="text-muted">
              « Non détaillé » regroupe ce qu'aucune de ces sources ne dit.
            </p>
          </div>
        </Sheet>
      )}
    </Section>
  )
}

function Parts({ view, exposure }: { view: Exclude<View, 'companies'>; exposure: Exposure }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const parts = exposure[view]
  const slices = useMemo(() => slicesOfParts(parts, OTHERS_LABEL[view]), [parts, view])
  const color = new Map(slices.map((s) => [s.id, s.color]))
  const slice = slices.find((s) => s.id === picked) ?? slices[0]
  const listed = all ? parts : slices
  const folded = parts.length > slices.length

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-6 gap-y-3 appear">
      <ShareRing
        slices={slices}
        picked={picked}
        onPick={setPicked}
        label={VIEWS.find((v) => v.id === view)?.label ?? ''}
      >
        <span className="text-2xl font-semibold tracking-[-0.03em]">
          {formatNumber(slice.percent, 0)} %
        </span>
        <span className="text-[0.8125rem] leading-tight text-muted line-clamp-2">{slice.label}</span>
      </ShareRing>
      <div className="min-w-0">
        {listed.map((p) => {
          const id = color.has(p.id) ? p.id : OTHERS
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={picked === id}
              onClick={() => setPicked(picked === id ? null : id)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(id)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
              title={formatEUR(p.value)}
              className="row gap-3! min-h-11! py-1!"
            >
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color.get(id) }} />
              <span className="flex-1 min-w-0 truncate">{p.label}</span>
              <span className="font-semibold whitespace-nowrap">{formatNumber(p.percent, 1)} %</span>
            </button>
          )
        })}
        {folded && (
          <button onClick={() => setAll(!all)} className="link min-h-11">
            {all ? 'Réduire' : 'Tout voir'}
          </button>
        )}
      </div>
    </div>
  )
}

/** Where a company comes from, in one line. */
function origin(c: CompanyPart): string {
  if (!c.funds) return 'En direct'
  const funds = c.funds > 1 ? `${c.funds} fonds` : 'un fonds'
  if (!c.directPercent) return `Dans ${funds}`
  return `${formatNumber(c.directPercent, 1)} % en direct, ${formatNumber(c.fundPercent, 1)} % dans ${funds}`
}

function Companies({
  exposure,
  onSelect,
}: {
  exposure: Exposure
  onSelect: (position: Position) => void
}) {
  const [all, setAll] = useState(false)
  const { companies } = exposure
  if (!companies.length) {
    return <p className="text-muted">Yahoo Finance ne détaille pas les lignes de ces fonds.</p>
  }
  const top = companies[0].percent
  const listed = all ? companies.slice(0, 25) : companies.slice(0, LISTED)

  return (
    <div className="appear">
      {listed.map((c) => {
        const content = (
          <span className="block w-full">
            <span className="flex items-baseline gap-3">
              <span className="flex-1 min-w-0 truncate font-medium">{c.name}</span>
              <span className="font-semibold whitespace-nowrap">{formatNumber(c.percent, 1)} %</span>
            </span>
            {/* Direct in full colour, through the funds in a lighter one. */}
            <span aria-hidden className="flex gap-0.5 h-2 my-1.5">
              <span
                className="rounded-full bg-accent"
                style={{ width: `${(c.directPercent / top) * 100}%` }}
              />
              <span
                className="rounded-full bg-accent/45"
                style={{ width: `${(c.fundPercent / top) * 100}%` }}
              />
            </span>
            <span className="block text-[0.9375rem] text-muted">{origin(c)}</span>
          </span>
        )
        const { position } = c
        return position ? (
          <button key={c.id} type="button" className="row" onClick={() => onSelect(position)}>
            {content}
          </button>
        ) : (
          <div key={c.id} className="row">
            {content}
          </div>
        )
      })}
      {companies.length > LISTED && (
        <button onClick={() => setAll(!all)} className="link min-h-11">
          {all ? 'Réduire' : `Voir les ${Math.min(25, companies.length)} premières`}
        </button>
      )}
    </div>
  )
}
