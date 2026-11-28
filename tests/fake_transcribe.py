import json
import os
import sys
import time
from pathlib import Path

from conftest import SAMPLE_SEGMENTS
from decameron import worker
from decameron.engine import Transcription

RECORD = Path(sys.argv.pop(1))
SLOW = "lento" in sys.argv
if SLOW:
    sys.argv.remove("lento")


def note(**fields):
    with RECORD.open("a") as record:
        record.write(json.dumps({**fields, "pid": os.getpid()}) + "\n")


def timestamp(seconds):
    return f"{int(seconds // 60):02d}:{seconds % 60:06.3f}"


class PrintingEngine:
    def load(self, model):
        note(load=model)
        if SLOW:
            time.sleep(1)

    def transcribe(self, audio, model, language, prompt, verbose):
        note(audio=str(audio), model=model, language=language)
        if audio.stem == "fallo":
            raise RuntimeError("out of memory")
        if audio.stem == "raro":
            raise KeyError("segments")
        if language is None:
            print("Detecting language using up to the first 30 seconds. Use `--language` to specify the language")
            print("Detected language: English")
        segments = [] if audio.stem == "silencio" else SAMPLE_SEGMENTS
        for segment in segments:
            print(f"[{timestamp(segment.start)} --> {timestamp(segment.end)}]  {segment.text}")
            if audio.stem == "espera":
                time.sleep(60)
        return Transcription(segments, "en")


if __name__ == "__main__":
    worker.WhisperEngine = PrintingEngine
    sys.exit(worker.main())
