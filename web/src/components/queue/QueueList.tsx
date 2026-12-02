import type { Item } from '../../lib'
import { QueueItem } from './QueueItem'
import './QueueList.css'

type Props = {
  items: Item[]
  remover: (item: Item) => () => void
}

export const QueueList = ({ items, remover }: Props) => {
  return (
    <ol className="queue" aria-live="polite">
      {items.map((item) => (
        <QueueItem key={item.id} item={item} onRemove={remover(item)} />
      ))}
    </ol>
  )
}
