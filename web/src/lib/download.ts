import { zipSync, type Zippable } from 'fflate'
import type { Item } from './queue'

export type Pdf = { name: string; pdf: Blob }

export const finishedPdfs = (items: Item[]): Pdf[] => {
  return items.flatMap((item) => (item.state.kind === 'done' ? [{ name: item.state.name, pdf: item.state.pdf }] : []))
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

export const zipPdfs = async (pdfs: Pdf[]): Promise<Blob> => {
  const names = uniqueNames(pdfs.map((pdf) => pdf.name))
  const files: Zippable = {}
  for (const [index, pdf] of pdfs.entries()) {
    files[names[index]] = [new Uint8Array(await pdf.pdf.arrayBuffer()), { level: 0 }]
  }
  return new Blob([zipSync(files)], { type: 'application/zip' })
}

export const zipName = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `decameron-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.zip`
}
