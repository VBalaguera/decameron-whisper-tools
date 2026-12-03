import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { transcribeAudio } from '../api'
import {
  addFiles,
  addSegment,
  cancelWorking,
  finishedPdfs,
  isRunnable,
  nextToRun,
  pdfName,
  removeItem,
  replaceSegments,
  saveFile,
  setState,
  startItem,
  zipName,
  zipPdfs,
  type Item,
} from '../lib'

const LOST = 'Se ha perdido la conexión con el servidor.'

type Settings = { model: string; language: string; title: string }

const revoke = (item: Item) => {
  if (item.state.kind === 'done') URL.revokeObjectURL(item.state.url)
}

export const useQueue = ({ model, language, title }: Settings) => {
  const [items, setItems] = useState<Item[]>([])
  const [running, setRunning] = useState(false)
  const current = useRef<Item[]>([])
  const lastId = useRef(0)
  const controller = useRef<AbortController | null>(null)

  const change = (update: (items: Item[]) => Item[]) => {
    current.current = update(current.current)
    setItems(current.current)
  }

  const add = (files: FileList | null) => {
    if (!files) return
    change((items) => addFiles(items, Array.from(files), () => ++lastId.current))
  }

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    add(event.target.files)
    event.target.value = ''
  }

  const remover = (item: Item) => {
    return () => {
      revoke(item)
      change((items) => removeItem(items, item.id))
    }
  }

  const clear = () => {
    current.current.forEach(revoke)
    change(() => [])
  }

  const transcribe = async (item: Item, signal: AbortSignal) => {
    const request = { audio: item.file, model, language, title: current.current.length === 1 ? title : '' }
    change((items) => startItem(items, item.id))
    let ended = false
    try {
      await transcribeAudio(request, signal, (event) => {
        if (signal.aborted || ended) return
        if (event.type === 'status') {
          change((items) => setState(items, item.id, { kind: 'working', stage: event.stage }))
        } else if (event.type === 'segment') {
          change((items) => addSegment(items, item.id, { start: event.start, end: event.end, text: event.text }))
        } else if (event.type === 'done') {
          ended = true
          const done = { kind: 'done' as const, url: URL.createObjectURL(event.pdf), name: pdfName(item.file), pdf: event.pdf }
          change((items) => replaceSegments(setState(items, item.id, done), item.id, event.segments))
        } else {
          ended = true
          change((items) => setState(items, item.id, { kind: 'error', message: event.message }))
        }
      })
      if (!ended && !signal.aborted) change((items) => setState(items, item.id, { kind: 'error', message: LOST }))
    } catch {
      if (!signal.aborted) change((items) => setState(items, item.id, { kind: 'error', message: LOST }))
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    controller.current = new AbortController()
    const signal = controller.current.signal
    setRunning(true)
    try {
      let item = nextToRun(current.current)
      while (item && !signal.aborted) {
        await transcribe(item, signal)
        item = nextToRun(current.current)
      }
    } finally {
      controller.current = null
      setRunning(false)
    }
  }

  const cancel = () => {
    change(cancelWorking)
    controller.current?.abort()
  }

  const downloadAll = async () => {
    saveFile(await zipPdfs(finishedPdfs(current.current)), zipName(new Date()))
  }

  return {
    items,
    running,
    pending: items.filter(isRunnable).length,
    finished: finishedPdfs(items).length,
    add,
    pick,
    remover,
    clear,
    submit,
    cancel,
    downloadAll,
  }
}
