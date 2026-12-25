"""Experimental orchestration shared by the M0001 experiments. Not a product architecture."""
import hashlib
import json
import os
import re
import subprocess
import time
from pathlib import Path

import numpy as np
import soundfile as sf

REPO = Path(__file__).resolve().parents[1]
TOOLS = REPO / ".tools"
BUILD = REPO / "build" / "m0001"
RAW = BUILD / "raw"
WAV = BUILD / "wav"
RATE = 48000


def find(tool, name):
    hits = sorted((TOOLS / tool).rglob(name))
    if len(hits) != 1:
        raise SystemExit(f"expected exactly one {name} under .tools/{tool}, found {len(hits)}")
    return hits[0]


CSOUND = find("csound", "csound.exe")
SCLANG = find("supercollider", "sclang.exe")
SCSYNTH = find("supercollider", "scsynth.exe")
FLUIDSYNTH = find("fluidsynth", "fluidsynth.exe")
FFMPEG = find("ffmpeg", "ffmpeg.exe")
SOUNDFONT = find("soundfont", "MuseScore_General.sf2")

invocations = []


def relative(text):
    return str(text).replace(str(REPO), "<repo>").replace(REPO.as_posix(), "<repo>")


def run(*cmd, env=None, cwd=None, timeout=600):
    cmd = [str(c) for c in cmd]
    started = time.perf_counter()
    p = subprocess.run(cmd, capture_output=True, text=True, errors="replace",
                       env={**os.environ, **(env or {})}, cwd=cwd or BUILD, timeout=timeout)
    seconds = time.perf_counter() - started
    invocations.append({"cmd": [relative(c) for c in cmd],
                        "env": {k: relative(v) for k, v in (env or {}).items()},
                        "seconds": round(seconds, 3)})
    if p.returncode:
        raise RuntimeError(f"exit {p.returncode}: {' '.join(cmd)}\n{p.stdout[-3000:]}\n{p.stderr[-3000:]}")
    return p.stdout + p.stderr


# --- renderers (all file to file; no audio device is opened) -----------------------------------

def render_csound(csd, out, macros=None, ssdir=None, score=None):
    out.parent.mkdir(parents=True, exist_ok=True)
    cmd = [CSOUND, "-d", "-m0", "-W", "-f", "-+rtaudio=null", "-+rtmidi=null", "--sample-accurate",
           "-o", out]
    cmd += [f"--omacro:{k}={v}" for k, v in (macros or {}).items()]
    cmd += [f"--smacro:{k}={v}" for k, v in (macros or {}).items()]
    env = {"OPCODE6DIR64": str(CSOUND.parent)}
    if ssdir:
        env["SSDIR"] = str(ssdir)
    cmd.append(csd)
    if score:
        cmd.append(score)
    log = run(*cmd, env=env)
    errors = re.search(r"(\d+) errors in performance", log)
    if not errors or errors.group(1) != "0" or "INIT ERROR" in log or "PERF ERROR" in log:
        raise RuntimeError("csound reported errors:\n" + log[-3000:])


def render_supercollider(scd, out, variables):
    out.parent.mkdir(parents=True, exist_ok=True)
    conf = BUILD / "sclang_conf.yaml"
    library = (SCLANG.parent / "SCClassLibrary").as_posix()
    conf.write_text(f"includePaths:\n  - {json.dumps(library)}\nexcludePaths: []\n"
                    "excludeDefaultPaths: true\npostInlineWarnings: false\n")
    osc = out.with_suffix(".osc")
    osc.unlink(missing_ok=True)
    out.unlink(missing_ok=True)
    env = {"BENCH_OSC": str(osc), **{f"BENCH_{k}": str(v) for k, v in variables.items()}}
    log = run(SCLANG, "-l", conf, scd, env=env, cwd=SCLANG.parent, timeout=180)
    if not osc.exists() or "ERROR:" in log:
        raise RuntimeError("sclang failed:\n" + log[-3000:])
    log = run(SCSYNTH, "-N", osc, "_", out, str(RATE), "WAV", "float", "-o", "2", cwd=SCSYNTH.parent)
    if "FAILURE" in log or not out.exists():
        raise RuntimeError("scsynth failed:\n" + log[-3000:])


def render_fluidsynth(midi, out):
    out.parent.mkdir(parents=True, exist_ok=True)
    run(FLUIDSYNTH, "-ni", "-q", "-f", "NUL", "-r", str(RATE), "-g", "0.5", "-C", "0",
        "-o", "synth.reverb.room-size=0.55", "-o", "synth.reverb.level=0.6",
        "-T", "wav", "-O", "float", "-F", out, SOUNDFONT, midi)


# --- signal helpers ----------------------------------------------------------------------------

def read(path):
    data, rate = sf.read(path, dtype="float64", always_2d=True)
    assert rate == RATE, f"{path}: {rate} Hz"
    return data


def write_float(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, data, RATE, subtype="FLOAT")


def write_pcm24(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    peak = float(np.max(np.abs(data)))
    assert peak < 1.0, f"{path}: export would clip (peak {peak:.3f})"
    sf.write(path, data, RATE, subtype="PCM_24")


def pcm_hash(path):
    data, _ = sf.read(path, dtype="int32", always_2d=True)
    return hashlib.sha256(data.tobytes()).hexdigest()


def crossfade_loop(data, length, fade, law):
    """Make a continuous texture loop: blend the material that follows the loop end into its head.

    law="power" suits uncorrelated noise, law="linear" suits material that repeats exactly.
    """
    assert len(data) >= length + fade
    t = np.linspace(0.0, 1.0, fade, endpoint=False)[:, None]
    up, down = (np.sin(t * np.pi / 2), np.cos(t * np.pi / 2)) if law == "power" else (t, 1 - t)
    out = data[:length].copy()
    out[:fade] = data[:fade] * up + data[length:length + fade] * down
    return out


def wrap_tail(data, length):
    """Loop event-based material: add everything after the loop end back onto its start.

    Returns the loop and the number of tail samples wrapped. No decay is discarded.
    """
    out = np.zeros((length, data.shape[1]))
    for start in range(0, len(data), length):
        block = data[start:start + length]
        out[:len(block)] += block
    return out, max(0, len(data) - length)


def ebur128(path):
    log = run(FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-")
    summary = log.split("Summary:")[-1]

    def value(pattern):
        m = re.search(pattern, summary)
        if not m or m.group(1) in ("-inf", "nan"):
            return None
        return float(m.group(1))

    lufs = value(r"I:\s*(\S+) LUFS")
    return {"integrated_lufs": None if lufs is None or lufs <= -69.9 else lufs,
            "true_peak_dbfs": value(r"Peak:\s*(\S+) dBFS")}


def level_gain(path, data, target):
    """Single linear gain for a target such as ("peak", -3.0) or ("lufs", -23.0)."""
    kind, value = target
    if kind == "peak":
        return 10 ** (value / 20) / float(np.max(np.abs(data)))
    measured = ebur128(path)
    gain_db = value - measured["integrated_lufs"]
    peak_db = 20 * np.log10(np.max(np.abs(data)))
    return 10 ** (min(gain_db, -1.5 - peak_db) / 20)
