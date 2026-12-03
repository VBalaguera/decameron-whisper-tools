from collections.abc import Sequence

import numpy as np

from decameron.segments import Segment

SAMPLE_RATE = 16000
FRAME_SECONDS = 0.02
SEARCH_SECONDS = 0.1
LONG_PAUSE_SECONDS = 1.0
QUIET_FACTOR = 2.0
SILENCE_TOLERANCE = 1e-4


def frame_levels(audio: np.ndarray, rate: int = SAMPLE_RATE, frame: float = FRAME_SECONDS) -> np.ndarray:
    size = max(1, int(rate * frame))
    count = len(audio) // size
    frames = np.asarray(audio[: count * size], dtype=np.float64).reshape(count, size)
    return np.sqrt(np.mean(frames**2, axis=1))


def middle_of_pause(levels: np.ndarray, start: float, end: float, frame: float = FRAME_SECONDS) -> float | None:
    low = max(0, int(start / frame))
    high = min(len(levels), int(end / frame) + 1)
    if low >= high:
        return None
    window = levels[low:high]
    quiet = window <= window.min() * QUIET_FACTOR + SILENCE_TOLERANCE
    places = np.flatnonzero(quiet)
    target = (start + end) / 2 / frame - low
    nearest = int(places[np.argmin(np.abs(places + 0.5 - target))])
    left = nearest
    while left > 0 and quiet[left - 1]:
        left -= 1
    right = nearest
    while right < len(quiet) - 1 and quiet[right + 1]:
        right += 1
    return (low + (left + right) / 2 + 0.5) * frame


def snap_to_pauses(segments: Sequence[Segment], audio: np.ndarray, rate: int = SAMPLE_RATE) -> list[Segment]:
    levels = frame_levels(audio, rate)
    starts = [segment.start for segment in segments]
    ends = [segment.end for segment in segments]
    for index in range(len(segments) - 1):
        before, after = ends[index], starts[index + 1]
        if after - before >= LONG_PAUSE_SECONDS:
            continue
        point = middle_of_pause(levels, min(before, after) - SEARCH_SECONDS, max(before, after) + SEARCH_SECONDS)
        if point is not None:
            ends[index] = starts[index + 1] = point
    return [
        Segment(round(start, 2), round(max(start, end), 2), segment.text)
        for segment, start, end in zip(segments, starts, ends)
    ]
