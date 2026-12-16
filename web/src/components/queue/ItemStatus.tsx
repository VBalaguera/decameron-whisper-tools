import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, Cancel01Icon, Download04Icon, Loading03Icon } from '@hugeicons/core-free-icons'
import type { Stage } from '../../api'
import type { ItemState } from '../../lib'
import './ItemStatus.css'

const STAGES: Record<Stage, string> = {
  loading: 'Cargando el modelo...',
  detecting: 'Detectando el idioma...',
  transcribing: 'Transcribiendo... Con audios largos o modelos grandes puede tardar varios minutos.',
}

export const ItemStatus = ({ state }: { state: ItemState }) => {
  return (
    <div className="item-state">
      {state.kind === 'pending' && <span>En cola</span>}
      {state.kind === 'working' && (
        <>
          <HugeiconsIcon icon={Loading03Icon} size={20} className="spin" />
          <span>{state.stage ? STAGES[state.stage] : 'Preparando la transcripción...'}</span>
        </>
      )}
      {state.kind === 'done' && (
        <div className="downloads">
          <a href={state.url} download={state.name}>
            <HugeiconsIcon icon={Download04Icon} size={20} />
            <span>Descargar {state.name}</span>
          </a>
          {state.docx && (
            <a href={state.docx.url} download={state.docx.name}>
              <HugeiconsIcon icon={Download04Icon} size={20} />
              <span>Descargar {state.docx.name}</span>
            </a>
          )}
        </div>
      )}
      {state.kind === 'cancelled' && (
        <>
          <HugeiconsIcon icon={Cancel01Icon} size={20} />
          <span>Cancelado. Volverá a transcribirse con el resto de la cola.</span>
        </>
      )}
      {state.kind === 'error' && (
        <>
          <HugeiconsIcon icon={AlertCircleIcon} size={20} />
          <span>{state.message}</span>
        </>
      )}
    </div>
  )
}
