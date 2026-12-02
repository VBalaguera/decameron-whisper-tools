import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertCircleIcon,
  Cancel01Icon,
  Delete02Icon,
  Download04Icon,
  FileMusicIcon,
  Loading03Icon,
} from '@hugeicons/core-free-icons'
import LanguagePicker, { type Choice } from './LanguagePicker'
import { finishedPdfs, zipName, zipPdfs } from './download'
import {
  addFiles,
  addSegment,
  cancelWorking,
  isRunnable,
  nextToRun,
  pdfName,
  removeItem,
  setState,
  startItem,
  type Item,
  type Segment,
  type Stage,
} from './queue'

type Language = { code: string; name: string }

type Options = { models: string[]; model: string; languages: Language[]; language: string }

const FIRST_LANGUAGES = ['es', 'en']

function capitalized(name: string) {
  return name.charAt(0).toLocaleUpperCase('es') + name.slice(1)
}

function languageChoices(languages: Language[]): Choice[] {
  const choices = languages.map(({ code, name }) => ({ code, name: capitalized(name) }))
  const first = FIRST_LANGUAGES.flatMap((code) => choices.filter((choice) => choice.code === code))
  const rest = choices
    .filter((choice) => !FIRST_LANGUAGES.includes(choice.code))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return [{ code: 'auto', name: 'Detectar automáticamente' }, ...first, ...rest]
}

const STAGES: Record<Stage, string> = {
  loading: 'Cargando el modelo...',
  detecting: 'Detectando el idioma...',
  transcribing: 'Transcribiendo... Con audios largos o modelos grandes puede tardar varios minutos.',
}

const LOST = 'Se ha perdido la conexión con el servidor.'

type Event =
  | { type: 'status'; stage: Stage }
  | ({ type: 'segment' } & Segment)
  | { type: 'done'; pdf: string }
  | { type: 'error'; message: string }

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

function revoke(item: Item) {
  if (item.state.kind === 'done') URL.revokeObjectURL(item.state.url)
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

function Transcript({ segments }: { segments: Segment[] }) {
  return (
    <div className="transcript">
      {segments.map((segment, index) => (
        <p key={index}>
          <time>{segment.start}</time>
          <span>{segment.text}</span>
        </p>
      ))}
    </div>
  )
}

function App() {
  const [options, setOptions] = useState<Options | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [model, setModel] = useState('')
  const [language, setLanguage] = useState('')
  const [title, setTitle] = useState('')
  const [running, setRunning] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState('')
  const current = useRef<Item[]>([])
  const lastId = useRef(0)
  const controller = useRef<AbortController | null>(null)

  function change(update: (items: Item[]) => Item[]) {
    current.current = update(current.current)
    setItems(current.current)
  }

  useEffect(() => {
    fetch('/api/options')
      .then((response) => response.json())
      .then((data: Options) => {
        setOptions(data)
        setModel(data.model)
        setLanguage(data.language)
      })
      .catch(() => setNotice('No se puede conectar con el servidor. ¿Está en marcha decameron-web?'))
  }, [])

  useEffect(() => {
    const ignore = (event: globalThis.DragEvent) => event.preventDefault()
    window.addEventListener('dragover', ignore)
    window.addEventListener('drop', ignore)
    return () => {
      window.removeEventListener('dragover', ignore)
      window.removeEventListener('drop', ignore)
    }
  }, [])

  function add(files: FileList | null) {
    if (!files) return
    change((items) => addFiles(items, Array.from(files), () => ++lastId.current))
  }

  function remove(item: Item) {
    revoke(item)
    change((items) => removeItem(items, item.id))
  }

  function clear() {
    current.current.forEach(revoke)
    change(() => [])
  }

  async function transcribe(item: Item, signal: AbortSignal) {
    const form = new FormData()
    form.append('audio', item.file)
    form.append('model', model)
    form.append('language', language)
    form.append('title', current.current.length === 1 ? title : '')
    form.append('last_modified', String(item.file.lastModified))
    change((items) => startItem(items, item.id))
    try {
      const response = await fetch('/api/transcribe', { method: 'POST', body: form, signal })
      if (!response.ok || !response.body) {
        const message = await errorMessage(response)
        change((items) => setState(items, item.id, { kind: 'error', message }))
        return
      }
      for await (const event of readEvents(response.body)) {
        if (signal.aborted) return
        if (event.type === 'status') {
          change((items) => setState(items, item.id, { kind: 'working', stage: event.stage }))
        } else if (event.type === 'segment') {
          change((items) => addSegment(items, item.id, { start: event.start, end: event.end, text: event.text }))
        } else if (event.type === 'done') {
          const pdf = pdfBlob(event.pdf)
          const done = { kind: 'done' as const, url: URL.createObjectURL(pdf), name: pdfName(item.file), pdf }
          change((items) => setState(items, item.id, done))
          return
        } else {
          change((items) => setState(items, item.id, { kind: 'error', message: event.message }))
          return
        }
      }
      change((items) => setState(items, item.id, { kind: 'error', message: LOST }))
    } catch {
      if (!signal.aborted) change((items) => setState(items, item.id, { kind: 'error', message: LOST }))
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    controller.current = new AbortController()
    const signal = controller.current.signal
    setRunning(true)
    try {
      let item = nextToRun(current.current)
      while (item && !signal.aborted) {
        await transcribe(item, signal)
        item = nextToRun(current.current)
      }
    } finally {
      controller.current = null
      setRunning(false)
    }
  }

  function cancel() {
    change(cancelWorking)
    controller.current?.abort()
  }

  async function downloadAll() {
    save(await zipPdfs(finishedPdfs(current.current)), zipName(new Date()))
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (!running) add(event.dataTransfer.files)
  }

  const languages = useMemo(() => languageChoices(options?.languages ?? []), [options])
  const pending = items.filter(isRunnable).length
  const finished = finishedPdfs(items).length

  return (
    <main
      onDragOver={(event) => {
        event.preventDefault()
        if (!running) setDragging(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={drop}
    >
      <h1>Decameron</h1>
      <p>Transcribe audios con Whisper en tu ordenador y descárgalos como PDF en párrafos.</p>

      <form onSubmit={submit}>
        <label className={dragging ? 'file dragging' : 'file'}>
          <HugeiconsIcon icon={FileMusicIcon} size={20} />
          <span>{items.length ? 'Añade más audios: elígelos o arrástralos aquí' : 'Elige o arrastra aquí uno o varios audios'}</span>
          <input
            type="file"
            accept="audio/*,video/*"
            multiple
            disabled={running}
            onChange={(event) => {
              add(event.target.files)
              event.target.value = ''
            }}
          />
        </label>

        <label>
          Modelo
          <select value={model} disabled={running || !options} onChange={(event) => setModel(event.target.value)}>
            {options?.models.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <label htmlFor="language">Idioma</label>
          <LanguagePicker
            id="language"
            choices={languages}
            value={language}
            disabled={running || !options}
            onChange={setLanguage}
          />
        </div>

        {items.length <= 1 && (
          <label>
            Título
            <input
              value={title}
              disabled={running}
              placeholder={items.length ? pdfName(items[0].file).slice(0, -4) : 'El nombre del audio'}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        )}

        <div className="actions">
          {running ? (
            <button key="cancel" type="button" onClick={cancel}>
              <HugeiconsIcon icon={Cancel01Icon} size={20} />
              <span>Cancelar</span>
            </button>
          ) : (
            <button key="submit" type="submit" disabled={!pending || !options}>
              {pending > 1 ? `Transcribir ${pending} audios` : 'Transcribir'}
            </button>
          )}
          {finished > 1 && (
            <button key="download" type="button" disabled={running || pending > 0} onClick={downloadAll}>
              <HugeiconsIcon icon={Download04Icon} size={20} />
              <span>Descargar todos ({finished})</span>
            </button>
          )}
          {!running && items.length > 0 && (
            <button key="clear" type="button" className="quiet" onClick={clear}>
              Vaciar lista
            </button>
          )}
        </div>
      </form>

      {notice && (
        <p className="notice">
          <HugeiconsIcon icon={AlertCircleIcon} size={20} />
          <span>{notice}</span>
        </p>
      )}

      {items.length > 0 && (
        <ol className="queue" aria-live="polite">
          {items.map((item) => (
            <li key={item.id} className="item">
              <div className="item-head">
                <span className="item-name">{item.file.name}</span>
                {item.state.kind !== 'working' && (
                  <button
                    type="button"
                    className="icon"
                    aria-label={`Quitar ${item.file.name}`}
                    title="Quitar de la lista"
                    onClick={() => remove(item)}
                  >
                    <HugeiconsIcon icon={Delete02Icon} size={18} />
                  </button>
                )}
              </div>
              <div className="item-state">
                {item.state.kind === 'pending' && <span>En cola</span>}
                {item.state.kind === 'working' && (
                  <>
                    <HugeiconsIcon icon={Loading03Icon} size={20} className="spin" />
                    <span>{item.state.stage ? STAGES[item.state.stage] : 'Preparando la transcripción...'}</span>
                  </>
                )}
                {item.state.kind === 'done' && (
                  <a href={item.state.url} download={item.state.name}>
                    <HugeiconsIcon icon={Download04Icon} size={20} />
                    <span>Descargar {item.state.name}</span>
                  </a>
                )}
                {item.state.kind === 'cancelled' && (
                  <>
                    <HugeiconsIcon icon={Cancel01Icon} size={20} />
                    <span>Cancelado. Volverá a transcribirse con el resto de la cola.</span>
                  </>
                )}
                {item.state.kind === 'error' && (
                  <>
                    <HugeiconsIcon icon={AlertCircleIcon} size={20} />
                    <span>{item.state.message}</span>
                  </>
                )}
              </div>
              {item.segments.length > 0 &&
                (item.state.kind === 'working' ? (
                  <Transcript segments={item.segments} />
                ) : (
                  <details>
                    <summary>Ver el texto</summary>
                    <Transcript segments={item.segments} />
                  </details>
                ))}
            </li>
          ))}
        </ol>
      )}

      <footer>Decameron 0.2.0</footer>
    </main>
  )
}

export default App
