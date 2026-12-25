"""'Lantern Water' - original calm loop, D major, 72 BPM, 16 bars (A 1-8, B 9-16).

The symbolic source. Bar 16 ends on the dominant so the piece loops back into bar 1.
At 72 BPM one beat is exactly 40000 samples at 48 kHz.
"""
from music21 import chord, instrument, key, meter, note, stream, tempo

TITLE = "Lantern Water"
BPM = 72
BARS = 16
BEATS_PER_BAR = 4

# (pitch or None for a rest, length in beats), one list per bar
MELODY = [
    [("F#5", 2), ("E5", 1), ("D5", 1)],
    [("F#5", 1.5), ("E5", .5), ("D5", 2)],
    [("B4", 1), ("D5", 1), ("F#5", 2)],
    [("E5", 3), (None, 1)],
    [("A5", 2), ("F#5", 1), ("E5", 1)],
    [("D5", 1.5), ("E5", .5), ("F#5", 1), ("D5", 1)],
    [("E5", 1), ("G5", 1), ("F#5", 1), ("D5", 1)],
    [("D5", 2), ("C#5", 2)],
    [("D5", 1), ("F#5", 1), ("A5", 2)],
    [("A5", 1), ("E5", 1), ("C#5", 2)],
    [("B4", 1), ("D5", 1), ("G5", 2)],
    [("F#5", 3), ("E5", 1)],
    [("G5", 1.5), ("F#5", .5), ("E5", 1), ("B4", 1)],
    [("D5", 2), ("F#5", 2)],
    [("B4", 1), ("D5", 1), ("F#5", 1), ("E5", 1)],
    [("E5", 2), (None, 2)],
]
# string voicings: (pitches, beats); voices move mostly by step or stay
STRINGS = [
    [("A3 C#4 F#4", 4)], [("A3 D4 F#4", 4)], [("B3 D4 F#4", 4)], [("G3 D4 E4", 4)],
    [("A3 C#4 F#4", 4)], [("B3 D4 F#4", 4)], [("B3 D4 F#4", 4)], [("G3 D4 E4", 2), ("G3 C#4 E4", 2)],
    [("A3 D4 F#4", 4)], [("A3 C#4 E4", 4)], [("B3 D4 F#4", 4)], [("A3 D4 F#4", 4)],
    [("G3 B3 D4", 4)], [("A3 B3 D4", 4)], [("B3 D4 F#4", 4)], [("A3 D4 E4", 2), ("A3 C#4 E4", 2)],
]
BASS = [
    [("D2", 4)], [("B1", 4)], [("G1", 4)], [("A1", 4)],
    [("F#2", 4)], [("G2", 4)], [("E2", 4)], [("A1", 4)],
    [("B1", 4)], [("F#2", 4)], [("G2", 4)], [("F#2", 4)],
    [("E2", 4)], [("B1", 4)], [("G1", 4)], [("A1", 4)],
]
# piano: eight eighth notes per bar, rising and falling through the chord
PIANO = [
    "D3 A3 C#4 E4 F#4 E4 C#4 A3", "B2 F#3 A3 D4 F#4 D4 A3 F#3", "G2 D3 F#3 B3 D4 B3 F#3 D3",
    "A2 E3 G3 D4 E4 D4 G3 E3", "F#2 D3 A3 C#4 D4 C#4 A3 D3", "G2 D3 F#3 B3 D4 B3 F#3 D3",
    "E2 B2 G3 D4 F#4 D4 G3 B2", "A2 E3 G3 D4 A2 E3 G3 C#4",
    "B2 F#3 A3 D4 F#4 D4 A3 F#3", "F#2 C#3 A3 C#4 E4 C#4 A3 C#3", "G2 D3 B3 D4 F#4 D4 B3 D3",
    "F#2 D3 A3 D4 F#4 D4 A3 D3", "E2 B2 G3 B3 D4 B3 G3 B2", "B2 F#3 A3 B3 D4 B3 A3 F#3",
    "G2 D3 F#3 B3 D4 B3 F#3 D3", "A2 E3 A3 D4 A2 E3 G3 C#4",
]


def _part(part_id, program_instrument, bars, velocity, accent=0):
    part = stream.Part(id=part_id)
    part.insert(0, program_instrument)
    for bar_index, events in enumerate(bars):
        beat = 0.0
        # a gentle swell towards the middle of each eight-bar phrase
        swell = 6 - abs((bar_index % 8) - 4) * 2
        for pitches, length in events:
            if pitches is not None:
                names = pitches.split()
                element = note.Note(names[0]) if len(names) == 1 else chord.Chord(names)
                element.quarterLength = length
                element.volume.velocity = velocity + swell + (accent if beat == 0 else 0)
                part.insert(bar_index * BEATS_PER_BAR + beat, element)
            beat += length
        assert beat == BEATS_PER_BAR, (part_id, bar_index + 1, beat)
    return part


def build_score():
    assert len(MELODY) == len(STRINGS) == len(BASS) == len(PIANO) == BARS
    piano = [[(p, .5) for p in bar.split()] for bar in PIANO]
    score = stream.Score()
    header = stream.Part(id="header")
    header.insert(0, tempo.MetronomeMark(number=BPM))
    header.insert(0, meter.TimeSignature("4/4"))
    header.insert(0, key.Key("D"))
    parts = {
        "flute": _part("flute", instrument.Flute(), MELODY, 68, 4),
        "piano": _part("piano", instrument.Piano(), piano, 46, 8),
        "strings": _part("strings", instrument.StringInstrument(), STRINGS, 44),
        "cello": _part("cello", instrument.Violoncello(), BASS, 54),
    }
    parts["strings"].getInstrument().midiProgram = 48   # String Ensemble 1
    for part in parts.values():
        score.insert(0, part)
    return score, header, parts
