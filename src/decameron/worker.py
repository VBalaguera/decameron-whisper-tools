import json
import sys
from collections.abc import Sequence
from pathlib import Path

from decameron.engine import WhisperEngine
from decameron.segments import timestamp
from decameron.transcribe import output_path, transcribe_to_pdf

MARKER = "DECAMERON "


def report(**fields) -> None:
    print(MARKER + json.dumps(fields, ensure_ascii=False), flush=True)


def main(argv: Sequence[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    engine = WhisperEngine()
    loaded = None
    if argv:
        try:
            engine.load(argv[0])
            loaded = argv[0]
        except Exception as e:
            print(f"Could not load the model '{argv[0]}': {e}", file=sys.stderr, flush=True)
        report(loaded=argv[0])
    for line in sys.stdin:
        job = json.loads(line)
        audio = Path(job["audio"])
        try:
            if job["model"] != loaded:
                report(loading=job["model"])
                engine = WhisperEngine()
                loaded = None
                engine.load(job["model"])
                loaded = job["model"]
            report(ready=True)
            output = output_path(audio, None)
            transcription = transcribe_to_pdf(
                engine, audio, output, job["model"], job["language"], job["title"], docx=output.with_suffix(".docx")
            )
        except Exception as e:
            report(error=str(e) or type(e).__name__)
        else:
            if transcription is None:
                report(saved=False)
            else:
                segments = [
                    {"start": timestamp(segment.start), "end": timestamp(segment.end), "text": segment.text}
                    for segment in transcription.segments
                ]
                report(saved=True, segments=segments)
    return 0


if __name__ == "__main__":
    sys.exit(main())
