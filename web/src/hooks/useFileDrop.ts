import { useEffect, useState, type DragEvent } from 'react'

export const useFileDrop = (onFiles: (files: FileList) => void, disabled: boolean) => {
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const ignore = (event: globalThis.DragEvent) => event.preventDefault()
    window.addEventListener('dragover', ignore)
    window.addEventListener('drop', ignore)
    return () => {
      window.removeEventListener('dragover', ignore)
      window.removeEventListener('drop', ignore)
    }
  }, [])

  const dropZone = {
    onDragOver(event: DragEvent<HTMLElement>) {
      event.preventDefault()
      if (!disabled) setDragging(true)
    },
    onDragLeave(event: DragEvent<HTMLElement>) {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
    },
    onDrop(event: DragEvent<HTMLElement>) {
      event.preventDefault()
      setDragging(false)
      if (!disabled) onFiles(event.dataTransfer.files)
    },
  }

  return { dragging, dropZone }
}
