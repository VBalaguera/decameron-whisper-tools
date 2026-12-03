import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from decameron.engine import WhisperEngine

pytestmark = [
    pytest.mark.slow,
    pytest.mark.skipif(
        sys.platform != "darwin" or shutil.which("say") is None or shutil.which("ffmpeg") is None,
        reason="needs macOS (say) and ffmpeg",
    ),
]


def test_tiny_model_transcribes_spoken_english(tmp_path: Path):
    audio = tmp_path / "hello.aiff"
    subprocess.run(["say", "-o", str(audio), "This is a test of the transcription."], check=True)

    transcription = WhisperEngine().transcribe(audio, model="tiny", language="en")

    text = " ".join(segment.text for segment in transcription.segments).lower()
    assert "test" in text
