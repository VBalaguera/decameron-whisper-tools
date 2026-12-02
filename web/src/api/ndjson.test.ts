import { describe, expect, it } from 'vitest'
import { readEvents } from './ndjson'

const streamOf = (chunks: (string | Uint8Array)[]) => {
  const encoder = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
      controller.close()
    },
  })
}

const collect = async (chunks: (string | Uint8Array)[]) => {
  const events: unknown[] = []
  await readEvents(streamOf(chunks), (event) => events.push(event))
  return events
}

describe('readEvents', () => {
  it('yields one object per line', async () => {
    expect(await collect(['{"type":"status","stage":"loading"}\n{"type":"error","message":"No."}\n'])).toEqual([
      { type: 'status', stage: 'loading' },
      { type: 'error', message: 'No.' },
    ])
  })

  it('joins a line split across chunks', async () => {
    expect(await collect(['{"type":"seg', 'ment","text":"Hola."}', '\n'])).toEqual([{ type: 'segment', text: 'Hola.' }])
  })

  it('keeps accents when a character is split between chunks', async () => {
    const bytes = new TextEncoder().encode('{"text":"Adiós"}\n')
    const cut = bytes.indexOf(0xc3) + 1
    expect(await collect([bytes.slice(0, cut), bytes.slice(cut)])).toEqual([{ text: 'Adiós' }])
  })

  it('skips empty lines', async () => {
    expect(await collect(['\n{"n":1}\n\n{"n":2}\n'])).toEqual([{ n: 1 }, { n: 2 }])
  })
})
