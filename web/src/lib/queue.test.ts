import { describe, expect, it } from 'vitest'
import {
  addFiles,
  addSegment,
  cancelWorking,
  nextToRun,
  pdfName,
  removeItem,
  replaceSegments,
  setState,
  startItem,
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

describe('pdfName', () => {
  it('swaps the extension for .pdf and keeps names without one', () => {
    expect(pdfName(audio('entrevista.final.m4a'))).toBe('entrevista.final.pdf')
    expect(pdfName(audio('nota'))).toBe('nota.pdf')
    expect(pdfName(audio('.oculto'))).toBe('.oculto.pdf')
  })
})
