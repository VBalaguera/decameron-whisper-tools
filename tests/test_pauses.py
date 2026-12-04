import numpy as np

from decameron.pauses import SAMPLE_RATE, frame_levels, middle_of_pause, snap_to_pauses
from decameron.segments import Segment


def speech(*spans, seconds=6.0, noise=0.0):
    audio = np.random.default_rng(1).normal(0, noise, int(SAMPLE_RATE * seconds)).astype(np.float32)
    for start, end in spans:
        times = np.arange(int(SAMPLE_RATE * start), int(SAMPLE_RATE * end))
        audio[times] += 0.5 * np.sin(2 * np.pi * 220 * times / SAMPLE_RATE)
    return audio


def test_frame_levels_are_quiet_in_silence_and_loud_in_speech():
    levels = frame_levels(speech((1.0, 2.0)))
    assert levels[10] == 0
    assert levels[75] > 0.3


def test_middle_of_pause_finds_the_middle_of_the_silence():
    levels = frame_levels(speech((0.0, 2.0), (2.4, 4.0)))
    assert 2.15 <= middle_of_pause(levels, 1.9, 2.5) <= 2.25


def test_middle_of_pause_works_with_background_noise():
    levels = frame_levels(speech((0.0, 2.0), (2.4, 4.0), noise=0.002))
    assert 2.15 <= middle_of_pause(levels, 1.9, 2.5) <= 2.25


def test_middle_of_pause_needs_some_audio():
    assert middle_of_pause(np.zeros(0), 1.0, 2.0) is None


def test_the_cut_goes_between_the_last_word_and_the_next_one():
    audio = speech((0.0, 2.0), (2.4, 2.8), (3.1, 5.0))
    segments = [Segment(0.0, 2.02, "Primera frase."), Segment(2.38, 5.0, "Segunda, frase.")]

    snapped = snap_to_pauses(segments, audio)

    assert 2.15 <= snapped[0].end <= 2.25
    assert snapped[1].start == snapped[0].end
    assert [segment.text for segment in snapped] == ["Primera frase.", "Segunda, frase."]


def test_first_start_last_end_and_long_pauses_stay_as_they_are():
    audio = speech((0.3, 2.0), (4.0, 5.5))
    segments = [Segment(0.3, 2.0, "Antes de la pausa."), Segment(4.0, 5.5, "Después.")]

    assert snap_to_pauses(segments, audio) == segments


def test_a_split_without_a_pause_stays_close_to_the_words():
    audio = speech((0.0, 4.0))
    segments = [Segment(0.0, 2.0, "Una frase"), Segment(2.0, 4.0, "partida.")]

    snapped = snap_to_pauses(segments, audio)

    assert abs(snapped[0].end - 2.0) <= 0.12
    assert snapped[0].start == 0.0 and snapped[1].end == 4.0

