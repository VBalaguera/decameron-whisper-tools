import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace

import numpy as np

from decameron.engine import Transcription, WhisperEngine, default_prompt
from decameron.segments import Segment


class FakeWhisperModel:
    def __init__(self, result):
        self.result = result
        self.device = SimpleNamespace(type="cpu")
        self.calls = []

    def transcribe(self, audio, **options):
        self.calls.append((audio, options))
        return self.result


def fake_whisper(monkeypatch, result):
    model = FakeWhisperModel(result)
    loads = []
    module = ModuleType("whisper")

    def load_model(name, download_root=None):
        loads.append((name, download_root))
        return model

    module.load_model = load_model
    module.load_audio = lambda path: np.zeros(16000 * 5, dtype=np.float32)
    monkeypatch.setitem(sys.modules, "whisper", module)
    return model, loads


def test_transcribe_keeps_text_segments_only(monkeypatch):
    result = {
        "segments": [
            {"start": 1.004, "end": 2.0, "text": "  Hola  "},
            {"start": 2.0, "end": 3.0, "text": "   "},
        ],
        "language": "es",
    }
    fake_whisper(monkeypatch, result)

    transcription = WhisperEngine().transcribe(Path("nota.m4a"), model="tiny")

    assert transcription == Transcription([Segment(1.0, 2.0, "Hola")], "es")


def test_transcribe_passes_options_to_whisper(monkeypatch):
    model, _ = fake_whisper(monkeypatch, {"segments": [], "language": "en"})

    WhisperEngine().transcribe(Path("nota.m4a"), model="tiny", language=None, prompt="Hola", verbose=True)

    audio, options = model.calls[0]
    assert isinstance(audio, np.ndarray)
    assert options == {"language": None, "initial_prompt": "Hola", "fp16": False, "verbose": True, "word_timestamps": True}


def test_model_is_loaded_once_and_in_the_download_folder(monkeypatch):
    _, loads = fake_whisper(monkeypatch, {"segments": [], "language": "es"})
    engine = WhisperEngine(download_root=Path("/modelos"))

    engine.transcribe(Path("a.m4a"), model="tiny")
    engine.transcribe(Path("b.m4a"), model="tiny")

    assert loads == [("tiny", "/modelos")]


def test_default_prompt_by_language():
    assert default_prompt("es").startswith("Hola")
    assert default_prompt("ES") == default_prompt("es")
    assert default_prompt("fr") is None
    assert default_prompt(None) is None
