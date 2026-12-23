import { useState, type ReactNode } from 'react'
import { Icon } from './Icon'

export interface Line {
  id: string
  title: ReactNode
  note?: ReactNode
  value: ReactNode
  valueNote?: ReactNode
  /** Names the line for the delete button, read aloud. */
  name: string
}

const PAGE = 12

/** Movements typed or imported, each one deletable after a second tap. */
export function LineList({ lines, onRemove }: { lines: Line[]; onRemove: (id: string) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const shown = all ? lines : lines.slice(0, PAGE)

  return (
    <>
      <ul className="divide-y divide-line">
        {shown.map((line, i) => (
          <li key={`${line.id}-${i}`} className="flex items-center gap-3 py-2.5 min-h-14">
            {confirming === line.id ? (
              <>
                <p className="flex-1 min-w-0">Supprimer {line.name} ?</p>
                <button
                  onClick={() => {
                    onRemove(line.id)
                    setConfirming(null)
                  }}
                  className="btn btn-small btn-danger"
                >
                  Supprimer
                </button>
                <button onClick={() => setConfirming(null)} className="btn btn-small btn-quiet">
                  Annuler
                </button>
              </>
            ) : (
              <>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{line.title}</p>
                  {line.note && <p className="text-[0.9375rem] text-muted truncate">{line.note}</p>}
                </div>
                <div className="text-right whitespace-nowrap">
                  <p className="font-medium">{line.value}</p>
                  {line.valueNote && <p className="text-[0.9375rem] text-muted">{line.valueNote}</p>}
                </div>
                <button
                  onClick={() => setConfirming(line.id)}
                  aria-label={`Supprimer ${line.name}`}
                  className="btn btn-quiet btn-icon -mr-3 text-muted"
                >
                  <Icon name="trash" className="w-4.5 h-4.5" />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {!all && lines.length > PAGE && (
        <button onClick={() => setAll(true)} className="btn btn-small mt-3">
          Voir les {lines.length} lignes
        </button>
      )}
    </>
  )
}
