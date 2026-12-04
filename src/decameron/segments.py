from collections.abc import Sequence
from dataclasses import dataclass

PAUSE_SECONDS = 1.5


@dataclass(frozen=True)
class Segment:
    start: float
    end: float
    text: str


def timestamp(seconds: float) -> str:
    milliseconds = round(seconds * 1000)
    hours, milliseconds = divmod(milliseconds, 3_600_000)
    minutes, milliseconds = divmod(milliseconds, 60_000)
    seconds, milliseconds = divmod(milliseconds, 1000)
    clock = f"{minutes:02d}:{seconds:02d}.{milliseconds:03d}"
    return f"{hours:02d}:{clock}" if hours else clock


@dataclass(frozen=True)
class SpokenWords:
    words: list[str]
    pause_after: frozenset[int]


def spoken_words(
    segments: Sequence[Segment], pause_seconds: float = PAUSE_SECONDS
) -> SpokenWords:
    words: list[str] = []
    pause_after: set[int] = set()
    for segment, following in zip(segments, [*segments[1:], None]):
        words.extend(segment.text.split())
        if words and following is not None and following.start - segment.end >= pause_seconds:
            pause_after.add(len(words) - 1)
    return SpokenWords(words, frozenset(pause_after))
