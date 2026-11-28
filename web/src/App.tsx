import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon, Cancel01Icon, Download04Icon, FileMusicIcon, Loading03Icon } from '@hugeicons/core-free-icons'

type Options = { models: string[]; model: string; languages: string[]; language: string }

const FIRST_LANGUAGES = ['es', 'en']

function languageName(code: string, names: Intl.DisplayNames) {
  let name: string | undefined
  try {
    name = names.of(code)
  } catch {
    name = undefined
  }
  const label = name ?? code
  return label.charAt(0).toLocaleUpperCase('es') + label.slice(1)
}

function languageChoices(codes: string[]) {
  const names = new Intl.DisplayNames(['es'], { type: 'language' })
  const choices = codes.map((code) => ({ code, name: languageName(code, names) }))
  const first = FIRST_LANGUAGES.flatMap((code) => choices.filter((choice) => choice.code === code))
  const rest = choices
    .filter((choice) => !FIRST_LANGUAGES.includes(choice.code))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return [...first, ...rest]
}

type Segment = { start: string; end: string; text: string }

type Stage = 'loading' | 'detecting' | 'transcribing'

const STAGES: Record<Stage, string> = {
  loading: 'Cargando el modelo...',
  detecting: 'Detectando el idioma...',
  transcribing: 'Transcribiendo... Con audios largos o modelos grandes puede tardar varios minutos.',
}

type Event =
  | { type: 'status'; stage: Stage }
  | ({ type: 'segment' } & Segment)
  | { type: 'done'; pdf: string }
  | { type: 'error'; message: string }

type Status =
  | { kind: 'idle' }
  | { kind: 'working'; stage: Stage | null }
  | { kind: 'done'; url: string; name: string }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string }

function pdfName(audio: File) {
  const dot = audio.name.lastIndexOf('.')
  return `${dot > 0 ? audio.name.slice(0, dot) : audio.name}.pdf`
}

function pdfBlob(base64: string) {
  return new Blob([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], { type: 'application/pdf' })
}

async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Event> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) return
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line) yield JSON.parse(line) as Event
    }
  }
}

async function errorMessage(response: Response): Promise<string> {
  const body = await response.json().catch(() => null)
  return typeof body?.detail === 'string' ? body.detail : `Error ${response.status}`
}

function App() {
  const [options, setOptions] = useState<Options | null>(null)
  const [audio, setAudio] = useState<File | null>(null)
  const [model, setModel] = useState('')
  const [language, setLanguage] = useState('')
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [segments, setSegments] = useState<Segment[]>([])
  const controller = useRef<AbortController | null>(null)

  useEffect(() => {
    fetch('/api/options')
      .then((response) => response.json())
      .then((data: Options) => {
        setOptions(data)
        setModel(data.model)
        setLanguage(data.language)
      })
      .catch(() => setStatus({ kind: 'error', message: 'No se puede conectar con el servidor. ¿Está en marcha decameron-web?' }))
  }, [])

  useEffect(() => {
    return () => {
      if (status.kind === 'done') URL.revokeObjectURL(status.url)
    }
  }, [status])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!audio) return
    const form = new FormData()
    form.append('audio', audio)
    form.append('model', model)
    form.append('language', language)
    form.append('title', title)
    form.append('last_modified', String(audio.lastModified))
    controller.current = new AbortController()
    const signal = controller.current.signal
    setSegments([])
    setStatus({ kind: 'working', stage: null })
    try {
      const response = await fetch('/api/transcribe', { method: 'POST', body: form, signal })
      if (!response.ok || !response.body) {
        setStatus({ kind: 'error', message: await errorMessage(response) })
        return
      }
      for await (const event of readEvents(response.body)) {
        if (signal.aborted) return
        if (event.type === 'status') {
          setStatus({ kind: 'working', stage: event.stage })
        } else if (event.type === 'segment') {
          setSegments((previous) => [...previous, { start: event.start, end: event.end, text: event.text }])
        } else if (event.type === 'done') {
          setStatus({ kind: 'done', url: URL.createObjectURL(pdfBlob(event.pdf)), name: pdfName(audio) })
          return
        } else {
          setStatus({ kind: 'error', message: event.message })
          return
        }
      }
      setStatus({ kind: 'error', message: 'Se ha perdido la conexión con el servidor.' })
    } catch {
      if (signal.aborted) {
        setStatus({ kind: 'cancelled' })
      } else {
        setStatus({ kind: 'error', message: 'Se ha perdido la conexión con el servidor.' })
      }
    } finally {
      controller.current = null
    }
  }

  function cancel() {
    setStatus({ kind: 'cancelled' })
    controller.current?.abort()
  }

  const working = status.kind === 'working'
  const languages = useMemo(() => languageChoices(options?.languages ?? []), [options])

  return (
    <main>
      <h1>Decameron</h1>
      <p>Transcribe un audio con Whisper en tu ordenador y descárgalo como PDF en párrafos.</p>

      <form onSubmit={submit}>
        <label className="file">
          <HugeiconsIcon icon={FileMusicIcon} size={20} />
          <span>{audio ? audio.name : 'Elige un archivo de audio'}</span>
          <input
            type="file"
            accept="audio/*,video/*"
            disabled={working}
            onChange={(event) => {
              setAudio(event.target.files?.[0] ?? null)
              setStatus({ kind: 'idle' })
            }}
          />
        </label>

        <label>
          Modelo
          <select value={model} disabled={working || !options} onChange={(event) => setModel(event.target.value)}>
            {options?.models.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Idioma
          <select value={language} disabled={working || !options} onChange={(event) => setLanguage(event.target.value)}>
            <option value="auto">Detectar automáticamente</option>
            {languages.map((choice) => (
              <option key={choice.code} value={choice.code}>
                {choice.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Título
          <input
            value={title}
            disabled={working}
            placeholder={audio ? pdfName(audio).slice(0, -4) : 'El nombre del audio'}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        {working ? (
          <button key="cancel" type="button" onClick={cancel}>
            <HugeiconsIcon icon={Cancel01Icon} size={20} />
            <span>Cancelar</span>
          </button>
        ) : (
          <button key="submit" type="submit" disabled={!audio || !options}>
            Transcribir
          </button>
        )}
      </form>

      {segments.length > 0 && (
        <div className="transcript">
          {segments.map((segment, index) => (
            <p key={index}>
              <time>{segment.start}</time>
              <span>{segment.text}</span>
            </p>
          ))}
        </div>
      )}

      <section className="status" aria-live="polite">
        {status.kind === 'working' && (
          <p>
            <HugeiconsIcon icon={Loading03Icon} size={20} className="spin" />
            <span>{status.stage ? STAGES[status.stage] : 'Preparando la transcripción...'}</span>
          </p>
        )}
        {status.kind === 'done' && (
          <a href={status.url} download={status.name}>
            <HugeiconsIcon icon={Download04Icon} size={20} />
            <span>Descargar {status.name}</span>
          </a>
        )}
        {status.kind === 'cancelled' && (
          <p>
            <HugeiconsIcon icon={Cancel01Icon} size={20} />
            <span>Transcripción cancelada.</span>
          </p>
        )}
        {status.kind === 'error' && (
          <p>
            <HugeiconsIcon icon={AlertCircleIcon} size={20} />
            <span>{status.message}</span>
          </p>
        )}
      </section>

      <footer>Decameron 0.2.0</footer>
    </main>
  )
}

export default App
