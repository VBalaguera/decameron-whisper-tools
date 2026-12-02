export const readEvents = async <T>(body: ReadableStream<Uint8Array>, onEvent: (event: T) => void): Promise<void> => {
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
      if (line) onEvent(JSON.parse(line) as T)
    }
  }
}
