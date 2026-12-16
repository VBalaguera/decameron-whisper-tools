import type { Segment, Stage } from '../api'

export type StoredWord = { name: string; file: Blob }

export type Word = StoredWord & { url: string }

export type ItemState =
  | { kind: 'pending' }
  | { kind: 'working'; stage: Stage | null }
  | { kind: 'done'; url: string; name: string; pdf: Blob; docx?: Word }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string }

export type Item = { id: number; file: File; state: ItemState; segments: Segment[] }

const sameFile = (a: File, b: File) => {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
}

export const addFiles = (items: Item[], files: File[], nextId: () => number): Item[] => {
  const added: Item[] = []
  for (const file of files) {
    if ([...items, ...added].some((item) => sameFile(item.file, file))) continue
    added.push({ id: nextId(), file, state: { kind: 'pending' }, segments: [] })
  }
  return [...items, ...added]
}

export const isRunnable = (item: Item) => {
  return item.state.kind === 'pending' || item.state.kind === 'cancelled'
}

export const nextToRun = (items: Item[]) => {
  return items.find(isRunnable)
}

export const startItem = (items: Item[], id: number): Item[] => {
  return items.map((item) => (item.id === id ? { ...item, state: { kind: 'working', stage: null }, segments: [] } : item))
}

export const setState = (items: Item[], id: number, state: ItemState): Item[] => {
  return items.map((item) => (item.id === id ? { ...item, state } : item))
}

export const addSegment = (items: Item[], id: number, segment: Segment): Item[] => {
  return items.map((item) => (item.id === id ? { ...item, segments: [...item.segments, segment] } : item))
}

export const replaceSegments = (items: Item[], id: number, segments: Segment[]): Item[] => {
  if (segments.length === 0) return items
  return items.map((item) => (item.id === id ? { ...item, segments } : item))
}

export const cancelWorking = (items: Item[]): Item[] => {
  return items.map((item) => (item.state.kind === 'working' ? { ...item, state: { kind: 'cancelled' } } : item))
}

export const removeItem = (items: Item[], id: number): Item[] => {
  return items.filter((item) => item.id !== id || item.state.kind === 'working')
}

export type StoredState =
  | Exclude<ItemState, { kind: 'done' }>
  | { kind: 'done'; name: string; pdf: Blob; docx?: StoredWord }

export type StoredItem = { id: number; file: File; state: StoredState; segments: Segment[] }

const storedState = (state: ItemState): StoredState => {
  if (state.kind !== 'done') return state
  const { name, pdf, docx } = state
  return { kind: 'done', name, pdf, docx: docx && { name: docx.name, file: docx.file } }
}

export const toStored = ({ id, file, state, segments }: Item): StoredItem => {
  return { id, file, segments, state: storedState(state) }
}

const restoredState = (state: StoredState, linkTo: (file: Blob) => string): ItemState => {
  if (state.kind === 'working') return { kind: 'cancelled' }
  if (state.kind === 'done') {
    const docx = state.docx && { ...state.docx, url: linkTo(state.docx.file) }
    return { ...state, url: linkTo(state.pdf), docx }
  }
  return state
}

export const restoreItems = (stored: StoredItem[], linkTo: (file: Blob) => string): Item[] => {
  return [...stored]
    .sort((a, b) => a.id - b.id)
    .map((item) => ({ ...item, state: restoredState(item.state, linkTo) }))
}

export const lastIdOf = (items: Item[]) => {
  return items.reduce((last, item) => Math.max(last, item.id), 0)
}

export const newId = (last: number, now = Date.now(), random = Math.random()) => {
  return Math.max(last + 1, now * 1000 + Math.floor(random * 1000))
}

export const changedItems = (before: Item[], after: Item[]) => {
  const kinds = new Map(before.map((item) => [item.id, item.state.kind]))
  const kept = new Set(after.map((item) => item.id))
  return {
    save: after.filter((item) => kinds.get(item.id) !== item.state.kind),
    remove: before.filter((item) => !kept.has(item.id)).map((item) => item.id),
  }
}

export const sortPicked = (items: Item[], stored: StoredItem[], files: File[]) => {
  const fresh: File[] = []
  const found: StoredItem[] = []
  const listed: string[] = []
  const busy: string[] = []
  for (const file of files) {
    if (items.some((item) => sameFile(item.file, file))) {
      listed.push(file.name)
      continue
    }
    const match = stored.find((item) => sameFile(item.file, file))
    if (!match) {
      fresh.push(file)
    } else if (match.state.kind === 'working') {
      busy.push(file.name)
    } else {
      found.push(match)
      listed.push(file.name)
    }
  }
  return { fresh, found, listed, busy }
}

const names = new Intl.ListFormat('es')

export const pickedNotice = (listed: string[], busy: string[]) => {
  const parts: string[] = []
  if (listed.length > 0) parts.push(`${names.format(listed)} ya ${listed.length > 1 ? 'están' : 'está'} en la lista.`)
  if (busy.length > 0) parts.push(`${names.format(busy)} se ${busy.length > 1 ? 'están' : 'está'} transcribiendo en otra pestaña.`)
  return parts.join(' ')
}

const baseName = (file: File) => {
  const dot = file.name.lastIndexOf('.')
  return dot > 0 ? file.name.slice(0, dot) : file.name
}

export const pdfName = (file: File) => `${baseName(file)}.pdf`

export const docxName = (file: File) => `${baseName(file)}.docx`
