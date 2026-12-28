"""Render, analyze and package every M0001 asset.

    .tools/venv/Scripts/python.exe experiments/build.py

Writes 24-bit WAV masters below build/m0001/ (gitignored) and reviewable evidence below
evidence/m0001/ and listening/m0001/.
"""
import json
import platform
import shutil
import sys
import time
from importlib.metadata import version
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np
import soundfile as sf

import analysis
import build_music
import build_sfx
import lib
import page
import stems
from lib import BUILD, FFMPEG, RATE, RAW, REPO, WAV, pcm_hash, read, run

EVIDENCE = REPO / "evidence" / "m0001"
LISTENING = REPO / "listening" / "m0001"


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=1) + "\n", newline="\n")


def render_all():
    started = time.perf_counter()
    assets = build_sfx.build() + build_music.build()
    return assets, time.perf_counter() - started


def versions():
    def first(*cmd, cwd=None):
        out = run(*cmd, cwd=cwd).strip().splitlines()
        return next((l for l in out if "version" in l.lower() or l.startswith(("sclang", "scsynth"))), out[0]).strip()

    return {"windows": platform.version(), "python": platform.python_version(),
            "csound": first(lib.CSOUND, "--version"),
            "sclang": first(lib.SCLANG, "-v", cwd=lib.SCLANG.parent),
            "scsynth": first(lib.SCSYNTH, "-v", cwd=lib.SCSYNTH.parent),
            "fluidsynth": first(lib.FLUIDSYNTH, "--version"),
            "ffmpeg": first(FFMPEG, "-version"),
            "soundfont": lib.SOUNDFONT.name,
            **{p: version(p) for p in ("librosa", "music21", "numpy", "scipy", "soundfile", "matplotlib")}}


def encode(data, name):
    """Listening copy: Ogg Vorbis q7. Masters stay as 24-bit WAV."""
    staged = BUILD / "listen_tmp.wav"
    sf.write(staged, data, RATE, subtype="PCM_24")
    run(FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", staged, "-map_metadata", "-1",
        "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", "7",
        LISTENING / "audio" / f"{name}.ogg")


def package(assets):
    shutil.rmtree(LISTENING / "audio", ignore_errors=True)
    (LISTENING / "audio").mkdir(parents=True)
    for a in assets:
        data = read(WAV / a["file"])
        encode(data, a["id"])
        if a["id"] in page.SEAMS:
            span = 4 * RATE
            encode(np.concatenate([data[-span:], data[:span]]), a["id"] + "_seam")
    # adaptive demonstration: one pass of the loop, adding a level every two bars
    module = build_music.load("08_tension")
    bar = int(round(4 * 60 / module.BPM * RATE))
    demo = np.zeros_like(read(WAV / "tension_mix.wav"))
    active = []
    for level, names in enumerate(module.LEVELS):
        active += names
        window = slice(level * 2 * bar, (level + 1) * 2 * bar)
        demo[window] = sum(read(WAV / f"tension_{n}.wav")[window] for n in active)
    # switches are hard cuts at bar lines; whether that is acceptable is part of the listening review
    encode(demo, "tension_adaptive_demo")
    page.write(LISTENING, assets)
    dump(LISTENING / "playback.json", {
        "sample_rate": RATE,
        "loops": {a["id"]: a["loop"] for a in assets if a["kind"] == "loop"},
        "adaptive": {"tension": {"bpm": module.BPM, "bar_samples": bar, "levels": module.LEVELS,
                                 "switch_on": "bar line", "gain": "unity; stems already share the mix gain"}}})


def main():
    shutil.rmtree(RAW, ignore_errors=True)
    shutil.rmtree(WAV, ignore_errors=True)
    BUILD.mkdir(parents=True, exist_ok=True)

    lib.invocations.clear()
    assets, first_seconds = render_all()
    invocations = list(lib.invocations)
    midi_first = {p.name: p.read_bytes() for p in sorted((BUILD / "midi").glob("*.mid"))}
    second, second_seconds = render_all()

    repeat = {a["id"]: a["pcm_sha256"] == b["pcm_sha256"] for a, b in zip(assets, second)}
    variants = {}
    for a in assets:
        if "surface" in a:
            variants.setdefault(a["surface"], set()).add(a["pcm_sha256"])
    midi_same = {n: (BUILD / "midi" / n).read_bytes() == blob for n, blob in midi_first.items()}
    audio_seconds = sum(a["frames"] for a in second) / RATE
    dump(EVIDENCE / "reproducibility.json", {
        "note": "Two complete renders on one machine in one session. PCM of the exported 24-bit WAV.",
        "assets_identical": repeat, "all_identical": all(repeat.values()),
        "midi_files_identical": midi_same,
        "distinct_variants_per_surface": {k: len(v) for k, v in variants.items()},
        "render_wall_seconds": [round(first_seconds, 1), round(second_seconds, 1)],
        "asset_audio_seconds": round(audio_seconds, 1)})

    metrics = {}
    shutil.rmtree(EVIDENCE / "previews", ignore_errors=True)
    for a in second:
        data = read(WAV / a["file"])
        metrics[a["id"]] = analysis.analyze(WAV / a["file"], data, loop=a["kind"] == "loop",
                                            oneshot=a["kind"] == "oneshot")
        analysis.preview(EVIDENCE / "previews" / f"{a['id']}.png", data, a["id"])
    dump(EVIDENCE / "assets.json", second)
    dump(EVIDENCE / "metrics.json", metrics)
    dump(EVIDENCE / "stems.json", stems.check())
    package(second)
    dump(EVIDENCE / "versions.json", versions())
    dump(EVIDENCE / "invocations.json", invocations)
    print(f"{len(second)} assets; repeat identical: {all(repeat.values())}; "
          f"renders {first_seconds:.1f}s and {second_seconds:.1f}s for {audio_seconds:.0f}s of audio")


if __name__ == "__main__":
    main()
