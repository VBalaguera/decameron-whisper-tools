import { zipSync, type Zippable } from 'fflate'
import type { Item } from './queue'

export type Finished = { name: string; pdf: Blob; docx?: Blob }

export const finishedAudios = (items: Item[]): Finished[] => {
  return items.flatMap(({ state }) => {
    return state.kind === 'done' ? [{ name: state.name, pdf: state.pdf, docx: state.docx?.file }] : []
  })
}

export const uniqueNames = (names: string[]): string[] => {
  const used = new Set<string>()
  return names.map((name) => {
    const dot = name.lastIndexOf('.')
    const base = dot > 0 ? name.slice(0, dot) : name
    const extension = dot > 0 ? name.slice(dot) : ''
    let unique = name
    for (let copy = 2; used.has(unique.toLowerCase()); copy++) unique = `${base} (${copy})${extension}`
    used.add(unique.toLowerCase())
    return unique
  })
}

const bytes = async (file: Blob) => new Uint8Array(await file.arrayBuffer())

export const zipDocuments = async (audios: Finished[]): Promise<Blob> => {
  const names = uniqueNames(audios.map((audio) => audio.name))
  const files: Zippable = {}
  for (const [index, { pdf, docx }] of audios.entries()) {
    const name = names[index]
    files[name] = [await bytes(pdf), { level: 0 }]
    if (docx) files[name.replace(/\.pdf$/, '.docx')] = [await bytes(docx), { level: 0 }]
  }
  return new Blob([zipSync(files)], { type: 'application/zip' })
}

export const zipName = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `decameron-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`
}
