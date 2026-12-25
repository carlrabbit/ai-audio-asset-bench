"""Technical diagnostics. Levels and clipping are measured per original channel, never on a downmix.

These numbers locate defects. They do not establish realism or musical quality.
"""
import librosa
import matplotlib
import numpy as np

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from lib import RATE, ebur128

SILENCE_DB = -60.0


def db(x):
    return float(round(20 * np.log10(max(float(x), 1e-12)), 2))


def clip_runs(channel, threshold=0.999, run=3):
    hot = np.abs(channel) >= threshold
    count = length = 0
    for flag in hot:
        length = length + 1 if flag else 0
        if length == run:
            count += 1
    return count


def flat_runs(channel, run=4):
    """Runs of identical samples at the channel's own peak: clipping that was later attenuated."""
    peak = np.max(np.abs(channel))
    if peak < 0.05:
        return 0
    at_peak = np.abs(channel) >= peak * 0.9999
    count = length = 0
    for flag in at_peak:
        length = length + 1 if flag else 0
        if length == run:
            count += 1
    return count


def envelope(data, window=480):
    """RMS per 10 ms window using the louder channel."""
    n = len(data) // window
    blocks = data[:n * window].reshape(n, window, data.shape[1])
    return np.sqrt((blocks ** 2).mean(axis=1)).max(axis=1)


def silences(data, minimum=0.2):
    """Internal stretches below the silence threshold, as (start_s, length_s)."""
    env = envelope(data)
    quiet = env < 10 ** (SILENCE_DB / 20)
    loud = np.flatnonzero(~quiet)
    if len(loud) == 0:
        return [(0.0, round(len(data) / RATE, 3))]
    found, start = [], None
    for i in range(loud[0], loud[-1] + 1):
        if quiet[i] and start is None:
            start = i
        elif not quiet[i] and start is not None:
            if (i - start) * 0.01 >= minimum:
                found.append((round(start * 0.01, 2), round((i - start) * 0.01, 2)))
            start = None
    return found


def edge_silence(data):
    loud = np.flatnonzero(np.abs(data).max(axis=1) >= 10 ** (SILENCE_DB / 20))
    if len(loud) == 0:
        return len(data) / RATE, 0.0
    return round(loud[0] / RATE, 4), round((len(data) - 1 - loud[-1]) / RATE, 4)


def clicks(data, factor=12.0):
    """Sample steps far larger than the local high-frequency level (splices, dropouts, bad joins)."""
    found = []
    for ch in data.T:
        step = np.abs(np.diff(ch, 2))
        n = len(step) // 480
        blocks = step[:n * 480].reshape(n, 480)
        local = np.percentile(blocks, 95, axis=1)
        for i in range(n):
            around = np.median(local[max(0, i - 2):i + 3])
            j = int(np.argmax(blocks[i]))
            if blocks[i, j] > factor * max(around, 1e-4) and blocks[i, j] > 0.02:
                found.append(round((i * 480 + j) / RATE, 4))
    return sorted(set(found))


def end_level_db(data):
    """Level, relative to the loudest 10 ms, shortly before the signal ends. High means a cut tail."""
    env = envelope(data)
    loud = np.flatnonzero(env > env.max() * 1e-4)
    return db(env[max(0, loud[-1] - 2)] / env.max())


def loop_seam(data):
    """Compare the wrap point of a loop with the rest of the material."""
    joined = np.concatenate([data[-4800:], data[:4800]])
    step = np.abs(data[0] - data[-1])
    typical = np.percentile(np.abs(np.diff(data, axis=0)), 99.5, axis=0)
    w = 2400
    n = len(data) // w
    rms = np.sqrt((data[:n * w].reshape(n, w, -1) ** 2).mean(axis=(1, 2)))
    tail = np.sqrt((data[-w:] ** 2).mean())
    head = np.sqrt((data[:w] ** 2).mean())
    change = np.abs(np.diff(20 * np.log10(rms + 1e-9)))
    seam_change = abs(db(head) - db(tail))
    seam_clicks = [t for t in clicks(joined) if abs(t - 0.1) < 0.002]
    return {
        "boundary_step_ratio": round(float(np.max(step / np.maximum(typical, 1e-6))), 3),
        "seam_level_change_db": round(seam_change, 2),
        "seam_level_change_percentile": round(float((change < seam_change).mean() * 100), 1),
        "seam_click": bool(seam_clicks),
    }


def seam_curvature_ratio(data):
    """Largest sample curvature at the loop point relative to the 99th percentile of the whole loop.

    At or below about 1 the loop point is no sharper than transients the material already contains.
    """
    def curvature(position):
        window = data.take(range(position - 240, position + 240), axis=0, mode="wrap")
        return float(np.abs(np.diff(window, 2, axis=0)).max())

    others = [curvature(i) for i in range(480, len(data) - 240, 480)]
    return round(curvature(0) / max(float(np.percentile(others, 99)), 1e-6), 2)


def spectrum(data):
    power = sum(np.abs(np.fft.rfft(ch)) ** 2 for ch in data.T)
    freq = np.fft.rfftfreq(len(data), 1 / RATE)
    total = power.sum() + 1e-20
    bands = {"below_200": (0, 200), "200_2k": (200, 2000), "2k_8k": (2000, 8000), "above_8k": (8000, 24001)}
    return {
        "centroid_hz": round(float((freq * power).sum() / total), 1),
        "peak_hz": round(float(freq[int(np.argmax(power))]), 2),
        "band_energy": {k: round(float(power[(freq >= a) & (freq < b)].sum() / total), 4)
                        for k, (a, b) in bands.items()},
    }


def decay_seconds(data, drop_db=40):
    env = envelope(data)
    top = int(np.argmax(env))
    above = np.flatnonzero(env[top:] > env[top] * 10 ** (-drop_db / 20))
    return round(float((above[-1] + 1) * 0.01), 2)


def analyze(path, data, loop=False, oneshot=False):
    mono_for_onsets = data[:, int(np.argmax((data ** 2).sum(axis=0)))].astype(np.float32)
    onsets = librosa.onset.onset_detect(y=mono_for_onsets, sr=RATE, units="time", hop_length=256)
    lead, trail = edge_silence(data)
    result = {
        "frames": int(len(data)),
        "seconds": round(len(data) / RATE, 4),
        "channels": int(data.shape[1]),
        "peak_dbfs": [db(np.abs(ch).max()) for ch in data.T],
        "rms_dbfs": [db(np.sqrt((ch ** 2).mean())) for ch in data.T],
        "dc_offset": [round(float(ch.mean()), 6) for ch in data.T],
        "clip_runs": [clip_runs(ch) for ch in data.T],
        "flat_top_runs": [flat_runs(ch) for ch in data.T],
        "leading_silence_s": lead,
        "trailing_silence_s": trail,
        "internal_silences": silences(data),
        "click_times_s": clicks(data)[:20],
        "onsets": int(len(onsets)),
        **spectrum(data),
        **ebur128(path),
    }
    if data.shape[1] == 2 and data[:, 0].std() > 0 and data[:, 1].std() > 0:
        result["stereo_correlation"] = round(float(np.corrcoef(data[:, 0], data[:, 1])[0, 1]), 3)
    if oneshot:
        result["decay_40db_s"] = decay_seconds(data)
        result["end_level_db"] = end_level_db(data)
        result["integrated_lufs"] = result["integrated_lufs"] if len(data) >= 0.4 * RATE else None
    if loop:
        result["loop"] = loop_seam(data)
        result["loop"]["seam_curvature_ratio"] = seam_curvature_ratio(data)
    return result


def preview(path, data, title):
    path.parent.mkdir(parents=True, exist_ok=True)
    t = np.arange(len(data)) / RATE
    stride = max(1, len(data) // 6000)
    fig, axes = plt.subplots(3, 1, figsize=(9, 6), sharex=True, gridspec_kw={"height_ratios": [1, 1, 3]})
    for ax, ch, label in zip(axes[:2], data.T, "LR"):
        n = len(ch) // stride
        blocks = ch[:n * stride].reshape(n, stride)
        ax.fill_between(t[:n * stride:stride], blocks.min(axis=1), blocks.max(axis=1), linewidth=0.3)
        ax.set_ylim(-1, 1)
        ax.set_ylabel(label)
    axes[0].set_title(title, fontsize=10)
    axes[2].specgram(data.mean(axis=1) + 1e-10, Fs=RATE, NFFT=2048, noverlap=1536, vmin=-140, vmax=-30)
    axes[2].set_yscale("symlog", linthresh=500)
    axes[2].set_ylim(30, 20000)
    axes[2].set_ylabel("Hz")
    axes[2].set_xlabel("s")
    fig.tight_layout()
    fig.savefig(path, dpi=80)
    plt.close(fig)
