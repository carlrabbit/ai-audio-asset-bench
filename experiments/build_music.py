"""Experiments 7-8: symbolic source -> MIDI -> FluidSynth / Csound -> aligned stems and mix."""
import copy
import importlib.util

import numpy as np

from lib import (BUILD, RATE, RAW, REPO, level_gain, pcm_hash, read, render_csound,
                 render_fluidsynth, wrap_tail, write_float, write_pcm24, WAV)

EXP = REPO / "experiments"
CSOUND_LAYERS = {"pulse", "dread"}
# fixed balance per stem before the common mix gain
STEM_TRIM = {"07_calm": {"flute": 0.6, "piano": 1.8, "strings": 0.8, "cello": 0.75},
             "08_tension": {"strings": 1.2, "ostinato": 1.0, "horn": 0.8, "pulse": 0.33, "dread": 1.8}}


def load(folder):
    spec = importlib.util.spec_from_file_location(folder + "_score", EXP / folder / "score.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def write_midi(path, header, parts):
    """One MIDI file per stem (or all parts). Tempo and meter are carried in every file."""
    from music21 import stream
    score = stream.Score()
    for i, part in enumerate(parts):
        part = copy.deepcopy(part)
        if i == 0:
            for element in header:
                part.insert(0, copy.deepcopy(element))
        score.insert(0, part)
    path.parent.mkdir(parents=True, exist_ok=True)
    score.write("midi", fp=path)


def notes_of(part, bpm):
    """(start_s, duration_s, midi pitch, velocity) in score order."""
    spb = 60 / bpm
    out = []
    for element in part.flatten().notes:
        for pitch in element.pitches:
            out.append((float(element.offset) * spb, float(element.quarterLength) * spb,
                        pitch.midi, element.volume.velocity))
    return sorted(out)


def csound_score(path, name, part, bpm, length):
    lines = []
    for start, duration, pitch, velocity in notes_of(part, bpm):
        v = velocity / 127
        if name == "pulse":
            instr, dur = {36: ("Kick", 0.35), 38: ("Rim", 0.15), 42: ("Tick", 0.06)}[pitch]
            lines.append(f'i "{instr}" {start:.6f} {dur} {v:.4f}')
        else:
            hz = 440 * 2 ** ((pitch - 69) / 12)
            lines.append(f'i "Dread" {start:.6f} {duration:.6f} {v:.4f} {hz:.4f}')
    lines.append(f"e {length + 1.0:.3f}")
    # Csound takes one unified file, so the generated score is appended to the hand-written orchestra
    orchestra = (EXP / "08_tension" / "synth.csd").read_text().split("</CsoundSynthesizer>")[0]
    path.write_text(orchestra + "<CsScore>\n" + "\n".join(lines) + "\n</CsScore>\n</CsoundSynthesizer>\n",
                    newline="\n")


def render_stem(folder, name, header, part, bpm, length_samples):
    midi = BUILD / "midi" / f"{folder}_{name}.mid"
    write_midi(midi, header, [part])
    raw = RAW / f"{folder}_{name}.wav"
    if folder == "08_tension" and name in CSOUND_LAYERS:
        generated = BUILD / "midi" / f"{folder}_{name}.csd"
        csound_score(generated, name, part, bpm, length_samples / RATE)
        render_csound(generated, raw, {"SEED": 81})
    else:
        render_fluidsynth(midi, raw)
    return read(raw)


def build(only=None):
    want = lambda name: only is None or name in only
    assets = []
    for folder, short, target in (("07_calm", "calm", -20.0), ("08_tension", "tension", -18.0)):
        if not want(short):
            continue
        module = load(folder)
        score, header, parts = module.build_score()
        length = int(round(module.BARS * module.BEATS_PER_BAR * 60 / module.BPM * RATE))
        full_midi = BUILD / "midi" / f"{short}_full.mid"
        write_midi(full_midi, header, list(parts.values()))

        loops, tails = {}, {}
        for name, part in parts.items():
            raw = render_stem(folder, name, header, part, module.BPM, length) * STEM_TRIM[folder][name]
            end_level = np.abs(raw[-4800:]).max()
            loops[name], wrapped = wrap_tail(raw, length)
            tails[name] = {"rendered_frames": len(raw), "wrapped_tail_frames": wrapped,
                           "peak_in_last_100ms_of_render": float(end_level)}
        mix = sum(loops.values())
        staged = RAW / f"{short}_mix.staged.wav"
        write_float(staged, mix)
        gain = level_gain(staged, mix, ("lufs", target))
        meta = {"experiment": 7 if short == "calm" else 8, "kind": "loop", "bpm": module.BPM,
                "bars": module.BARS, "title": module.TITLE,
                "loop": {"start": 0, "end": length, "method": "tail wrapped onto loop start"},
                "source": f"experiments/{folder}/score.py", "export_gain_db": round(float(20 * np.log10(gain)), 2),
                "level_target": ["lufs", target], "sample_rate": RATE, "frames": length}
        # every stem gets the identical gain, so the stems sum to the mix
        for name, data in [*loops.items(), ("mix", mix)]:
            out = WAV / f"{short}_{name}.wav"
            write_pcm24(out, data * gain)
            tool = ("mix" if name == "mix" else
                    "csound" if folder == "08_tension" and name in CSOUND_LAYERS else "fluidsynth")
            assets.append({**meta, "id": f"{short}_{name}", "file": out.name, "stem": name, "tool": tool,
                           "tail": tails.get(name), "pcm_sha256": pcm_hash(out)})
    return assets
