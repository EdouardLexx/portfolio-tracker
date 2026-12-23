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

const PAGE = 5

/** Movements typed or imported. Deleting them only shows once asked for. */
export function LineList({
  title,
  lines,
  onRemove,
}: {
  title: string
  lines: Line[]
  onRemove: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const shown = all ? lines : lines.slice(0, PAGE)

  return (
    <>
      <div className="flex items-center justify-between gap-4 mb-1 min-h-9">
        <h2 className="card-title">{title}</h2>
        <button
          onClick={() => {
            setEditing(!editing)
            setConfirming(null)
          }}
          className="link min-h-9"
        >
          {editing ? 'Terminé' : 'Modifier'}
        </button>
      </div>
      <ul>
        {shown.map((line, i) => (
          <li key={`${line.id}-${i}`} className="row">
            {confirming === line.id ? (
              <>
                <p className="flex-1 min-w-0">Supprimer ?</p>
                <button
                  onClick={() => {
                    onRemove(line.id)
                    setConfirming(null)
                  }}
                  className="btn btn-small btn-danger"
                >
                  Supprimer
                </button>
                <button onClick={() => setConfirming(null)} className="btn btn-small">
                  Annuler
                </button>
              </>
            ) : (
              <>
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">{line.title}</span>
                  {line.note && (
                    <span className="block text-[0.9375rem] text-muted truncate">{line.note}</span>
                  )}
                </span>
                <span className="text-right whitespace-nowrap">
                  <span className="block font-medium">{line.value}</span>
                  {line.valueNote && (
                    <span className="block text-[0.9375rem] text-muted">{line.valueNote}</span>
                  )}
                </span>
                {editing && (
                  <button
                    onClick={() => setConfirming(line.id)}
                    aria-label={`Supprimer ${line.name}`}
                    className="btn btn-icon btn-danger appear"
                  >
                    <Icon name="trash" className="w-4.5 h-4.5" />
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {lines.length > PAGE && (
        <button onClick={() => setAll(!all)} className="link min-h-11 mt-1">
          {all ? 'Réduire' : `Tout voir (${lines.length})`}
        </button>
      )}
    </>
  )
}
