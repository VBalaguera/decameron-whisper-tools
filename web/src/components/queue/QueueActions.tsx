import { HugeiconsIcon } from '@hugeicons/react'
import { Cancel01Icon, Download04Icon } from '@hugeicons/core-free-icons'
import './QueueActions.css'

type Props = {
  ready: boolean
  running: boolean
  pending: number
  finished: number
  empty: boolean
  onCancel: () => void
  onDownloadAll: () => void
  onClear: () => void
}

export const QueueActions = ({ ready, running, pending, finished, empty, onCancel, onDownloadAll, onClear }: Props) => {
  return (
    <div className="actions">
      {running ? (
        <button key="cancel" type="button" onClick={onCancel}>
          <HugeiconsIcon icon={Cancel01Icon} size={20} />
          <span>Cancelar</span>
        </button>
      ) : (
        <button key="submit" type="submit" disabled={!pending || !ready}>
          {pending > 1 ? `Transcribir ${pending} audios` : 'Transcribir'}
        </button>
      )}
      {finished > 1 && (
        <button key="download" type="button" disabled={running || pending > 0} onClick={onDownloadAll}>
          <HugeiconsIcon icon={Download04Icon} size={20} />
          <span>Descargar todos ({finished})</span>
        </button>
      )}
      {!running && !empty && (
        <button key="clear" type="button" className="quiet" onClick={onClear}>
          Vaciar lista
        </button>
      )}
    </div>
  )
}
