"""Null probes (what does CLAP say about any short sound?) and walking sequences.

    .tools/venv/Scripts/python.exe -B experiments/a4/probes.py
Sequences: `walk(files, out)` places one-shots at a walking cadence with seeded jitter.
"""
from pathlib import Path

import numpy as np
import soundfile as sf

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "build" / "m0001-a4" / "probes"
RATE = 48000
INTERVAL = 0.56  # s between steps, about 107 per minute


def walk(files, out, steps=8, interval=INTERVAL, seed=7):
    rng = np.random.default_rng(seed)
    clips = [sf.read(f, always_2d=True)[0] for f in files]
    total = np.zeros((int(RATE * (steps * interval + 1.0)), clips[0].shape[1]))
    order, last = [], -1
    for i in range(steps):  # never the same variant twice running
        last = int(rng.choice([k for k in range(len(clips)) if k != last]))
        order.append(last)
    for i, k in enumerate(order):
        at = int(RATE * (0.1 + i * interval + rng.uniform(-0.018, 0.018)))
        gain = 10 ** (rng.uniform(-1.2, 1.2) / 20) * (0.93 if i % 2 else 1.0)  # weaker foot
        total[at:at + len(clips[k])] += clips[k] * gain
    end = np.flatnonzero(np.abs(total).max(axis=1) > 1e-4)[-1] + RATE // 5
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out, total[:end], RATE, subtype="PCM_24")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(1)
    t = np.arange(int(0.3 * RATE)) / RATE
    noise = rng.standard_normal(len(t))
    probes = {
        "click": np.where(t < 0.001, noise, 0),
        "noise_thud": np.convolve(noise, np.ones(24) / 24, "same") * np.exp(-t / 0.02),
        "tone_110": np.sin(2 * np.pi * 110 * t) * np.exp(-t / 0.05),
    }
    for name, x in probes.items():
        x = 0.6 * x / np.abs(x).max()
        sf.write(OUT / f"{name}.wav", np.column_stack([x, x]), RATE, subtype="PCM_24")
        walk([OUT / f"{name}.wav"] * 2, OUT / f"walk_{name}.wav")
    walk([REPO / "build" / "m0001" / "wav" / f"footstep_wood_{i}.wav" for i in range(1, 5)],
         OUT / "walk_baseline.wav")


if __name__ == "__main__":
    main()
