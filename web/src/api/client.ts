import { readEvents } from './ndjson'
import type { Event, Options, Segment, TranscriptionRequest } from './types'

type ServerEvent = Exclude<Event, { type: 'done' }> | { type: 'done'; pdf: string; segments?: Segment[] }

const errorMessage = async (response: Response): Promise<string> => {
  const body = await response.json().catch(() => null)
  return typeof body?.detail === 'string' ? body.detail : `Error ${response.status}`
}

const pdfBlob = (base64: string) => {
  return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: 'application/pdf' })
}

export const fetchOptions = async (): Promise<Options> => {
  const response = await fetch('/api/options')
  return response.json()
}

export const transcribeAudio = async (
  request: TranscriptionRequest,
  signal: AbortSignal,
  onEvent: (event: Event) => void,
): Promise<void> => {
  const form = new FormData()
  form.append('audio', request.audio)
  form.append('model', request.model)
  form.append('language', request.language)
  form.append('title', request.title)
  form.append('last_modified', String(request.audio.lastModified))
  const response = await fetch('/api/transcribe', { method: 'POST', body: form, signal })
  if (!response.ok || !response.body) {
    onEvent({ type: 'error', message: await errorMessage(response) })
    return
  }
  await readEvents<ServerEvent>(response.body, (event) => {
    onEvent(event.type === 'done' ? { type: 'done', pdf: pdfBlob(event.pdf), segments: event.segments ?? [] } : event)
  })
}
