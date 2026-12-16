# decameron-whisper-tools

**[English](#english) · [Español](#español)**

---

## English

decameron-whisper-tools transcribes audio with OpenAI's **Whisper** on your own computer. Recordings never leave your machine.

It includes a terminal command, `decameron-transcribe`, which turns audio into a PDF, and a web page that does the same from the browser.

### Requirements

- Python 3.10 or later.
- `ffmpeg`, which Whisper uses to read audio files:
  - macOS: `brew install ffmpeg`
  - Linux (Debian or Ubuntu): `sudo apt install ffmpeg`
  - Windows: `winget install ffmpeg`
- For the web page only: Node.js 20.19 or later.

### Install

```bash
git clone https://github.com/VBalaguera/decameron-whisper-tools.git
cd decameron-whisper-tools
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
```

On Windows, the fourth command is `.venv\Scripts\activate`.

Installing pulls in PyTorch, which takes over 1 GB.

### Usage

```bash
decameron-transcribe interview.m4a
```

Each segment is printed as soon as Whisper recognises it, with its start and end times, so you can follow the progress:

```text
[00:02.000 --> 00:05.000]  Hello, good morning.
[00:05.000 --> 00:08.000]  Today we are going to try the tool.
```

When it finishes, the transcript is saved as a PDF next to the audio, with the same name (`interview.pdf`), arranged in readable paragraphs without changing a single word. With `--output`, it is saved in that folder instead.

If the PDF already exists, the command asks whether to overwrite it before transcribing. If you answer no, or if it is not run from an interactive terminal, that audio is skipped.

The PDF opens with a header: the title (the audio file name without its extension, unless you pass `--title`) and a short record with the audio file name, the audio file's date, the date of the transcription, the model and the language, written by its name in Spanish (`español`, or `inglés (detectado)` when Whisper detected it).

Several files at once:

```bash
decameron-transcribe class.mp3 note.m4a
```

### Options

| Option | Default | Description |
|---|---|---|
| `--model` | `medium` | Whisper model: `tiny`, `base`, `small`, `medium`, `large-v3` or `turbo`. Larger models are more accurate but slower. |
| `--language` | `es` | Language code such as `es` or `en`, or `auto` to let Whisper detect it. |
| `--title` | file name | Title at the top of the PDF. With several files, all of them get the same title. |
| `--output` | next to the audio | Folder where the PDFs are saved. It is created if it does not exist. |

The first time you use a model it is downloaded automatically (75 MB to 3 GB depending on the model). After that it is read from disk.

Supported audio formats: mp3, m4a, wav, flac, ogg, opus, aac, wma, aiff, webm, mp4, mkv, mov, avi, mpeg, amr.

### Web page

The web page transcribes one or several audios, one after another, and gives you a PDF and a Word document (DOCX) of each to download. It has two parts that run on your computer: a server, `decameron-web`, which runs Whisper, and the page itself, in the `web` folder.

Install them once:

```bash
pip install -e ".[web]"
cd web
npm install
```

Then, every time you want to use it, start both from the `web` folder, with the virtual environment active:

```bash
npm start
```

It starts the server and the page together, and Ctrl+C stops both. You can also start them separately, in two terminals: `decameron-web` for the server and `npm run dev`, from the `web` folder, for the page.

The server uses port 8000. If another program is using it, `npm start` takes the next free one and says which. When you start them separately, set the same port for both, for example `DECAMERON_PORT=8001 decameron-web` and `DECAMERON_PORT=8001 npm run dev`. The page always uses port 5173, because the browser keeps the list for that address: if the port is taken, the page does not start and says so.

Open http://localhost:5173 and choose one or several audio files, or drag them onto the page. They go into a list, and you can add more or remove any that has not started. Choose the model and the language (**Detectar automáticamente**, the default, lets Whisper detect the language of each audio; you can also pick any of the 100 it supports, typing part of its name to find it), which apply to every audio in the list. With a single audio you can also give the PDF a title; with several, each PDF takes the name of its audio. Then press **Transcribir**.

The audios are transcribed one after another. For the one in progress, the page says what is happening (loading the model, detecting the language or transcribing). The text Whisper recognises, each segment with its time in the audio, stays folded under **Ver el texto**, which you can open at any moment, also while the audio is being transcribed. When an audio is finished, its row shows two links, to download its PDF and its Word document. Inside **Ver el texto** there is also a player for the audio. Its own play button plays the whole audio; the button with the time of a segment plays only that segment and stops at its end (press it again to pause). When an audio is finished, the segment times are moved to the middle of the silence between the last word of one segment and the first word of the next, so each segment stops in a pause; this uses Whisper's word timings, which make the transcription a little slower. Where Whisper splits a sentence with no pause in between, you may hear the start of the next word. If an audio fails or has no speech, its row says why and the list goes on with the next one. **Cancelar** stops the audio in progress and the rest of the list; they stay in the list and are transcribed the next time you press **Transcribir**. **Vaciar lista** empties it.

Once two or more audios are finished, **Descargar todos** downloads the PDF and the Word document of each together in one zip file named after the day's date, such as `decameron-2026-11-30.zip`. The button is enabled once every audio in the list has been transcribed. If two audios from different folders have the same name, the documents of the second go in the zip as `nota (2).pdf` and `nota (2).docx`.

The list is kept in the browser (IndexedDB), so it is still there after you reload or close the page: each audio, its state, its text, its PDF and its Word document. An audio that was being transcribed comes back as cancelled. Removing an audio or **Vaciar lista** also deletes it from the browser. The page also remembers the model and the language you chose; the title is not kept. All of this stays only in that browser on that computer. If you choose an audio that is already in the list, the page says so and does not add it again. If it was added in another tab, it appears with its text and its PDF; if it is being transcribed there, the page only says so. If the browser does not let the page save, the page works as before and says that the list could not be saved.

When it starts, the server loads the default model, and it keeps the last model used in memory, so the next transcription starts right away. Choosing another model replaces it.

The PDF is the same as the one the command makes, with the same header and the audio file's own date. The Word document has the same header and the same paragraphs as the PDF. Only the page makes it; the command gives a PDF. The server keeps nothing: it saves the audio and both documents in a temporary folder and deletes them as soon as it has sent them or the transcription is cancelled.

The server only accepts connections from your own computer (`127.0.0.1`), and it transcribes one audio at a time: the page sends them one by one, and if a transcription is already running in another tab, the page says so.

### Tests

```bash
pip install -e ".[dev]"
pytest -q
```

To check the web page, from the `web` folder:

```bash
npm run lint
npm test
npm run build
```

---

## Español

decameron-whisper-tools transcribe audio con **Whisper**, de OpenAI, en tu propio ordenador. Las grabaciones nunca salen de él.

Incluye un comando de terminal, `decameron-transcribe`, que convierte un audio en un PDF, y una página web que hace lo mismo desde el navegador.

### Requisitos

- Python 3.10 o posterior.
- `ffmpeg`, que Whisper usa para leer los archivos de audio:
  - macOS: `brew install ffmpeg`
  - Linux (Debian o Ubuntu): `sudo apt install ffmpeg`
  - Windows: `winget install ffmpeg`
- Solo para la página web: Node.js 20.19 o posterior.

### Instalación

```bash
git clone https://github.com/VBalaguera/decameron-whisper-tools.git
cd decameron-whisper-tools
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
```

En Windows, el cuarto comando es `.venv\Scripts\activate`.

La instalación descarga PyTorch, que ocupa más de 1 GB.

### Uso

```bash
decameron-transcribe entrevista.m4a
```

Cada segmento aparece en cuanto Whisper lo reconoce, con su inicio y su fin, para que puedas seguir el progreso:

```text
[00:02.000 --> 00:05.000]  Hola, buenos días.
[00:05.000 --> 00:08.000]  Hoy vamos a probar la herramienta.
```

Al terminar, la transcripción se guarda en un PDF junto al audio, con el mismo nombre (`entrevista.pdf`), organizada en párrafos legibles sin cambiar ninguna palabra. Con `--output`, se guarda en esa carpeta.

Si el PDF ya existe, el comando pregunta si quieres sobrescribirlo antes de transcribir. Si respondes que no, o si no se ejecuta desde una terminal interactiva, se salta ese audio.

El PDF empieza con una cabecera: el título (el nombre del audio sin la extensión, salvo que pases `--title`) y una ficha con el nombre del archivo, la fecha del audio, la fecha de la transcripción, el modelo y el idioma, con su nombre en español (`español`, o `inglés (detectado)` si lo ha detectado Whisper).

Varios archivos a la vez:

```bash
decameron-transcribe clase.mp3 nota.m4a
```

### Opciones

| Opción | Por defecto | Descripción |
|---|---|---|
| `--model` | `medium` | Modelo de Whisper: `tiny`, `base`, `small`, `medium`, `large-v3` o `turbo`. Los más grandes aciertan más pero tardan más. |
| `--language` | `es` | Código de idioma, como `es` o `en`, o `auto` para que Whisper lo detecte. |
| `--title` | nombre del archivo | Título al principio del PDF. Con varios archivos, todos reciben el mismo título. |
| `--output` | junto al audio | Carpeta donde se guardan los PDF. Se crea si no existe. |

La primera vez que usas un modelo se descarga solo (entre 75 MB y 3 GB según el modelo). Después se lee del disco.

Formatos de audio admitidos: mp3, m4a, wav, flac, ogg, opus, aac, wma, aiff, webm, mp4, mkv, mov, avi, mpeg, amr.

### Página web

La página web transcribe uno o varios audios, uno detrás de otro, y te da un PDF y un documento de Word (DOCX) de cada uno para descargarlos. Tiene dos partes que se ejecutan en tu ordenador: un servidor, `decameron-web`, que ejecuta Whisper, y la página, en la carpeta `web`.

Se instalan una sola vez:

```bash
pip install -e ".[web]"
cd web
npm install
```

Después, cada vez que quieras usarla, arranca las dos partes desde la carpeta `web`, con el entorno virtual activado:

```bash
npm start
```

Arranca el servidor y la página a la vez, y Ctrl+C para los dos. También puedes arrancarlos por separado, en dos terminales: `decameron-web` para el servidor y `npm run dev`, desde la carpeta `web`, para la página.

El servidor usa el puerto 8000. Si lo ocupa otro programa, `npm start` toma el siguiente libre e indica cuál. Si los arrancas por separado, pon el mismo puerto en los dos, por ejemplo `DECAMERON_PORT=8001 decameron-web` y `DECAMERON_PORT=8001 npm run dev`. La página usa siempre el puerto 5173, porque el navegador guarda la lista para esa dirección: si está ocupado, la página no arranca y lo indica.

Abre http://localhost:5173 y elige uno o varios archivos de audio, o arrástralos a la página. Van a una lista, a la que puedes añadir más y de la que puedes quitar los que no hayan empezado. Elige el modelo y el idioma (**Detectar automáticamente**, la opción por defecto, deja que Whisper detecte el idioma de cada audio; también puedes elegir cualquiera de los 100 que admite, escribiendo parte de su nombre para encontrarlo), que valen para todos los audios de la lista. Con un solo audio también puedes darle un título al PDF; con varios, cada PDF lleva el nombre de su audio. Después pulsa **Transcribir**.

Los audios se transcriben uno detrás de otro. Del que está en marcha, la página indica qué está haciendo (cargar el modelo, detectar el idioma o transcribir). El texto que reconoce Whisper, cada segmento con su momento en el audio, queda plegado en **Ver el texto**, que puedes abrir en cualquier momento, también mientras se transcribe. Cuando un audio termina, su fila muestra dos enlaces, para descargar su PDF y su documento de Word. Dentro de **Ver el texto** hay también un reproductor del audio. Su propio botón de reproducir reproduce el audio entero; el botón con la hora de un segmento reproduce solo ese segmento y se para al llegar a su fin (púlsalo otra vez para pausar). Cuando un audio termina, las horas de los segmentos se mueven al centro del silencio entre la última palabra de un segmento y la primera del siguiente, para que cada segmento se pare en una pausa; para ello se usan las horas por palabra de Whisper, que hacen la transcripción algo más lenta. Donde Whisper parte una frase sin pausa en medio, puede oírse el comienzo de la palabra siguiente. Si un audio falla o no tiene voz, su fila dice por qué y la lista sigue con el siguiente. **Cancelar** detiene el audio en marcha y el resto de la lista; se quedan en ella y se transcriben la próxima vez que pulses **Transcribir**. **Vaciar lista** la deja vacía.

Cuando hay dos o más audios terminados, **Descargar todos** descarga juntos el PDF y el documento de Word de cada uno en un solo archivo zip con la fecha del día, como `decameron-2026-11-30.zip`. El botón se activa cuando todos los audios de la lista se han transcrito. Si dos audios de carpetas distintas se llaman igual, los documentos del segundo entran en el zip como `nota (2).pdf` y `nota (2).docx`.

La lista se guarda en el navegador (IndexedDB), así que sigue ahí al recargar o cerrar la página: cada audio, su estado, su texto, su PDF y su documento de Word. Un audio que se estaba transcribiendo vuelve como cancelado. Quitar un audio o **Vaciar lista** lo borra también del navegador. La página recuerda además el modelo y el idioma que elegiste; el título no se guarda. Todo esto se queda solo en ese navegador y en ese ordenador. Si eliges un audio que ya está en la lista, la página lo avisa y no lo añade otra vez. Si se añadió en otra pestaña, aparece con su texto y su PDF; si se está transcribiendo allí, la página solo lo avisa. Si el navegador no deja guardar, la página funciona como antes y avisa de que no se ha podido guardar la lista.

Al arrancar, el servidor carga el modelo por defecto y mantiene en memoria el último que se ha usado, así la siguiente transcripción empieza en el acto. Si eliges otro modelo, lo sustituye.

El PDF es el mismo que crea el comando, con la misma cabecera y la fecha propia del audio. El documento de Word lleva la misma cabecera y los mismos párrafos que el PDF. Solo lo crea la página; el comando da un PDF. El servidor no conserva nada: guarda el audio y los dos documentos en una carpeta temporal y los borra en cuanto los ha enviado o se cancela la transcripción.

El servidor solo acepta conexiones desde tu propio ordenador (`127.0.0.1`) y transcribe un audio cada vez: la página se los envía de uno en uno y, si ya hay una transcripción en marcha en otra pestaña, lo indica.

### Pruebas

```bash
pip install -e ".[dev]"
pytest -q
```

Para comprobar la página web, desde la carpeta `web`:

```bash
npm run lint
npm test
npm run build
```
