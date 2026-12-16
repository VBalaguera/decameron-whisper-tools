import type { Segment, Stage } from '../api'

export type ItemState =
  | { kind: 'pending' }
  | { kind: 'working'; stage: Stage | null }
  | { kind: 'done'; url: string; name: string; pdf: Blob }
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

export type StoredState = Exclude<ItemState, { kind: 'done' }> | { kind: 'done'; name: string; pdf: Blob }

export type StoredItem = { id: number; file: File; state: StoredState; segments: Segment[] }

export const toStored = ({ id, file, state, segments }: Item): StoredItem => {
  return { id, file, segments, state: state.kind === 'done' ? { kind: 'done', name: state.name, pdf: state.pdf } : state }
}

const restoredState = (state: StoredState, linkTo: (pdf: Blob) => string): ItemState => {
  if (state.kind === 'working') return { kind: 'cancelled' }
  if (state.kind === 'done') return { ...state, url: linkTo(state.pdf) }
  return state
}

export const restoreItems = (stored: StoredItem[], linkTo: (pdf: Blob) => string): Item[] => {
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

export const pdfName = (file: File) => {
  const dot = file.name.lastIndexOf('.')
  return `${dot > 0 ? file.name.slice(0, dot) : file.name}.pdf`
}
