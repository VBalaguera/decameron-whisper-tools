import type { Segment } from '../../api'
import './Transcript.css'

export const Transcript = ({ segments }: { segments: Segment[] }) => {
  return (
    <div className="transcript">
      {segments.map((segment, index) => (
        <p key={index}>
          <time>{segment.start}</time>
          <span>{segment.text}</span>
        </p>
      ))}
    </div>
  )
}
