export type Stage = 'loading' | 'detecting' | 'transcribing'

export type Segment = { start: string; end: string; text: string }

export type ItemState =
  | { kind: 'pending' }
  | { kind: 'working'; stage: Stage | null }
  | { kind: 'done'; url: string; name: string; pdf: Blob }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string }

export type Item = { id: number; file: File; state: ItemState; segments: Segment[] }

function sameFile(a: File, b: File) {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified
}

export function addFiles(items: Item[], files: File[], nextId: () => number): Item[] {
  const added: Item[] = []
  for (const file of files) {
    if ([...items, ...added].some((item) => sameFile(item.file, file))) continue
    added.push({ id: nextId(), file, state: { kind: 'pending' }, segments: [] })
  }
  return [...items, ...added]
}

export function isRunnable(item: Item) {
  return item.state.kind === 'pending' || item.state.kind === 'cancelled'
}

export function nextToRun(items: Item[]) {
  return items.find(isRunnable)
}

export function startItem(items: Item[], id: number): Item[] {
  return items.map((item) => (item.id === id ? { ...item, state: { kind: 'working', stage: null }, segments: [] } : item))
}

export function setState(items: Item[], id: number, state: ItemState): Item[] {
  return items.map((item) => (item.id === id ? { ...item, state } : item))
}

export function addSegment(items: Item[], id: number, segment: Segment): Item[] {
  return items.map((item) => (item.id === id ? { ...item, segments: [...item.segments, segment] } : item))
}

export function cancelWorking(items: Item[]): Item[] {
  return items.map((item) => (item.state.kind === 'working' ? { ...item, state: { kind: 'cancelled' } } : item))
}

export function removeItem(items: Item[], id: number): Item[] {
  return items.filter((item) => item.id !== id || item.state.kind === 'working')
}

export function pdfName(file: File) {
  const dot = file.name.lastIndexOf('.')
  return `${dot > 0 ? file.name.slice(0, dot) : file.name}.pdf`
}
