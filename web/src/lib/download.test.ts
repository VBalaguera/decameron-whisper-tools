import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { finishedAudios, uniqueNames, zipName, zipDocuments } from './download'
import { addFiles, setState, startItem } from './queue'

const pdf = (text: string) => {
  return new Blob([text], { type: 'application/pdf' })
}

const unzipped = async (zip: Blob) => {
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  return Object.entries(files).map(([name, data]) => [name, new TextDecoder().decode(data)])
}

describe('finishedAudios', () => {
  it('takes only the finished audios, in the order of the list', () => {
    let id = 0
    const files = ['uno.m4a', 'dos.m4a', 'tres.m4a', 'cuatro.m4a'].map((name) => new File(['x'], name))
    let items = addFiles([], files, () => ++id)
    items = setState(items, 1, { kind: 'done', url: 'blob:1', name: 'uno.pdf', pdf: pdf('uno') })
    items = startItem(items, 2)
    items = setState(items, 3, { kind: 'error', message: 'No se ha encontrado voz.' })
    items = setState(items, 4, { kind: 'done', url: 'blob:4', name: 'cuatro.pdf', pdf: pdf('cuatro') })
    expect(finishedAudios(items).map((item) => item.name)).toEqual(['uno.pdf', 'cuatro.pdf'])
  })
})

describe('uniqueNames', () => {
  it('numbers repeated names from the second one, ignoring case', () => {
    expect(uniqueNames(['nota.pdf', 'otra.pdf', 'nota.pdf', 'Nota.pdf'])).toEqual([
      'nota.pdf',
      'otra.pdf',
      'nota (2).pdf',
      'Nota (3).pdf',
    ])
  })

  it('skips a number that another name already uses', () => {
    expect(uniqueNames(['nota.pdf', 'nota (2).pdf', 'nota.pdf'])).toEqual(['nota.pdf', 'nota (2).pdf', 'nota (3).pdf'])
  })
})

describe('zipDocuments', () => {
  it('puts every PDF in the zip with its own name and content', async () => {
    const zip = await zipDocuments([
      { name: 'reunión de año.pdf', pdf: pdf('primero') },
      { name: 'nota.pdf', pdf: pdf('segundo') },
      { name: 'nota.pdf', pdf: pdf('tercero') },
    ])
    expect(zip.type).toBe('application/zip')
    expect(await unzipped(zip)).toEqual([
      ['reunión de año.pdf', 'primero'],
      ['nota.pdf', 'segundo'],
      ['nota (2).pdf', 'tercero'],
    ])
  })

  it('adds the Word document of each audio with the same name as its PDF', async () => {
    const zip = await zipDocuments([
      { name: 'nota.pdf', pdf: pdf('primero') },
      { name: 'nota.pdf', pdf: pdf('segundo'), docx: new Blob(['segundo en Word']) },
    ])
    expect(await unzipped(zip)).toEqual([
      ['nota.pdf', 'primero'],
      ['nota (2).pdf', 'segundo'],
      ['nota (2).docx', 'segundo en Word'],
    ])
  })
})

describe('zipName', () => {
  it('uses the local date of the download', () => {
    expect(zipName(new Date(2026, 0, 5, 23, 59))).toBe('decameron-2026-01-05.zip')
  })
})
