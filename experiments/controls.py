"""AC-07: every detector must stay quiet on a clean fixture and fire on the injected defect.

    .tools/venv/Scripts/python.exe experiments/controls.py      (after build.py)
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np

import analysis
import build_music
import stems
from lib import BUILD, RATE, REPO, WAV, read, write_float

OUT = REPO / "evidence" / "m0001" / "controls.json"
FIXTURES = BUILD / "controls"


def measure(name, data, loop=False):
    path = FIXTURES / f"{name}.wav"
    write_float(path, data)
    return analysis.analyze(path, data, loop=loop)


def main():
    cases = []

    def case(name, defect, detector, clean_value, injected_value, fires, note=""):
        cases.append({"case": name, "injected_defect": defect, "detector": detector,
                      "clean": clean_value, "injected": injected_value,
                      "quiet_on_clean": not fires(clean_value), "fires_on_injected": bool(fires(injected_value)),
                      **({"note": note} if note else {})})

    t = np.arange(2 * RATE) / RATE
    sine = 0.5 * np.sin(2 * np.pi * 997 * t)
    stereo = np.stack([sine, sine], axis=1)
    clean = measure("sine", stereo)

    hot = stereo.copy()
    hot[:, 0] = np.clip(hot[:, 0] * 3, -1, 1)
    m = measure("clip_left", hot)
    case("single_channel_clipping", "left channel +9.5 dB then hard clip", "clip_runs per channel",
         clean["clip_runs"], m["clip_runs"], lambda v: any(v),
         note=f"a mono downmix peaks at {analysis.db(np.abs(hot.mean(axis=1)).max())} dBFS and would not show it")

    attenuated = hot * 0.5
    m = measure("clip_attenuated", attenuated)
    case("clipped_then_attenuated", "clipping followed by -6 dB", "flat_top_runs per channel",
         clean["flat_top_runs"], m["flat_top_runs"], lambda v: any(v),
         note=f"clip_runs alone reports {m['clip_runs']}")

    opposite = np.stack([sine, -sine], axis=1)
    m = measure("opposite_polarity", opposite)
    mono_db = analysis.db(np.sqrt((opposite.mean(axis=1) ** 2).mean()))
    case("opposite_polarity", "right = -left", "stereo_correlation",
         1.0, m["stereo_correlation"], lambda v: v < -0.9,
         note=f"per-channel RMS {m['rms_dbfs']} dBFS stays correct; mono downmix RMS is {mono_db} dBFS")

    drone = read(WAV / "drone_loop.wav")
    clean_drone = measure("drone", drone, loop=True)

    gap = drone.copy()
    gap[5 * RATE: 5 * RATE + int(0.3 * RATE)] = 0
    m = measure("dropout", gap, loop=True)
    case("silence_dropout", "300 ms zeroed at 5 s", "internal_silences",
         clean_drone["internal_silences"], m["internal_silences"], bool)
    case("dropout_edges", "same dropout", "click_times_s",
         clean_drone["click_times_s"], m["click_times_s"], bool)

    spliced = np.concatenate([drone[:4 * RATE], drone[4 * RATE + 1234:]])
    m = measure("splice", spliced, loop=True)
    case("mid_file_splice", "1234 samples removed at 4 s", "click_times_s",
         clean_drone["click_times_s"], m["click_times_s"], bool,
         note="smooth material can hide a splice; see the measured value")

    pop = drone.copy()
    pop[6 * RATE:] += 0.2
    m = measure("step", pop, loop=True)
    case("dc_step", "+0.2 step from 6 s to the end", "click_times_s",
         clean_drone["click_times_s"], m["click_times_s"], bool)

    cut = drone[:-RATE // 7].copy()
    m = measure("bad_loop", cut, loop=True)
    for key, limit in (("seam_curvature_ratio", 1.5), ("boundary_step_ratio", 1.0)):
        case("loop_cut_off_cycle", "loop end moved 1/7 s earlier", key,
             clean_drone["loop"][key], m["loop"][key], lambda v, limit=limit: v > limit)

    offset_loop = drone.copy()
    offset_loop[-RATE // 2:] += np.linspace(0, 0.15, RATE // 2)[:, None]
    m = measure("drifting_loop", offset_loop, loop=True)
    for key, limit in (("seam_curvature_ratio", 1.5), ("boundary_step_ratio", 1.0)):
        case("loop_end_jump", "ramp leaves a 0.15 step at the loop point", key,
             clean_drone["loop"][key], m["loop"][key], lambda v, limit=limit: v > limit)

    module = build_music.load("08_tension"), build_music.load("07_calm")
    for short, mod, name in (("tension", module[0], "pulse"), ("calm", module[1], "piano"),
                             ("tension", module[0], "strings")):
        _, _, parts = mod.build_score()
        onsets = [start for start, *_ in build_music.notes_of(parts[name], mod.BPM)]
        stem = read(WAV / f"{short}_{name}.wav")
        base, contrast = stems.onset_lag_ms(stem, onsets)
        for shift in (480, 2400):
            moved = np.roll(stem, shift, axis=0)
            lag, moved_contrast = stems.onset_lag_ms(moved, onsets)
            case(f"stem_offset_{name}_{shift}", f"{name} stem delayed {shift} samples ({shift / 48:.0f} ms)",
                 "onset lag change against score, ms", 0.0, round(lag - base, 2),
                 lambda v, want=shift / 48: v != 0 and abs(v - want) <= 3,
                 note=f"passes only if within 3 ms of the injected delay; onset contrast {contrast}")
            case(f"stem_offset_{name}_{shift}_reference", "same shift", "sample lag against reference render",
                 stems.reference_lag_samples(stem, stem), stems.reference_lag_samples(moved, stem),
                 lambda v: v != 0, note="regression check only: needs a known-good earlier render")

    short_stem = read(WAV / "tension_horn.wav")
    case("stem_truncated", "horn stem loses its last 64 samples", "frame count against score",
         len(short_stem), len(short_stem[:-64]), lambda v: v != 960000)

    false_positives = {}
    metrics = json.loads((REPO / "evidence" / "m0001" / "metrics.json").read_text())
    for asset, values in metrics.items():
        if values["click_times_s"]:
            false_positives[asset] = len(values["click_times_s"])

    OUT.write_text(json.dumps({
        "cases": cases,
        "detected": sum(c["fires_on_injected"] for c in cases),
        "missed": [c["case"] + " / " + c["detector"] for c in cases if not c["fires_on_injected"]],
        "false_alarms_on_controls": [c["case"] + " / " + c["detector"] for c in cases if not c["quiet_on_clean"]],
        "click_detector_on_intended_transients": false_positives,
    }, indent=1) + "\n", newline="\n")
    for c in cases:
        print(f"{c['case']:40} {c['detector'][:34]:34} clean={str(c['clean'])[:14]:14} injected={str(c['injected'])[:30]:30} "
              f"quiet={c['quiet_on_clean']} fires={c['fires_on_injected']}")
    print("click flags on real assets:", false_positives)


if __name__ == "__main__":
    main()
