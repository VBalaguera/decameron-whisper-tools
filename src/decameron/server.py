import asyncio
import base64
import importlib.util
import json
import os
import re
import shutil
import sys
import tempfile
import threading
from collections.abc import Callable, Sequence
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse

from decameron.engine import AUDIO_EXTENSIONS, DEFAULT_MODEL, MODELS
from decameron.languages import LANGUAGE_NAMES
from decameron.transcribe import output_path
from decameron.worker import MARKER

AUTO = "auto"
HOST = "127.0.0.1"
PORT = 8000
COMMAND = (sys.executable, "-m", "decameron.worker")
SEGMENT = re.compile(r"^\[(\S+) --> (\S+)\](.*)$")
STOPPED = "El proceso de transcripción se ha detenido de forma inesperada."


def event(kind: str, **fields: str) -> str:
    return json.dumps({"type": kind, **fields}, ensure_ascii=False) + "\n"


class Worker:
    def __init__(self, command: Sequence[str]) -> None:
        self.command = command
        self.model = DEFAULT_MODEL
        self.starting: asyncio.Task | None = None

    def start(self, model: str) -> None:
        self.stop()
        self.model = model
        self.lines: asyncio.Queue[str | None] = asyncio.Queue()
        self.loaded = asyncio.Event()
        self.ended = asyncio.Event()
        self.starting = asyncio.get_running_loop().create_task(
            self.spawn(model, self.lines, self.loaded, self.ended)
        )

    async def spawn(
        self, model: str, lines: asyncio.Queue, loaded: asyncio.Event, ended: asyncio.Event
    ) -> asyncio.subprocess.Process:
        process = await asyncio.create_subprocess_exec(
            *self.command,
            model,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            env={**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8"},
        )
        self.reader = asyncio.get_running_loop().create_task(self.read(process, lines, loaded, ended))
        return process

    @staticmethod
    async def read(
        process: asyncio.subprocess.Process, lines: asyncio.Queue, loaded: asyncio.Event, ended: asyncio.Event
    ) -> None:
        async for raw in process.stdout:
            line = raw.decode("utf-8", errors="replace").strip()
            if line.startswith(MARKER) and "loaded" in json.loads(line[len(MARKER):]):
                loaded.set()
            else:
                await lines.put(line)
        ended.set()
        await lines.put(None)

    def dead(self) -> bool:
        if self.starting is None:
            return True
        if not self.starting.done():
            return False
        return self.starting.cancelled() or self.starting.exception() is not None or self.ended.is_set()

    async def process(self, model: str) -> asyncio.subprocess.Process:
        if self.dead() or (model != self.model and not self.loaded.is_set()):
            self.start(model)
        process = await self.starting
        self.model = model
        return process

    @staticmethod
    def kill(task: asyncio.Task) -> None:
        if not task.cancelled() and task.exception() is None and task.result().returncode is None:
            task.result().kill()

    def stop(self) -> None:
        if self.starting is None:
            return
        if self.starting.done():
            self.kill(self.starting)
        else:
            self.starting.add_done_callback(self.kill)

    def restart(self) -> None:
        self.start(self.model)

    async def close(self) -> None:
        if self.starting is None:
            return
        await asyncio.wait([self.starting])
        self.kill(self.starting)


class TranscriptionStream(StreamingResponse):
    def __init__(self, worker: Worker, job: dict, audio: Path, release: Callable[[], None]) -> None:
        self.worker = worker
        self.job = job
        self.audio = audio
        self.release = release
        self.running = False
        super().__init__(self.events(), media_type="application/x-ndjson")

    async def events(self):
        try:
            process = await self.worker.process(self.job["model"])
        except OSError as e:
            yield event("error", message=f"No se puede iniciar el proceso de transcripción: {e}")
            return
        lines = self.worker.lines
        if not self.worker.loaded.is_set():
            yield event("status", stage="loading")
        self.running = True
        try:
            process.stdin.write(json.dumps(self.job).encode("utf-8") + b"\n")
            await process.stdin.drain()
        except (BrokenPipeError, ConnectionResetError):
            yield event("error", message=STOPPED)
            return
        while (line := await lines.get()) is not None:
            if line.startswith(MARKER):
                report = json.loads(line[len(MARKER):])
                if "loading" in report:
                    yield event("status", stage="loading")
                elif "ready" in report:
                    yield event("status", stage="detecting" if self.job["language"] is None else "transcribing")
                else:
                    self.running = False
                    yield self.result(report)
                    return
            elif line.startswith("Detected language"):
                yield event("status", stage="transcribing")
            elif match := SEGMENT.match(line):
                start, end, text = match.groups()
                yield event("segment", start=start, end=end, text=text.strip())
        yield event("error", message=STOPPED)

    def result(self, report: dict) -> str:
        name = self.audio.name
        if "error" in report:
            return event("error", message=f"Error al transcribir '{name}': {report['error']}")
        if not report["saved"]:
            return event("error", message=f"No se ha encontrado voz en '{name}'.")
        pdf = output_path(self.audio, None)
        files = {"pdf": pdf, "docx": pdf.with_suffix(".docx")}
        data = {
            kind: base64.b64encode(path.read_bytes()).decode("ascii")
            for kind, path in files.items()
            if kind == "pdf" or path.is_file()
        }
        return event("done", **data, segments=report.get("segments", []))

    async def __call__(self, scope, receive, send) -> None:
        try:
            await super().__call__(scope, receive, send)
        finally:
            if self.running:
                self.worker.restart()
            shutil.rmtree(self.audio.parent, ignore_errors=True)
            self.release()


def create_app(command: Sequence[str] = COMMAND) -> FastAPI:
    worker = Worker(command)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        worker.start(DEFAULT_MODEL)
        yield
        await worker.close()

    app = FastAPI(title="Decameron", lifespan=lifespan)
    app.state.worker = worker
    lock = threading.Lock()

    @app.get("/api/options")
    def options() -> dict:
        return {
            "models": list(MODELS),
            "model": DEFAULT_MODEL,
            "languages": [{"code": code, "name": name} for code, name in LANGUAGE_NAMES.items()],
            "language": AUTO,
        }

    @app.post("/api/transcribe")
    async def transcribe(
        audio: Annotated[UploadFile, File()],
        model: Annotated[str, Form()] = DEFAULT_MODEL,
        language: Annotated[str, Form()] = AUTO,
        title: Annotated[str, Form()] = "",
        last_modified: Annotated[int | None, Form()] = None,
    ) -> StreamingResponse:
        if model not in MODELS:
            raise HTTPException(400, f"Modelo desconocido: '{model}'.")
        name = Path(audio.filename or "").name
        if name in ("", ".."):
            raise HTTPException(400, "El archivo de audio no tiene un nombre válido.")
        if Path(name).suffix.lower() not in AUDIO_EXTENSIONS:
            raise HTTPException(400, f"'{name}' no es un archivo de audio admitido.")
        requested = language.strip().lower()
        if requested not in ("", AUTO) and requested not in LANGUAGE_NAMES:
            raise HTTPException(400, f"Idioma desconocido: '{language}'.")
        if not lock.acquire(blocking=False):
            raise HTTPException(409, "Ya hay una transcripción en marcha.")
        folder = Path(tempfile.mkdtemp())
        try:
            path = folder / name
            with path.open("wb") as target:
                await run_in_threadpool(shutil.copyfileobj, audio.file, target)
            if last_modified is not None:
                seconds = last_modified / 1000
                os.utime(path, (seconds, seconds))
        except BaseException:
            shutil.rmtree(folder, ignore_errors=True)
            lock.release()
            raise
        job = {
            "audio": str(path),
            "model": model,
            "language": None if requested in ("", AUTO) else requested,
            "title": title.strip() or None,
        }
        return TranscriptionStream(worker, job, path, lock.release)

    return app


def chosen_port() -> int:
    value = os.environ.get("DECAMERON_PORT") or str(PORT)
    if not value.isdecimal() or not 1 <= int(value) <= 65535:
        sys.exit(f"Error: DECAMERON_PORT must be a number between 1 and 65535, not '{value}'.")
    return int(value)


def main() -> None:
    if importlib.util.find_spec("docx") is None:
        sys.exit("Error: python-docx is not installed. Run: pip install -e \".[web]\"")
    import uvicorn

    port = chosen_port()
    print(f"Decameron web server on http://{HOST}:{port}", flush=True)
    uvicorn.run(create_app(), host=HOST, port=port)


if __name__ == "__main__":
    main()
