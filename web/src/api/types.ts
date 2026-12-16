export type Stage = 'loading' | 'detecting' | 'transcribing'

export type Segment = { start: string; end: string; text: string }

export type Language = { code: string; name: string }

export type Options = { models: string[]; model: string; languages: Language[]; language: string }

export type TranscriptionRequest = { audio: File; model: string; language: string; title: string }

export type Event =
  | { type: 'status'; stage: Stage }
  | ({ type: 'segment' } & Segment)
  | { type: 'done'; pdf: Blob; docx?: Blob; segments: Segment[] }
  | { type: 'error'; message: string }
