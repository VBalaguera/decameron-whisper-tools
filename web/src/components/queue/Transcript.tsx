import { HugeiconsIcon } from '@hugeicons/react'
import { PauseIcon, PlayIcon } from '@hugeicons/core-free-icons'
import type { Segment } from '../../api'
import './Transcript.css'

type Props = {
  segments: Segment[]
  playing: number | null
  onPlay: (index: number, segment: Segment) => void
}

export const Transcript = ({ segments, playing, onPlay }: Props) => {
  return (
    <div className="transcript">
      {segments.map((segment, index) => (
        <p key={index} className={playing === index ? 'playing' : undefined}>
          <button
            type="button"
            className="play"
            aria-label={`${playing === index ? 'Pausar' : 'Reproducir'} de ${segment.start} a ${segment.end}`}
            aria-pressed={playing === index}
            onClick={() => onPlay(index, segment)}
          >
            <HugeiconsIcon icon={playing === index ? PauseIcon : PlayIcon} size={14} />
            <time>{segment.start}</time>
          </button>
          <span>{segment.text}</span>
        </p>
      ))}
    </div>
  )
}
