import { readEvents } from './ndjson'
import type { Event, Options, Segment, TranscriptionRequest } from './types'

const PDF = 'application/pdf'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

type ServerEvent = Exclude<Event, { type: 'done' }> | { type: 'done'; pdf: string; docx?: string; segments?: Segment[] }

const errorMessage = async (response: Response): Promise<string> => {
  const body = await response.json().catch(() => null)
  return typeof body?.detail === 'string' ? body.detail : `Error ${response.status}`
}

const fileBlob = (base64: string, type: string) => {
  return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type })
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
    if (event.type !== 'done') {
      onEvent(event)
      return
    }
    onEvent({
      type: 'done',
      pdf: fileBlob(event.pdf, PDF),
      docx: event.docx ? fileBlob(event.docx, DOCX) : undefined,
      segments: event.segments ?? [],
    })
  })
}
