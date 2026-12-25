"""'Under the Floor' - original adaptive tension loop, D phrygian colour, 96 BPM, 8 bars.

Five layers, one symbolic source. strings / ostinato / horn are rendered with FluidSynth;
pulse (percussion) and dread (synth) are rendered with Csound from the same note data.
At 96 BPM one beat is exactly 30000 samples at 48 kHz, one bar 120000 samples.
"""
from music21 import chord, instrument, key, meter, note, stream, tempo

TITLE = "Under the Floor"
BPM = 96
BARS = 8
BEATS_PER_BAR = 4
# intensity levels for adaptive playback: each level adds layers to the previous one
LEVELS = [["strings", "dread"], ["ostinato"], ["pulse"], ["horn"]]

STRINGS = [  # (chord, beats); a slow chromatic squeeze: Dm - Eb/D - Dm - Edim/D ...
    ("D3 A3 F4", 4), ("D3 A3 F4", 4), ("D3 Bb3 G4", 4), ("D3 A3 F4", 4),
    ("D3 Bb3 F4", 4), ("D3 Bb3 G4", 4), ("D3 G#3 F4", 4), ("D3 A3 E4", 2), ("D3 A3 C#4", 2),
]
OSTINATO = [  # eighth notes, one bar per entry
    "D2 D2 A2 D2 Eb2 D2 A2 D2", "D2 D2 A2 D2 F2 D2 Eb2 D2",
    "D2 D2 Bb2 D2 A2 D2 Eb2 D2", "D2 D2 A2 D2 F2 D2 Eb2 D2",
    "D2 D2 Bb2 D2 F2 D2 A2 D2", "D2 D2 Bb2 D2 G2 D2 Eb2 D2",
    "D2 D2 G#2 D2 F2 D2 Eb2 D2", "D2 D2 A2 D2 Bb2 A2 G#2 C#2",
]
HORN = {  # bar index -> (pitch or None, beats)
    2: [(None, 1), ("D4", 1), ("Eb4", 2)],
    3: [("D4", 3), (None, 1)],
    6: [(None, 1), ("F4", 1), ("G#4", 2)],
    7: [("A4", 2), ("C#4", 2)],
}
# percussion: MIDI-style pitches select the Csound voice. C2 low drum, D2 rim, F#2 tick
KICK, RIM, TICK = "C2", "D2", "F#2"


def _events(part_id, inst, events):
    """events: (offset in beats, pitches, length in beats, velocity)"""
    part = stream.Part(id=part_id)
    part.insert(0, inst)
    for offset, pitches, length, velocity in events:
        names = pitches.split()
        element = note.Note(names[0]) if len(names) == 1 else chord.Chord(names)
        element.quarterLength = length
        element.volume.velocity = velocity
        part.insert(offset, element)
    return part


def _strings():
    offset, events = 0, []
    for i, (names, beats) in enumerate(STRINGS):
        events.append((offset, names, beats, 46 + i * 3))
        offset += beats
    assert offset == BARS * BEATS_PER_BAR
    return events


def _ostinato():
    events = []
    for bar, line in enumerate(OSTINATO):
        for i, pitch in enumerate(line.split()):
            accent = 18 if i in (0, 4) else 0
            events.append((bar * 4 + i * .5, pitch, .5, 66 + accent + bar * 2))
    return events


def _horn():
    events = []
    for bar, notes in sorted(HORN.items()):
        beat = 0
        for pitch, length in notes:
            if pitch:
                events.append((bar * 4 + beat, pitch, length, 58 + bar * 4))
            beat += length
        assert beat == BEATS_PER_BAR
    return events


def _pulse():
    events = []
    for bar in range(BARS):
        start = bar * 4
        events += [(start, KICK, .25, 112), (start + 2.5, KICK, .25, 84)]
        if bar % 2:
            events.append((start + 3.5, KICK, .25, 70))
        events += [(start + i * .5, TICK, .25, 58 if i % 2 else 40) for i in range(8)]
        events.append((start + 3, RIM, .25, 74))
    events += [(31.25, RIM, .25, 60), (31.5, RIM, .25, 76), (31.75, RIM, .25, 92)]
    return sorted(events)


def _dread():
    # two long swells with a semitone clash that tightens into the loop point
    return [(0, "D3 A3", 16, 60), (16, "D3 Eb3 A3", 12, 80), (28, "D3 Eb3 G#3", 4, 100)]


def build_score():
    header = stream.Part(id="header")
    header.insert(0, tempo.MetronomeMark(number=BPM))
    header.insert(0, meter.TimeSignature("4/4"))
    header.insert(0, key.Key("d"))
    parts = {
        "strings": _events("strings", instrument.StringInstrument(), _strings()),
        "ostinato": _events("ostinato", instrument.Violoncello(), _ostinato()),
        "horn": _events("horn", instrument.Horn(), _horn()),
        "pulse": _events("pulse", instrument.Woodblock(), _pulse()),
        "dread": _events("dread", instrument.ElectricOrgan(), _dread()),
    }
    parts["strings"].getInstrument().midiProgram = 44   # Tremolo Strings
    score = stream.Score()
    for part in parts.values():
        score.insert(0, part)
    return score, header, parts
