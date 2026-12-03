import { useCallback, useEffect, useRef, useState } from 'react'
import type { Segment } from '../api'
import { toSeconds } from '../lib'

export const useAudioPlayer = (file: File) => {
  const [playing, setPlaying] = useState<number | null>(null)
  const audio = useRef<HTMLAudioElement>(null)
  const end = useRef<number | null>(null)
  const frame = useRef(0)

  const attach = useCallback(
    (element: HTMLAudioElement | null) => {
      if (!element) return
      const url = URL.createObjectURL(file)
      element.src = url
      audio.current = element
      return () => {
        audio.current = null
        URL.revokeObjectURL(url)
      }
    },
    [file],
  )

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const stopAtEnd = () => {
    const element = audio.current
    if (!element || end.current === null) return true
    if (element.currentTime < end.current) return false
    element.pause()
    return true
  }

  const watch = () => {
    if (!stopAtEnd()) frame.current = requestAnimationFrame(watch)
  }

  const onPause = () => {
    cancelAnimationFrame(frame.current)
    end.current = null
    setPlaying(null)
  }

  const onSeeking = () => {
    if (end.current === null || !audio.current) return
    if (audio.current.currentTime >= end.current) onPause()
  }

  const toggle = (index: number, segment: Segment) => {
    const element = audio.current
    if (!element) return
    if (playing === index) {
      element.pause()
      return
    }
    cancelAnimationFrame(frame.current)
    end.current = toSeconds(segment.end)
    element.currentTime = toSeconds(segment.start)
    setPlaying(index)
    element.play().then(
      () => {
        frame.current = requestAnimationFrame(watch)
      },
      onPause,
    )
  }

  return { attach, playing, toggle, onPause, onTimeUpdate: stopAtEnd, onSeeking }
}
