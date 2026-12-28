"""Final A4 assets, technical checks and listening package (run through render.py final)."""
import json
import shutil

import numpy as np
import soundfile as sf

import analysis
import candidates
import dsp
import lib
from render import OUT, loop, step
from probes import walk

A4 = lib.REPO / "listening" / "m0001-a4"
EVIDENCE = lib.REPO / "evidence" / "m0001" / "a4"
BASELINE = lib.BUILD / "wav"  # M0001 masters, read only
BASELINE_OGG = lib.REPO / "listening" / "m0001" / "audio"
TAKES = tuple(range(101, 1313, 101))  # 12 candidate seeds per voicing
KEEP = 5
SPREAD_DB = 1.5  # largest level difference from the median left between variants
chosen = {}
# A: knock voicing (literature and DSP led). B: soft voicing (the one CLAP scored highest).
VOICINGS = {"a": candidates.WOOD["k_damped"], "b": candidates.WOOD["ts"]}


def takes(voice, params, folder):
    """Pick takes as a sound designer would: the KEEP seeds closest to the median brightness, so the
    set sounds like one walker on one floor, then pull outlying levels to within SPREAD_DB."""
    raws = {seed: step(params, seed, folder / "raw" / f"{voice}_{seed}.wav") for seed in TAKES}
    bright = {}
    for seed in raws:
        bright[seed] = np.log(dsp.describe(folder / "raw" / f"{voice}_{seed}.wav")["centroid_hz"])
    middle = np.median(list(bright.values()))
    keep = sorted(sorted(TAKES, key=lambda k: (abs(bright[k] - middle), k))[:KEEP])
    level = {k: 10 * np.log10(np.mean(raws[k] ** 2)) for k in keep}
    median = np.median(list(level.values()))
    data = [raws[k] * 10 ** ((np.clip(level[k], median - SPREAD_DB, median + SPREAD_DB) - level[k]) / 20)
            for k in keep]
    gain = 10 ** (-4.0 / 20) / max(np.abs(d).max() for d in data)
    chosen[voice] = keep
    files = []
    for i, d in enumerate(data, 1):
        lib.write_pcm24(folder / f"wood_{voice}_{i}.wav", d * gain)
        files.append(folder / f"wood_{voice}_{i}.wav")
    return files


def render(folder):
    files = {voice: takes(voice, params, folder) for voice, params in VOICINGS.items()}
    creak = step({**VOICINGS["a"], "CREAK": 1.0}, chosen["a"][0], folder / "raw" / "creak.wav")
    lib.write_pcm24(folder / "wood_a_creak.wav", creak * 10 ** (-4.0 / 20) / np.abs(creak).max())
    loop("fridge", candidates.FRIDGE["f_mix"], folder / "fridge_loop_a4.wav")
    loop("drone", candidates.DRONE["q_mix"], folder / "drone_loop_a4.wav", seed=61)
    sequences = {"walk_original": [BASELINE / f"footstep_wood_{i}.wav" for i in range(1, 5)],
                 "walk_a": files["a"], "walk_b": files["b"]}
    for name, clips in sequences.items():
        walk(clips, folder / f"{name}.wav", steps=10)
    # one loudness for the three walks, so the comparison is not decided by level
    for name in sequences:
        path = folder / f"{name}.wav"
        data = lib.read(path)
        lib.write_pcm24(path, data * lib.level_gain(path, data, ("lufs", -29.0)))
    return sorted(p for p in folder.glob("*.wav"))


def encode(data, name):
    staged = OUT / "listen_tmp.wav"
    sf.write(staged, data, lib.RATE, subtype="PCM_24")
    lib.run(lib.FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", staged, "-map_metadata", "-1",
            "-fflags", "+bitexact", "-flags:a", "+bitexact", "-c:a", "libvorbis", "-q:a", "7",
            A4 / "audio" / f"{name}.ogg")


def page():
    def player(name, looped=False):
        return f'<audio controls preload="none" src="audio/{name}.ogg"{" loop" if looped else ""}></audio>'

    def table(rows):
        return "<table>" + "".join(f"<tr><th>{a}</th><td>{b}</td></tr>" for a, b in rows) + "</table>"

    def seam(name):
        return f"<br><small>loop point (last 4 s, then first 4 s)</small><br>{player(name + '_seam')}"

    body = [
        "<h2>1. Footsteps on a wooden floor: walking (the decision)</h2><p>Does it sound like a person walking on "
        "a wooden floor? Is it usable in a game? Which voicing is closer, or what is wrong with each? "
        "The three clips are at the same loudness.</p>",
        table([("original (rejected)", player("walk_original")), ("revised A: knock", player("walk_a")),
               ("revised B: soft", player("walk_b"))]),
        "<h2>2. Single steps</h2><p>Do the variants sound like one walker on one floor?</p>",
        table([(f"original {i}", player(f"footstep_wood_{i}")) for i in range(1, 5)]
              + [(f"A {i}", player(f"wood_a_{i}")) for i in range(1, 6)]
              + [(f"B {i}", player(f"wood_b_{i}")) for i in range(1, 6)]),
        "<h2>3. Optional: one creaking step (voicing A)</h2><p>Kept out of the walks. Does the creak help, "
        "or does it sound like something else (a frog, a synthesizer)?</p>",
        table([("A with creak", player("wood_a_creak"))]),
        "<h2>4. Secondary probe: refrigerator</h2>",
        table([("original (rejected)", player("fridge_loop", True)),
               ("revised", player("fridge_loop_a4", True) + seam("fridge_loop_a4"))]),
        "<h2>5. Secondary probe: flying drone (quadcopter hovering)</h2>",
        table([("original (rejected: musical)", player("drone_loop", True)),
               ("revised", player("drone_loop_a4", True) + seam("drone_loop_a4"))]),
    ]
    html = ('<!DOCTYPE html>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width">'
            "<title>M0001 A4 listening review</title>\n<style>body{font:16px/1.4 system-ui;max-width:44em;margin:2em "
            "auto;padding:0 1em}th{text-align:left;padding:.3em 1em .3em 0;font-weight:normal}audio{width:22em;"
            "max-width:100%}</style>\n<h1>M0001 A4 listening review</h1>\n<p>Record verdicts in "
            "<code>ACCEPTANCE.md</code>. Ogg Vorbis listening copies; originals are unchanged M0001 audio. "
            "All sounds are synthesized.</p>\n" + "\n".join(body) + "\n")
    (A4 / "index.html").write_text(html, encoding="utf-8", newline="\n")


def build():
    first = render(OUT / "final")
    second = render(OUT / "final_repeat")
    repeat = {a.stem: lib.pcm_hash(a) == lib.pcm_hash(b) for a, b in zip(first, second)}

    checks = {}
    for path in first:
        data = lib.read(path)
        looped = "loop" in path.stem
        one_shot = path.stem.startswith("wood_")
        checks[path.stem] = {"frames": len(data), "pcm_sha256": lib.pcm_hash(path),
                             **analysis.analyze(path, data, loop=looped, oneshot=one_shot)}
        if one_shot:
            checks[path.stem]["spectral"] = dsp.describe(path)

    shutil.rmtree(A4 / "audio", ignore_errors=True)
    (A4 / "audio").mkdir(parents=True)
    for path in first:
        data = lib.read(path)
        encode(data, path.stem)
        if "loop" in path.stem:
            span = 4 * lib.RATE
            encode(np.concatenate([data[-span:], data[:span]]), path.stem + "_seam")
    for name in [f"footstep_wood_{i}" for i in range(1, 5)] + ["fridge_loop", "drone_loop"]:
        shutil.copyfile(BASELINE_OGG / f"{name}.ogg", A4 / "audio" / f"{name}.ogg")
    page()

    EVIDENCE.mkdir(parents=True, exist_ok=True)
    (EVIDENCE / "assets.json").write_text(json.dumps(
        {"repeat_render_identical": repeat, "all_identical": all(repeat.values()),
         "takes": {"candidates": TAKES, "kept": chosen, "rule": f"{KEEP} nearest median spectral centroid; "
                   f"level limited to median +/- {SPREAD_DB} dB; creak reuses A take 1"},
         "parameters": {"wood_a": VOICINGS["a"], "wood_b": VOICINGS["b"],
                        "fridge": candidates.FRIDGE["f_mix"], "drone": candidates.DRONE["q_mix"]},
         "checks": checks}, indent=1) + "\n", encoding="utf-8", newline="\n")
    dsp.picture([BASELINE / "footstep_wood_1.wav", OUT / "final" / "wood_a_1.wav", OUT / "final" / "wood_b_1.wav"],
                EVIDENCE / "footstep_before_after.png")
    dsp.picture([OUT / "final" / "walk_original.wav", OUT / "final" / "walk_a.wav", OUT / "final" / "walk_b.wav"],
                EVIDENCE / "walk_before_after.png")
    dsp.picture([BASELINE / "fridge_loop.wav", OUT / "final" / "fridge_loop_a4.wav",
                 BASELINE / "drone_loop.wav", OUT / "final" / "drone_loop_a4.wav"],
                EVIDENCE / "loops_before_after.png")
    print(f"{len(first)} masters; repeat identical: {all(repeat.values())}")
    for name, c in checks.items():
        print(name, json.dumps({k: v for k, v in c.items() if k not in ("pcm_sha256", "spectral", "channels")})[:230])
