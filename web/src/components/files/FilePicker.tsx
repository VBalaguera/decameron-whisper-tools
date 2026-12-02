import type { ChangeEvent } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { FileMusicIcon } from '@hugeicons/core-free-icons'
import './FilePicker.css'

type Props = {
  empty: boolean
  dragging: boolean
  disabled: boolean
  onPick: (event: ChangeEvent<HTMLInputElement>) => void
}

export const FilePicker = ({ empty, dragging, disabled, onPick }: Props) => {
  return (
    <label className={dragging ? 'file dragging' : 'file'}>
      <HugeiconsIcon icon={FileMusicIcon} size={20} />
      <span>{empty ? 'Elige o arrastra aquí uno o varios audios' : 'Añade más audios: elígelos o arrástralos aquí'}</span>
      <input type="file" accept="audio/*,video/*" multiple disabled={disabled} onChange={onPick} />
    </label>
  )
}
