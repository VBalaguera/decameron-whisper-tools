import base64
import io
import json
import os
import socket
import sys
import tempfile
import threading
import time
from datetime import datetime
from pathlib import Path

import httpx2
import pytest
import uvicorn
from docx import Document
from fastapi.testclient import TestClient
from pypdf import PdfReader

from decameron.engine import DEFAULT_MODEL, MODELS
from decameron.server import create_app, main

FAKE_WORKER = Path(__file__).with_name("fake_transcribe.py")


@pytest.fixture
def record(tmp_path):
    return tmp_path / "record.jsonl"


@pytest.fixture
def app(record):
    return create_app([sys.executable, str(FAKE_WORKER), str(record)])


def wait_until(condition):
    deadline = time.monotonic() + 5
    while not condition():
        if time.monotonic() > deadline:
            return False
        time.sleep(0.05)
    return True


def model_loaded(app):
    return app.state.worker.loaded.is_set()


@pytest.fixture
def client(app):
    with TestClient(app) as running:
        assert wait_until(lambda: model_loaded(app))
        yield running


def upload(name="nota.m4a"):
    return {"audio": (name, b"audio", "audio/mp4")}


def post(client, name="nota.m4a", **data):
    return client.post("/api/transcribe", files=upload(name), data={"language": "es", **data})


def events(response):
    return [json.loads(line) for line in response.text.splitlines()]


def stages(received):
    return [item["stage"] for item in received if item["type"] == "status"]


def pdf_text(last_event):
    assert last_event["type"] == "done"
    return PdfReader(io.BytesIO(base64.b64decode(last_event["pdf"]))).pages[0].extract_text()


def docx_text(last_event):
    document = Document(io.BytesIO(base64.b64decode(last_event["docx"])))
    cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
    return "\n".join(cells + [paragraph.text for paragraph in document.paragraphs])


def recorded(record, key):
    if not record.exists():
        return []
    return [item for item in map(json.loads, record.read_text().splitlines()) if key in item]


def test_transcribe_streams_stages_segments_and_pdf_with_audio_date(client, record):
    date = datetime(2026, 10, 12, 9, 30)
    response = post(client, model="tiny", language="auto", last_modified=str(int(date.timestamp() * 1000)))
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/x-ndjson"
    received = events(response)
    assert received[:3] == [
        {"type": "status", "stage": "loading"},
        {"type": "status", "stage": "detecting"},
        {"type": "status", "stage": "transcribing"},
    ]
    assert received[3:6] == [
        {"type": "segment", "start": "00:00.000", "end": "00:03.000", "text": "Hola, buenos días."},
        {"type": "segment", "start": "00:03.000", "end": "00:06.000", "text": "Hoy vamos a probar la herramienta."},
        {"type": "segment", "start": "00:09.000", "end": "00:12.000", "text": "Después de una pausa larga, seguimos."},
    ]
    assert received[6]["segments"] == [{key: value for key, value in item.items() if key != "type"} for item in received[3:6]]
    assert recorded(record, "audio")[-1]["model"] == "tiny"
    for text in (pdf_text(received[6]), docx_text(received[6])):
        for expected in ["nota", "nota.m4a", "2026-10-12 09:30", "tiny", "inglés (detectado)", "Hola, buenos días."]:
            assert expected in text


def test_the_pdf_arrives_when_the_word_document_fails(client):
    last = events(post(client, title="Título\x01"))[-1]
    assert last["type"] == "done"
    assert "docx" not in last
    assert "Hola, buenos días." in pdf_text(last)


def test_the_model_stays_loaded_between_transcriptions(client, record):
    assert stages(events(post(client))) == ["transcribing"]
    assert stages(events(post(client, model="tiny"))) == ["loading", "transcribing"]
    assert stages(events(post(client, model="tiny"))) == ["transcribing"]
    assert [item["load"] for item in recorded(record, "load")] == [DEFAULT_MODEL, "tiny"]
    assert len({item["pid"] for item in recorded(record, "pid")}) == 1


def test_transcribe_says_the_model_is_loading_while_the_worker_starts(record):
    slow = create_app([sys.executable, str(FAKE_WORKER), str(record), "lento"])
    with TestClient(slow) as client:
        received = events(post(client))
    assert stages(received) == ["loading", "transcribing"]
    assert received[-1]["type"] == "done"


def test_choosing_another_model_while_loading_restarts_the_worker_with_it(record):
    slow = create_app([sys.executable, str(FAKE_WORKER), str(record), "lento"])
    with TestClient(slow) as client:
        received = events(post(client, model="tiny"))
    assert stages(received) == ["loading", "transcribing"]
    assert received[-1]["type"] == "done"
    transcribed = recorded(record, "audio")[-1]
    assert [item["load"] for item in recorded(record, "load") if item["pid"] == transcribed["pid"]] == ["tiny"]


def test_transcribe_rejects_bad_requests(client, record):
    assert post(client, "notas.txt").status_code == 400
    assert post(client, "..").status_code == 400
    assert post(client, model="huge").status_code == 400
    unknown = post(client, language="klingon")
    assert unknown.status_code == 400
    assert unknown.json()["detail"] == "Idioma desconocido: 'klingon'."
    assert recorded(record, "audio") == []


def test_transcribe_reports_no_speech_and_errors(client):
    assert events(post(client, "silencio.m4a"))[-1] == {
        "type": "error",
        "message": "No se ha encontrado voz en 'silencio.m4a'.",
    }
    assert events(post(client, "fallo.m4a"))[-1] == {
        "type": "error",
        "message": "Error al transcribir 'fallo.m4a': out of memory",
    }
    assert events(post(client))[-1]["type"] == "done"


def test_an_unexpected_error_keeps_the_worker_and_its_model(client, record):
    assert events(post(client, "raro.m4a"))[-1] == {
        "type": "error",
        "message": "Error al transcribir 'raro.m4a': 'segments'",
    }
    received = events(post(client))
    assert stages(received) == ["transcribing"]
    assert received[-1]["type"] == "done"
    assert len(recorded(record, "load")) == 1
    assert len({item["pid"] for item in recorded(record, "pid")}) == 1


def test_a_worker_that_dies_while_idle_is_started_again(app, client, record):
    first = recorded(record, "load")[-1]["pid"]
    os.kill(first, 9)
    assert wait_until(lambda: app.state.worker.ended.is_set())
    received = events(post(client))
    assert stages(received) == ["loading", "transcribing"]
    assert received[-1]["type"] == "done"
    assert recorded(record, "audio")[-1]["pid"] != first


def test_a_worker_that_cannot_start_is_tried_again(tmp_path, record):
    python = tmp_path / "python"
    with TestClient(create_app([str(python), str(FAKE_WORKER), str(record)])) as client:
        failed = events(post(client))
        assert len(failed) == 1
        assert failed[0]["type"] == "error"
        assert failed[0]["message"].startswith("No se puede iniciar el proceso de transcripción:")
        python.write_text(f'#!/bin/sh\nexec "{sys.executable}" "$@"\n')
        python.chmod(0o755)
        received = events(post(client))
    assert stages(received) == ["loading", "transcribing"]
    assert received[-1]["type"] == "done"


def test_options_returns_models_and_defaults(client):
    response = client.get("/api/options")
    assert response.status_code == 200
    options = response.json()
    assert options["models"] == list(MODELS)
    assert options["model"] == DEFAULT_MODEL
    assert options["language"] == "auto"
    assert len(options["languages"]) == 100
    assert {"code": "es", "name": "español"} in options["languages"]
    assert {"code": "eu", "name": "euskera"} in options["languages"]


def test_transcribe_deletes_the_temporary_folder(client, record):
    assert events(post(client))[-1]["type"] == "done"
    audio = Path(recorded(record, "audio")[-1]["audio"])
    assert not audio.parent.exists()


def test_transcribe_keeps_the_audio_inside_the_temporary_folder(client, record):
    assert events(post(client, "../../nota.m4a"))[-1]["type"] == "done"
    audio = Path(recorded(record, "audio")[-1]["audio"])
    assert audio.name == "nota.m4a"
    assert audio.parent.parent == Path(tempfile.gettempdir())


def test_transcribe_checks_last_modified_only_when_given(client):
    assert events(post(client))[-1]["type"] == "done"
    assert post(client, last_modified="abc").status_code == 422


def test_transcribe_accepts_language_codes_in_any_case(client, record):
    assert events(post(client, language="CA"))[-1]["type"] == "done"
    assert recorded(record, "audio")[-1]["language"] == "ca"
    assert "detecting" in stages(events(post(client, language="Auto")))
    assert recorded(record, "audio")[-1]["language"] is None


def test_transcribe_passes_title_and_language(client, record):
    received = events(post(client, model="tiny", language="es", title="Entrevista"))
    assert "detecting" not in stages(received)
    assert recorded(record, "audio")[-1]["language"] == "es"
    text = pdf_text(received[-1])
    assert "Entrevista" in text
    assert "Idioma: español" in text
    assert "detectado" not in text


@pytest.fixture
def server(app):
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    running = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
    thread = threading.Thread(target=running.run, kwargs={"sockets": [sock]}, daemon=True)
    thread.start()
    assert wait_until(lambda: running.started and model_loaded(app))
    yield f"http://127.0.0.1:{sock.getsockname()[1]}"
    running.should_exit = True
    thread.join(5)


def process_ended(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return True
    return False


def test_closing_the_connection_cancels_and_restarts_the_worker(app, server, record):
    with httpx2.Client(base_url=server, timeout=10) as http:
        with http.stream("POST", "/api/transcribe", files=upload("espera.m4a"), data={"model": "tiny"}) as response:
            lines = (json.loads(line) for line in response.iter_lines())
            assert next(item for item in lines if item["type"] == "segment")
            busy = http.post("/api/transcribe", files=upload())
            assert busy.status_code == 409
            assert busy.json()["detail"] == "Ya hay una transcripción en marcha."
        started = recorded(record, "audio")[-1]
        assert wait_until(lambda: process_ended(started["pid"]))
        assert wait_until(lambda: not Path(started["audio"]).parent.exists())
        assert wait_until(lambda: recorded(record, "load")[-1]["pid"] != started["pid"])
        assert recorded(record, "load")[-1]["load"] == "tiny"
        assert wait_until(lambda: model_loaded(app))
        again = http.post("/api/transcribe", files=upload(), data={"model": "tiny", "language": "es"})
        assert again.status_code == 200
        received = [json.loads(line) for line in again.text.splitlines()]
        assert stages(received) == ["transcribing"]
        assert received[-1]["type"] == "done"


@pytest.mark.parametrize(("value", "port"), [(None, 8000), ("", 8000), ("8011", 8011)])
def test_main_uses_the_port_in_decameron_port(monkeypatch, value, port):
    calls = []
    monkeypatch.setattr(uvicorn, "run", lambda app, **options: calls.append(options))
    if value is None:
        monkeypatch.delenv("DECAMERON_PORT", raising=False)
    else:
        monkeypatch.setenv("DECAMERON_PORT", value)
    main()
    assert calls == [{"host": "127.0.0.1", "port": port}]


@pytest.mark.parametrize("value", ["80O1", "0", "70000", "-1"])
def test_main_rejects_a_port_that_is_not_valid(monkeypatch, value):
    monkeypatch.setattr(uvicorn, "run", lambda app, **options: pytest.fail("the server started"))
    monkeypatch.setenv("DECAMERON_PORT", value)
    with pytest.raises(SystemExit, match="DECAMERON_PORT must be a number"):
        main()


def test_main_says_what_to_install_without_python_docx(monkeypatch):
    monkeypatch.setattr(uvicorn, "run", lambda app, **options: pytest.fail("the server started"))
    monkeypatch.setattr("importlib.util.find_spec", lambda name: None)
    with pytest.raises(SystemExit, match="python-docx is not installed"):
        main()
