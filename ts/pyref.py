"""Python twin of the TypeScript operations (baseline for AC-12).

    pyref.py task <out>          the representative job
    pyref.py describe <wav>...   analysis only
    pyref.py midi <mid>...       MIDI parse only
    pyref.py fixtures <out>      write synthetic 24-bit fixtures
"""
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

REPO = Path(__file__).resolve().parents[1]
TOOLS = REPO / ".tools"


def find(tool, name):
    hits = list((TOOLS / tool).rglob(name))
    assert len(hits) == 1, (name, hits)
    return str(hits[0])


def peak_hz(channel, rate, size=65536):
    x = np.zeros(size)
    n = min(size, len(channel))
    x[:n] = channel[:n]
    x *= 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(size) / (size - 1))
    mag = np.abs(np.fft.rfft(x))
    k = 1 + int(np.argmax(mag[1:size // 2]))
    a, b, c = np.log(mag[k - 1:k + 2] + 1e-30)
    return float((k + 0.5 * (a - c) / (a - 2 * b + c)) * rate / size)


def describe(path):
    data, rate = sf.read(path, dtype="float64", always_2d=True)
    return {"frames": len(data), "channels": data.shape[1], "rate": rate,
            "peak": [float(np.abs(c).max()) for c in data.T],
            "rms": [float(np.sqrt((c ** 2).mean())) for c in data.T],
            "spectral_peak_hz": peak_hz(data[:, 0], rate)}


def midi_summary(path):
    from music21 import midi
    mf = midi.MidiFile()
    mf.open(str(path))
    mf.read()
    mf.close()
    notes, tempos, programs, signatures, keys = [], [], [], [], 0
    for track in mf.tracks:
        tick, active, program, channel_used = 0, {}, 0, None
        for ev in track.events:
            if ev.isDeltaTime():
                tick += ev.time
            elif ev.isNoteOn():
                active.setdefault((ev.channel, ev.pitch), []).append((tick, ev.velocity))
            elif ev.isNoteOff():
                start, velocity = active[(ev.channel, ev.pitch)].pop(0)
                notes.append([start, tick - start, ev.pitch, velocity, ev.channel - 1])
                channel_used = ev.channel - 1
            elif ev.type == midi.ChannelVoiceMessages.PROGRAM_CHANGE:
                program = ev.data if isinstance(ev.data, int) else ev.data[0]
            elif ev.type == midi.MetaEvents.SET_TEMPO:
                tempos.append(round(60_000_000 / int.from_bytes(ev.data, "big"), 3))
            elif ev.type == midi.MetaEvents.TIME_SIGNATURE:
                signatures.append([ev.data[0], 2 ** ev.data[1]])
            elif ev.type == midi.MetaEvents.KEY_SIGNATURE:
                keys += 1
        if channel_used is not None:
            programs.append([channel_used, program])
    notes.sort(key=lambda n: (n[0], n[4], n[2]))
    return {"ppq": mf.ticksPerQuarterNote, "tempos_bpm": tempos, "programs": programs,
            "time_signatures": signatures, "key_signatures": keys, "notes": notes}


def run(cmd, env=None):
    subprocess.run(cmd, check=True, capture_output=True, env={**os.environ, **(env or {})})


def task(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    csound = find("csound", "csound.exe")
    midi = REPO / "build" / "m0001" / "midi" / "calm_full.mid"
    glass, calm = out / "glass.wav", out / "calm.wav"
    run([csound, "-d", "-m0", "-W", "-f", "-+rtaudio=null", "-+rtmidi=null", "--sample-accurate", "-o", str(glass),
         "--omacro:SEED=31", "--smacro:SEED=31", str(REPO / "experiments" / "03_glass" / "glass.csd")],
        env={"OPCODE6DIR64": str(Path(csound).parent)})
    run([find("fluidsynth", "fluidsynth.exe"), "-ni", "-q", "-f", "NUL", "-r", "48000", "-g", "0.5", "-C", "0",
         "-o", "synth.reverb.room-size=0.55", "-o", "synth.reverb.level=0.6", "-T", "wav", "-O", "float",
         "-F", str(calm), find("soundfont", "MuseScore_General.sf2"), str(midi)])
    return {"glass": describe(glass), "calm": describe(calm), "midi": midi_summary(midi)}


def fixtures(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    t = np.arange(96000) / 48000
    sine = 0.5 * np.sin(2 * np.pi * 997 * t)
    hot = np.clip(3 * sine, -1, 1 - 2 ** -23)
    cases = {"sine": [sine, sine], "opposite": [sine, -sine], "clip_left": [hot, sine]}
    for name, channels in cases.items():
        sf.write(out / f"py_{name}.wav", np.stack(channels, axis=1), 48000, subtype="PCM_24")
    return list(cases)


if __name__ == "__main__":
    command, args = sys.argv[1], sys.argv[2:]
    result = {"task": lambda: task(args[0]), "fixtures": lambda: fixtures(args[0]),
              "describe": lambda: {a: describe(a) for a in args},
              "midi": lambda: {a: midi_summary(a) for a in args}}[command]()
    print(json.dumps(result))
