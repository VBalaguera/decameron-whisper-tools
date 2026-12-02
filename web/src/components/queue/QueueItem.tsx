import { HugeiconsIcon } from '@hugeicons/react'
import { Delete02Icon } from '@hugeicons/core-free-icons'
import type { Item } from '../../lib'
import { ItemStatus } from './ItemStatus'
import { Transcript } from './Transcript'
import './QueueItem.css'

type Props = {
  item: Item
  onRemove: () => void
}

export const QueueItem = ({ item, onRemove }: Props) => {
  return (
    <li className="item">
      <div className="item-head">
        <span className="item-name">{item.file.name}</span>
        {item.state.kind !== 'working' && (
          <button
            type="button"
            className="icon"
            aria-label={`Quitar ${item.file.name}`}
            title="Quitar de la lista"
            onClick={onRemove}
          >
            <HugeiconsIcon icon={Delete02Icon} size={18} />
          </button>
        )}
      </div>
      <ItemStatus state={item.state} />
      {item.segments.length > 0 && (
        <details>
          <summary>Ver el texto</summary>
          <Transcript segments={item.segments} />
        </details>
      )}
    </li>
  )
}
