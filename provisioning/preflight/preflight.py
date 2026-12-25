"""Toolchain feasibility probe. Not an M0001 experiment and not acceptance evidence.

Run with the provisioned interpreter:  .tools/venv/Scripts/python.exe -I provisioning/preflight/preflight.py
Writes only below build/preflight/.
"""
import hashlib
import json
import os
import platform
import re
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path


def _deny_network(event, args):
    # Covers this Python process only, not the native renderers it launches.
    if event in ("socket.connect", "socket.getaddrinfo", "socket.gethostbyname"):
        raise RuntimeError(f"network access attempted: {event} {args}")


sys.addaudithook(_deny_network)

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
TOOLS = REPO / ".tools"
OUT = REPO / "build" / "preflight"


def find(tool, name):
    hits = sorted((TOOLS / tool).rglob(name))
    if len(hits) != 1:
        sys.exit(f"expected exactly one {name} under .tools/{tool}, found {len(hits)}")
    return hits[0]


CSOUND = find("csound", "csound.exe")
SCLANG = find("supercollider", "sclang.exe")
SCSYNTH = find("supercollider", "scsynth.exe")
FLUIDSYNTH = find("fluidsynth", "fluidsynth.exe")
FFMPEG = find("ffmpeg", "ffmpeg.exe")
SOUNDFONT = find("soundfont", "MuseScore_General.sf2")

invocations = []


def run(*cmd, env=None, cwd=None):
    cmd = [str(c) for c in cmd]
    invocations.append([c.replace(str(REPO), "<repo>") for c in cmd])
    p = subprocess.run(cmd, capture_output=True, text=True, errors="replace",
                       env={**os.environ, **(env or {})}, cwd=cwd or OUT, timeout=180)
    if p.returncode:
        sys.exit(f"FAILED ({p.returncode}): {' '.join(cmd)}\n{p.stdout}\n{p.stderr}")
    return p.stdout + p.stderr


def first_match(text, pattern):
    m = re.search(pattern, text)
    return m.group(1).strip() if m else "UNKNOWN"


def render_csound(path):
    log = run(CSOUND, "-d", "-W", "-3", "-o", path, HERE / "tone.csd",
              env={"OPCODE6DIR64": str(CSOUND.parent)})
    if "0 errors in performance" not in log:
        sys.exit(log)


def render_supercollider(path):
    conf = OUT / "sclang_conf.yaml"
    library = (SCLANG.parent / "SCClassLibrary").as_posix()
    conf.write_text(f"includePaths:\n  - {json.dumps(library)}\nexcludePaths: []\n"
                    "excludeDefaultPaths: true\npostInlineWarnings: false\n")
    osc = path.with_suffix(".osc")
    osc.unlink(missing_ok=True)
    log = run(SCLANG, "-l", conf, HERE / "score.scd", env={"PREFLIGHT_OSC": str(osc)}, cwd=SCLANG.parent)
    if not osc.exists():
        sys.exit("sclang wrote no score:\n" + log)
    run(SCSYNTH, "-N", osc, "_", path, "48000", "WAV", "int24", "-o", "2", cwd=SCSYNTH.parent)


def write_midi(path):
    from music21 import instrument, note, stream, tempo
    score = stream.Score()
    for program, pitches in ((instrument.Piano(), "C4 E4 G4 C5"), (instrument.Violoncello(), "C2 G2 C3 G2")):
        part = stream.Part([program, tempo.MetronomeMark(number=120)])
        for p in pitches.split():
            part.append(note.Note(p, quarterLength=1))
        score.insert(0, part)
    score.write("midi", fp=path)


def render_fluidsynth(path):
    midi = path.with_suffix(".mid")
    write_midi(midi)
    run(FLUIDSYNTH, "-ni", "-q", "-r", "48000", "-T", "wav", "-O", "s24", "-F", path, SOUNDFONT, midi)


def analyze(path):
    import librosa
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np
    import soundfile as sf

    pcm, rate = sf.read(path, dtype="int32", always_2d=True)
    mono, _ = librosa.load(path, sr=None, mono=True)
    fig, (a, b) = plt.subplots(2, 1, figsize=(8, 5))
    a.plot(np.arange(len(mono)) / rate, mono, linewidth=0.5)
    b.specgram(mono + 1e-12, Fs=rate, NFFT=1024, noverlap=768)
    fig.savefig(path.with_suffix(".png"))
    plt.close(fig)

    log = run(FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-")
    summary = log.split("Summary:")[-1]
    run(FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", path,
        "-lavfi", "showspectrumpic=s=640x360", "-frames:v", "1", path.with_suffix(".ffmpeg.png"))
    return {
        "rate": rate,
        "frames": int(pcm.shape[0]),
        "channels": int(pcm.shape[1]),
        "pcm_sha256": hashlib.sha256(pcm.tobytes()).hexdigest(),
        "librosa_peak": round(float(np.max(np.abs(mono))), 6),
        "librosa_mean_rms": round(float(librosa.feature.rms(y=mono).mean()), 6),
        "ffmpeg_integrated_lufs": first_match(summary, r"I:\s*(\S+) LUFS"),
        "ffmpeg_true_peak_dbfs": first_match(summary, r"Peak:\s*(\S+) dBFS"),
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    renders = {}
    for name, render in (("csound", render_csound), ("supercollider", render_supercollider),
                         ("fluidsynth", render_fluidsynth)):
        results = []
        for n in (1, 2):
            wav = OUT / f"{name}-{n}.wav"
            wav.unlink(missing_ok=True)
            render(wav)
            results.append(analyze(wav))
        first, second = results
        if first["librosa_peak"] <= 0:
            sys.exit(f"{name}: silent render")
        renders[name] = {**first, "repeat_pcm_identical": first["pcm_sha256"] == second["pcm_sha256"]}

    report = {
        "windows": platform.version(),
        "versions": {
            "python": platform.python_version(),
            "csound": first_match(run(CSOUND, "--version"), r"--Csound version (.+)"),
            "sclang": first_match(run(SCLANG, "-v", cwd=SCLANG.parent), r"sclang (\S+.*)"),
            "scsynth": first_match(run(SCSYNTH, "-v", cwd=SCSYNTH.parent), r"scsynth (\S+.*)"),
            "fluidsynth": first_match(run(FLUIDSYNTH, "--version"), r"runtime version (\S+)"),
            "ffmpeg": first_match(run(FFMPEG, "-version"), r"ffmpeg version (\S+)"),
            **{p: version(p) for p in ("librosa", "music21", "numpy", "scipy", "soundfile",
                                       "soxr", "numba", "matplotlib")},
        },
        "renders": renders,
        "invocations": invocations,
    }
    (OUT / "report.json").write_text(json.dumps(report, indent=2) + "\n", newline="\n")
    print(json.dumps({k: report[k] for k in ("versions", "renders")}, indent=2))


if __name__ == "__main__":
    main()
