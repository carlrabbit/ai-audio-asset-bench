"""DSP description of short sounds, to corroborate or challenge CLAP readings.

    .tools/venv/Scripts/python.exe -B experiments/a4/dsp.py [--png out.png] file.wav ...
"""
import argparse
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

BANDS = [(20, 150), (150, 500), (500, 2000), (2000, 6000), (6000, 20000)]


def envelope(x, sr, ms=5):
    n = int(sr * ms / 1000)
    return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, "same"))


def decay_ms(x, sr, drop):
    """Time from the envelope peak until it stays `drop` dB below it."""
    env = envelope(x, sr)
    peak = int(env.argmax())
    above = np.flatnonzero(env >= env[peak] * 10 ** (-drop / 20))
    return (above[-1] - peak) / sr * 1000


def describe(path):
    data, sr = sf.read(path, always_2d=True)
    x = data.mean(axis=1)
    spec = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / sr)
    total = spec.sum()
    bands = [100 * spec[(f >= lo) & (f < hi)].sum() / total for lo, hi in BANDS]
    mid = (f >= 80) & (f < 6000)
    smooth = np.convolve(spec, np.ones(9) / 9, "same")[mid]
    # 1 = noise-like spectrum, towards 0 = a few strong partials (ringing, tonal)
    flatness = np.exp(np.mean(np.log(smooth + 1e-20))) / smooth.mean()
    low = signal.sosfiltfilt(signal.butter(4, 500, "low", fs=sr, output="sos"), x)
    high = signal.sosfiltfilt(signal.butter(4, 2000, "high", fs=sr, output="sos"), x)
    return {"dur_s": len(x) / sr, "bands_%": [round(float(b), 1) for b in bands],
            "centroid_hz": round(float((f * spec).sum() / total)), "flatness": round(float(flatness), 3),
            "crest_db": round(float(20 * np.log10(np.abs(x).max() / np.sqrt(np.mean(x ** 2))))),
            "t20_ms": round(float(decay_ms(x, sr, 20))), "t40_low_ms": round(float(decay_ms(low, sr, 40))),
            "t40_high_ms": round(float(decay_ms(high, sr, 40)))}


def picture(paths, out):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, axes = plt.subplots(len(paths), 2, figsize=(12, 2.1 * len(paths)), squeeze=False,
                             gridspec_kw={"width_ratios": [1, 1.4]})
    for (wave, spec), path in zip(axes, paths):
        data, sr = sf.read(path, always_2d=True)
        x = data.mean(axis=1)
        t = np.arange(len(x)) / sr
        wave.plot(t, x, lw=0.4)
        wave.set_title(Path(path).stem, fontsize=9)
        f, tt, s = signal.spectrogram(x, sr, nperseg=512, noverlap=448, nfft=2048)
        db = 10 * np.log10(s + 1e-14)
        spec.pcolormesh(tt, f, db, vmin=db.max() - 75, vmax=db.max(), shading="auto")
        spec.set_yscale("symlog", linthresh=500)
        spec.set_ylim(40, 16000)
    fig.tight_layout()
    fig.savefig(out, dpi=90)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--png")
    p.add_argument("files", nargs="+")
    a = p.parse_args()
    print("file".ljust(24), "bands% <150|150-500|500-2k|2-6k|>6k  centroid flat crest t20 t40lo t40hi")
    for path in a.files:
        d = describe(path)
        print(Path(path).stem.ljust(24), d["bands_%"], d["centroid_hz"], d["flatness"], d["crest_db"],
              d["t20_ms"], d["t40_low_ms"], d["t40_high_ms"], f"({d['dur_s']:.2f}s)")
    if a.png:
        picture(a.files, a.png)
