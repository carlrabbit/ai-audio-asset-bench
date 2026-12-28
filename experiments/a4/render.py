"""Render the A4 sounds with Csound. The M0001 sources and outputs are never written.

    .tools/venv/Scripts/python.exe -B experiments/a4/render.py candidates NAME [NAME ...]
    .tools/venv/Scripts/python.exe -B experiments/a4/render.py final
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import numpy as np

import lib
from probes import walk

OUT = lib.REPO / "build" / "m0001-a4"

# T60: floor decay at 200 Hz (s); SLOPE: how much faster highs die; TILT: spectral tilt of the
# floor; HARD: heel contact low-pass (Hz); the rest are layer levels.
BASE = dict(T60=0.11, SLOPE=0.45, TILT=0.35, HARD=3200, FLOOR=0.55, BODY=1.0, TICK=0.12,
            SCUFF=0.05, CREAK=0.0, ROOM=0.16)


def step(params, seed, out):
    """One raw float render, trimmed where it falls 60 dB below its peak."""
    lib.render_csound(HERE / "wood_step.csd", out, {**BASE, **params, "SEED": seed})
    data = lib.read(out)
    loud = np.flatnonzero(np.abs(data).max(axis=1) >= np.abs(data).max() * 1e-3)
    data = data[:loud[-1] + 481].copy()
    data[-480:] *= np.linspace(1, 0, 480)[:, None]
    return data


def family(params_by_variant, folder, peak_db=-4.0):
    """Render variants with one shared gain, so natural level differences survive."""
    BUILD = folder
    renders = [step(p, seed, BUILD / "raw" / f"{n}.wav") for n, (seed, p) in params_by_variant.items()]
    gain = 10 ** (peak_db / 20) / max(np.abs(d).max() for d in renders)
    files = []
    for name, data in zip(params_by_variant, renders):
        lib.write_pcm24(BUILD / f"{name}.wav", data * gain)
        files.append(BUILD / f"{name}.wav")
    return files, float(20 * np.log10(gain))


LOOPS = {"fridge": {"seconds": 8, "fade": 0.5, "skip": 0.0}, "drone": {"seconds": 16, "fade": 1.0, "skip": 0.0}}


def loop(kind, params, out, seed=41):
    """Render a seamless loop: linear crossfade of the overrun into the head, as in M0001."""
    spec = LOOPS[kind]
    raw = out.parent / "raw" / out.name
    lib.render_csound(HERE / f"{kind}.csd", raw, {**params, "SEED": seed})
    data = lib.read(raw)[int(spec["skip"] * lib.RATE):]
    data = lib.crossfade_loop(data, spec["seconds"] * lib.RATE, int(spec["fade"] * lib.RATE), "linear")
    lib.write_float(raw, data)
    lib.write_pcm24(out, data * lib.level_gain(raw, data, ("lufs", -25.0)))


def candidate(name, params):
    """Three seeds of one parameter set plus a walking sequence, for inquiry."""
    folder = OUT / "cand" / name
    files, _ = family({f"{name}_{i}": (seed, params) for i, seed in enumerate((11, 22, 33), 1)}, folder)
    walk(files, folder / f"walk_{name}.wav")


if __name__ == "__main__":
    import candidates
    lib.BUILD.mkdir(parents=True, exist_ok=True)
    if sys.argv[1] == "candidates":
        for n in sys.argv[2:]:
            if n in candidates.FRIDGE:
                loop("fridge", candidates.FRIDGE[n], OUT / "cand" / n / f"{n}.wav")
            elif n in candidates.DRONE:
                loop("drone", candidates.DRONE[n], OUT / "cand" / n / f"{n}.wav")
            else:
                candidate(n, candidates.WOOD[n])
    else:
        import final
        final.build()
