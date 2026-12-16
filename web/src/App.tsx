import { FilePicker } from './components/files'
import { Notice } from './components/notice'
import { QueueActions, QueueList } from './components/queue'
import { SettingsFields } from './components/settings'
import { useFileDrop, useOptions, useQueue } from './hooks'
import { pdfName } from './lib'

const App = () => {
  const settings = useOptions()
  const queue = useQueue({ model: settings.model, language: settings.language, title: settings.title })
  const { dragging, dropZone } = useFileDrop(queue.add, queue.running)
  const empty = queue.items.length === 0

  return (
    <main {...dropZone}>
      <h1>Decameron</h1>
      <p>Transcribe audios con Whisper en tu ordenador y descárgalos en PDF o en Word, en párrafos.</p>

      <form onSubmit={queue.submit}>
        <FilePicker empty={empty} dragging={dragging} disabled={queue.running} onPick={queue.pick} />
        <SettingsFields
          ready={settings.ready}
          disabled={queue.running}
          models={settings.models}
          model={settings.model}
          onModelChange={settings.changeModel}
          languages={settings.languages}
          language={settings.language}
          onLanguageChange={settings.setLanguage}
          showTitle={queue.items.length <= 1}
          title={settings.title}
          titlePlaceholder={empty ? 'El nombre del audio' : pdfName(queue.items[0].file).slice(0, -4)}
          onTitleChange={settings.changeTitle}
        />
        <QueueActions
          ready={settings.ready}
          running={queue.running}
          pending={queue.pending}
          finished={queue.finished}
          empty={empty}
          onCancel={queue.cancel}
          onDownloadAll={queue.downloadAll}
          onClear={queue.clear}
        />
      </form>

      {settings.notice && <Notice message={settings.notice} />}
      {queue.notice && <Notice message={queue.notice} />}
      {queue.picked && <Notice message={queue.picked} />}

      {!empty && <QueueList items={queue.items} remover={queue.remover} />}

      <footer>Decameron 0.3.0</footer>
    </main>
  )
}

export default App
