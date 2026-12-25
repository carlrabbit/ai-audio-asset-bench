"""Stem checks: sample counts, stems-sum-to-mix, timing against the score, joint versus separate render."""
import numpy as np
import librosa

from lib import BUILD, RATE, RAW, WAV, read, render_fluidsynth, wrap_tail
import build_music

HOP = 64


def onset_lag_ms(data, onset_times, search_ms=150):
    """Lag of the audio's onset strength against the score's onset grid (circular, it is a loop)."""
    mono = data[:, int(np.argmax((data ** 2).sum(axis=0)))].astype(np.float32)
    pad = 2048
    looped = np.concatenate([mono[-pad:], mono, mono[:pad]])
    strength = librosa.onset.onset_strength(y=looped, sr=RATE, hop_length=HOP, n_fft=1024, center=True)
    strength = strength[pad // HOP: pad // HOP + len(mono) // HOP]
    grid = np.zeros_like(strength)
    for t in set(onset_times):
        grid[int(round(t * RATE / HOP)) % len(grid)] = 1
    reach = int(search_ms / 1000 * RATE / HOP)
    lags = np.arange(-reach, reach + 1)
    scores = np.array([float(np.dot(np.roll(grid, lag), strength)) for lag in lags])
    best = int(lags[np.argmax(scores)])
    return round(best * HOP / RATE * 1000, 2), round(float(scores.max() / (np.median(scores) + 1e-9)), 2)


def reference_lag_samples(data, reference, reach=4800):
    """Sample-exact offset against an earlier render of the same stem."""
    a, b = data.mean(axis=1), reference.mean(axis=1)
    spectrum = np.fft.rfft(a) * np.conj(np.fft.rfft(b))
    correlation = np.fft.irfft(spectrum, n=len(a))
    lags = np.concatenate([np.arange(0, reach + 1), np.arange(-reach, 0)])
    values = np.concatenate([correlation[:reach + 1], correlation[-reach:]])
    return int(lags[np.argmax(values)])


def check():
    report = {}
    for folder, short in (("07_calm", "calm"), ("08_tension", "tension")):
        module = build_music.load(folder)
        score, header, parts = module.build_score()
        expected = int(round(module.BARS * module.BEATS_PER_BAR * 60 / module.BPM * RATE))
        stems = {name: read(WAV / f"{short}_{name}.wav") for name in parts}
        mix = read(WAV / f"{short}_mix.wav")
        difference = np.abs(sum(stems.values()) - mix).max()
        entry = {"score_frames": expected,
                 "stem_frames": {n: len(d) for n, d in stems.items()},
                 "all_frames_match_score": all(len(d) == expected for d in [*stems.values(), mix]),
                 "max_abs_stem_sum_minus_mix": float(difference),
                 "onset_vs_score": {}}
        for name, part in parts.items():
            onsets = [start for start, *_ in build_music.notes_of(part, module.BPM)]
            lag, contrast = onset_lag_ms(stems[name], onsets)
            entry["onset_vs_score"][name] = {"lag_ms": lag, "peak_over_median": contrast}
        fluid = [n for n in parts if not (folder == "08_tension" and n in build_music.CSOUND_LAYERS)]
        midi = BUILD / "midi" / f"{short}_fluid_joint.mid"
        build_music.write_midi(midi, header, [parts[n] for n in fluid])
        joint_path = RAW / f"{short}_fluid_joint.wav"
        render_fluidsynth(midi, joint_path)
        joint, _ = wrap_tail(read(joint_path), expected)
        separate = sum(wrap_tail(read(RAW / f"{folder}_{n}.wav"), expected)[0] for n in fluid)
        residual = np.sqrt(((joint - separate) ** 2).mean()) / np.sqrt((joint ** 2).mean())
        entry["joint_vs_summed_fluidsynth_residual_db"] = round(float(20 * np.log10(residual + 1e-12)), 1)
        report[short] = entry
    return report
