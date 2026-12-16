import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { transcribeAudio } from '../api'
import {
  addFiles,
  addSegment,
  cancelWorking,
  changedItems,
  docxName,
  finishedAudios,
  isRunnable,
  lastIdOf,
  newId,
  nextToRun,
  pdfName,
  pickedNotice,
  readItems,
  removeItem,
  replaceSegments,
  restoreItems,
  saveFile,
  setState,
  sortPicked,
  startItem,
  toStored,
  writeItems,
  zipName,
  zipDocuments,
  type Item,
} from '../lib'

const LOST = 'Se ha perdido la conexión con el servidor.'
const NOT_SAVED = 'No se ha podido guardar la lista en este navegador.'

type Settings = { model: string; language: string; title: string }

const revoke = (item: Item) => {
  if (item.state.kind !== 'done') return
  URL.revokeObjectURL(item.state.url)
  if (item.state.docx) URL.revokeObjectURL(item.state.docx.url)
}

export const useQueue = ({ model, language, title }: Settings) => {
  const [items, setItems] = useState<Item[]>([])
  const [running, setRunning] = useState(false)
  const current = useRef<Item[]>([])
  const lastId = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const saved = useRef<Item[] | null>(null)
  const [notice, setNotice] = useState('')
  const [picked, setPicked] = useState('')

  const nextId = () => {
    lastId.current = newId(lastId.current)
    return lastId.current
  }

  const store = (items: Item[]) => {
    if (!saved.current) return
    const { save, remove } = changedItems(saved.current, items)
    saved.current = items
    if (save.length === 0 && remove.length === 0) return
    writeItems(save.map(toStored), remove).catch(() => setNotice(NOT_SAVED))
  }

  const change = (update: (items: Item[]) => Item[]) => {
    current.current = update(current.current)
    setItems(current.current)
    store(current.current)
  }

  useEffect(() => {
    let active = true
    readItems().then(
      (stored) => {
        if (!active) return
        const restored = restoreItems(stored, (file) => URL.createObjectURL(file))
        const added = current.current.map((item) => item.file)
        lastId.current = Math.max(lastId.current, lastIdOf(restored))
        saved.current = restored
        change(() => addFiles(restored, added, nextId))
      },
      () => {
        if (active) setNotice(NOT_SAVED)
      },
    )
    return () => {
      active = false
    }
  }, [])

  const add = async (list: FileList | null) => {
    if (!list) return
    const files = Array.from(list)
    const stored = await readItems().catch(() => [])
    const { fresh, found, listed, busy } = sortPicked(current.current, stored, files)
    const restored = restoreItems(found, (file) => URL.createObjectURL(file))
    if (saved.current) saved.current = [...saved.current, ...restored]
    change((items) => addFiles([...items, ...restored], fresh, nextId))
    setPicked(pickedNotice(listed, busy))
  }

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    add(event.target.files)
    event.target.value = ''
  }

  const remover = (item: Item) => {
    return () => {
      revoke(item)
      setPicked('')
      change((items) => removeItem(items, item.id))
    }
  }

  const clear = () => {
    current.current.forEach(revoke)
    setPicked('')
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
          const done = {
            kind: 'done' as const,
            url: URL.createObjectURL(event.pdf),
            name: pdfName(item.file),
            pdf: event.pdf,
            docx: event.docx && { url: URL.createObjectURL(event.docx), name: docxName(item.file), file: event.docx },
          }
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
    setPicked('')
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
    saveFile(await zipDocuments(finishedAudios(current.current)), zipName(new Date()))
  }

  return {
    items,
    running,
    notice,
    picked,
    pending: items.filter(isRunnable).length,
    finished: finishedAudios(items).length,
    add,
    pick,
    remover,
    clear,
    submit,
    cancel,
    downloadAll,
  }
}
