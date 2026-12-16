import { describe, expect, it } from 'vitest'
import {
  addFiles,
  addSegment,
  cancelWorking,
  changedItems,
  docxName,
  lastIdOf,
  newId,
  nextToRun,
  pdfName,
  pickedNotice,
  removeItem,
  replaceSegments,
  restoreItems,
  setState,
  sortPicked,
  startItem,
  toStored,
  type Item,
} from './queue'

const audio = (name: string, size = 5) => {
  return new File(['x'.repeat(size)], name, { lastModified: 1 })
}

const counter = () => {
  let id = 0
  return () => ++id
}

const queueOf = (...names: string[]): Item[] => {
  return addFiles([], names.map((name) => audio(name)), counter())
}

describe('addFiles', () => {
  it('appends new audios as pending, in order, with their own ids', () => {
    const items = queueOf('uno.m4a', 'dos.m4a')
    expect(items.map((item) => [item.id, item.file.name, item.state.kind])).toEqual([
      [1, 'uno.m4a', 'pending'],
      [2, 'dos.m4a', 'pending'],
    ])
  })

  it('keeps what was there and skips a file that is already in the list', () => {
    const next = counter()
    const first = addFiles([], [audio('uno.m4a')], next)
    const items = addFiles(first, [audio('uno.m4a'), audio('uno.m4a', 9), audio('dos.m4a')], next)
    expect(items.map((item) => [item.id, item.file.name, item.file.size])).toEqual([
      [1, 'uno.m4a', 5],
      [2, 'uno.m4a', 9],
      [3, 'dos.m4a', 5],
    ])
  })
})

describe('nextToRun', () => {
  it('takes the first pending or cancelled audio and skips the rest', () => {
    let items = queueOf('uno.m4a', 'dos.m4a', 'tres.m4a', 'cuatro.m4a')
    items = setState(items, 1, { kind: 'done', url: 'blob:1', name: 'uno.pdf', pdf: new Blob() })
    items = setState(items, 2, { kind: 'error', message: 'No se ha encontrado voz.' })
    expect(nextToRun(items)?.file.name).toBe('tres.m4a')
    items = setState(items, 3, { kind: 'working', stage: null })
    items = setState(items, 4, { kind: 'cancelled' })
    expect(nextToRun(items)?.file.name).toBe('cuatro.m4a')
  })

  it('finds nothing when every audio has finished', () => {
    const items = setState(queueOf('uno.m4a'), 1, { kind: 'done', url: 'blob:1', name: 'uno.pdf', pdf: new Blob() })
    expect(nextToRun(items)).toBeUndefined()
  })
})

describe('startItem and addSegment', () => {
  it('starts an audio with no stage and drops the text of an earlier try', () => {
    let items = addSegment(queueOf('uno.m4a'), 1, { start: '00:00.000', end: '00:03.000', text: 'Viejo.' })
    items = startItem(items, 1)
    expect(items[0].state).toEqual({ kind: 'working', stage: null })
    expect(items[0].segments).toEqual([])
    items = addSegment(items, 1, { start: '00:00.000', end: '00:03.000', text: 'Hola.' })
    items = addSegment(items, 1, { start: '00:03.000', end: '00:06.000', text: 'Adiós.' })
    expect(items[0].segments.map((segment) => segment.text)).toEqual(['Hola.', 'Adiós.'])
  })

  it('never changes the list it was given', () => {
    const items = queueOf('uno.m4a')
    startItem(items, 1)
    addSegment(items, 1, { start: '00:00.000', end: '00:03.000', text: 'Hola.' })
    expect(items[0].state.kind).toBe('pending')
    expect(items[0].segments).toEqual([])
  })
})

describe('replaceSegments', () => {
  it('swaps the live text of one audio for the adjusted one', () => {
    let items = queueOf('uno.m4a', 'dos.m4a')
    items = addSegment(items, 1, { start: '00:00.000', end: '00:04.200', text: 'Hola.' })
    items = addSegment(items, 2, { start: '00:00.000', end: '00:02.000', text: 'Adiós.' })
    items = replaceSegments(items, 1, [{ start: '00:00.000', end: '00:04.010', text: 'Hola.' }])
    expect(items[0].segments).toEqual([{ start: '00:00.000', end: '00:04.010', text: 'Hola.' }])
    expect(items[1].segments).toEqual([{ start: '00:00.000', end: '00:02.000', text: 'Adiós.' }])
  })

  it('keeps the live text when the server sends none', () => {
    const items = addSegment(queueOf('uno.m4a'), 1, { start: '00:00.000', end: '00:04.200', text: 'Hola.' })
    expect(replaceSegments(items, 1, [])).toBe(items)
  })
})

describe('cancelWorking', () => {
  it('cancels only the audio in progress and leaves the queue pending', () => {
    let items = queueOf('uno.m4a', 'dos.m4a', 'tres.m4a')
    items = setState(items, 1, { kind: 'done', url: 'blob:1', name: 'uno.pdf', pdf: new Blob() })
    items = startItem(items, 2)
    items = cancelWorking(items)
    expect(items.map((item) => item.state.kind)).toEqual(['done', 'cancelled', 'pending'])
    expect(nextToRun(items)?.file.name).toBe('dos.m4a')
  })
})

describe('removeItem', () => {
  it('removes any audio except the one in progress', () => {
    let items = startItem(queueOf('uno.m4a', 'dos.m4a'), 1)
    items = removeItem(items, 1)
    items = removeItem(items, 2)
    expect(items.map((item) => item.file.name)).toEqual(['uno.m4a'])
  })
})

describe('sortPicked', () => {
  it('separates new files from the ones in the list, in another tab and in progress in another tab', () => {
    const items = queueOf('uno.m4a')
    let other = queueOf('cero.m4a', 'dos.m4a', 'tres.m4a')
    other = setState(other, 2, { kind: 'done', url: 'blob:old', name: 'dos.pdf', pdf: new Blob() })
    other = startItem(other, 3)
    const stored = other.map(toStored)
    const files = ['uno.m4a', 'dos.m4a', 'tres.m4a', 'cuatro.m4a'].map((name) => audio(name))
    const { fresh, found, listed, busy } = sortPicked(items, stored, files)
    expect(fresh.map((file) => file.name)).toEqual(['cuatro.m4a'])
    expect(found).toEqual([stored[1]])
    expect(listed).toEqual(['uno.m4a', 'dos.m4a'])
    expect(busy).toEqual(['tres.m4a'])
  })

  it('takes a file with the same name and another size as new', () => {
    const { fresh, listed } = sortPicked(queueOf('uno.m4a'), [], [audio('uno.m4a', 9)])
    expect(fresh).toHaveLength(1)
    expect(listed).toEqual([])
  })
})

describe('pickedNotice', () => {
  it('names the repeated files, or says nothing when there are none', () => {
    expect(pickedNotice([], [])).toBe('')
    expect(pickedNotice(['uno.m4a'], [])).toBe('uno.m4a ya está en la lista.')
    expect(pickedNotice(['uno.m4a', 'dos.m4a'], ['tres.m4a'])).toBe(
      'uno.m4a y dos.m4a ya están en la lista. tres.m4a se está transcribiendo en otra pestaña.',
    )
  })
})

describe('docxName', () => {
  it('swaps the extension for .docx', () => {
    expect(docxName(audio('entrevista.final.m4a'))).toBe('entrevista.final.docx')
  })
})

describe('pdfName', () => {
  it('swaps the extension for .pdf and keeps names without one', () => {
    expect(pdfName(audio('entrevista.final.m4a'))).toBe('entrevista.final.pdf')
    expect(pdfName(audio('nota'))).toBe('nota.pdf')
    expect(pdfName(audio('.oculto'))).toBe('.oculto.pdf')
  })
})

describe('toStored and restoreItems', () => {
  it('keeps everything but the link of a finished PDF and makes a new one on restore', () => {
    const pdf = new Blob(['%PDF'])
    let items = addSegment(queueOf('uno.m4a'), 1, { start: '00:00.000', end: '00:03.000', text: 'Hola.' })
    items = setState(items, 1, { kind: 'done', url: 'blob:old', name: 'uno.pdf', pdf })
    const stored = items.map(toStored)
    expect(stored[0].state).toEqual({ kind: 'done', name: 'uno.pdf', pdf })
    const restored = restoreItems(stored, () => 'blob:new')
    expect(restored[0].state).toEqual({ kind: 'done', url: 'blob:new', name: 'uno.pdf', pdf })
    expect(restored[0].segments).toEqual(items[0].segments)
    expect(restored[0].file).toBe(items[0].file)
  })

  it('keeps the Word file without its link and makes a new one on restore', () => {
    const pdf = new Blob(['%PDF'])
    const file = new Blob(['PK'])
    const docx = { url: 'blob:old', name: 'uno.docx', file }
    const items = setState(queueOf('uno.m4a'), 1, { kind: 'done', url: 'blob:old', name: 'uno.pdf', pdf, docx })
    const stored = items.map(toStored)
    expect(stored[0].state).toEqual({ kind: 'done', name: 'uno.pdf', pdf, docx: { name: 'uno.docx', file } })
    const restored = restoreItems(stored, (blob) => (blob === file ? 'blob:docx' : 'blob:pdf'))
    expect(restored[0].state).toMatchObject({ url: 'blob:pdf', docx: { url: 'blob:docx', name: 'uno.docx' } })
  })

  it('puts the audios back in order and turns the one in progress into cancelled', () => {
    let items = queueOf('uno.m4a', 'dos.m4a', 'tres.m4a')
    items = startItem(items, 2)
    items = setState(items, 3, { kind: 'error', message: 'No se ha encontrado voz.' })
    const restored = restoreItems(items.map(toStored).reverse(), () => 'blob:new')
    expect(restored.map((item) => [item.id, item.state.kind])).toEqual([
      [1, 'pending'],
      [2, 'cancelled'],
      [3, 'error'],
    ])
    expect(nextToRun(restored)?.file.name).toBe('uno.m4a')
  })
})

describe('lastIdOf', () => {
  it('gives the highest id, or 0 for an empty list', () => {
    expect(lastIdOf([])).toBe(0)
    expect(lastIdOf(removeItem(queueOf('uno.m4a', 'dos.m4a', 'tres.m4a'), 2))).toBe(3)
  })
})

describe('newId', () => {
  it('always goes up, even within the same millisecond or if the clock goes back', () => {
    const first = newId(3, 1_000, 0.5)
    expect(first).toBe(1_000_500)
    expect(newId(first, 1_000, 0.2)).toBe(first + 1)
    expect(newId(first, 900, 0.5)).toBe(first + 1)
  })

  it('gives different ids to two tabs that start from the same last id', () => {
    expect(newId(3, 1_000, 0.5)).not.toBe(newId(3, 1_000, 0.7))
    expect(newId(3, 1_000, 0.5)).not.toBe(newId(3, 1_001, 0.5))
  })

  it('stays a safe integer with the real clock', () => {
    expect(Number.isSafeInteger(newId(0))).toBe(true)
  })
})

describe('changedItems', () => {
  it('saves new audios and audios whose state changed, and removes the ones that are gone', () => {
    const before = queueOf('uno.m4a', 'dos.m4a', 'tres.m4a')
    let after = startItem(before, 1)
    after = removeItem(after, 3)
    after = addFiles(after, [audio('cuatro.m4a')], () => 4)
    const { save, remove } = changedItems(before, after)
    expect(save.map((item) => item.id)).toEqual([1, 4])
    expect(remove).toEqual([3])
  })

  it('writes nothing for live segments or a new stage of the audio in progress', () => {
    const before = startItem(queueOf('uno.m4a'), 1)
    let after = addSegment(before, 1, { start: '00:00.000', end: '00:03.000', text: 'Hola.' })
    after = setState(after, 1, { kind: 'working', stage: 'transcribing' })
    expect(changedItems(before, after)).toEqual({ save: [], remove: [] })
  })
})
