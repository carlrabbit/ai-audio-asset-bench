"""Experiments 1-6: render, export and describe the sound effect and ambience assets."""
import numpy as np

from lib import (BUILD, RATE, RAW, REPO, WAV, crossfade_loop, level_gain, pcm_hash, read,
                 render_csound, render_supercollider, write_float, write_pcm24)

EXP = REPO / "experiments"
SURFACES = {1: "wood", 2: "gravel", 3: "metal", 4: "snow"}
VARIANT_SEEDS = (101, 202, 303, 404)


def export(asset_id, data, target, meta, gain=None):
    """One documented linear gain, then 24-bit PCM."""
    staged = RAW / f"{asset_id}.staged.wav"
    write_float(staged, data)
    if gain is None:
        gain = level_gain(staged, data, target)
    out = WAV / f"{asset_id}.wav"
    write_pcm24(out, data * gain)
    meta.update(id=asset_id, file=out.name, sample_rate=RATE, frames=len(data),
                export_gain_db=round(float(20 * __import__("math").log10(gain)), 2),
                level_target=list(target), pcm_sha256=pcm_hash(out))
    return meta


def trim_tail(data, peak, floor_db=-66.0, fade=960):
    """Cut what is inaudible after the decay, relative to the loudest variant of the surface."""
    loud = np.flatnonzero(np.abs(data).max(axis=1) >= peak * 10 ** (floor_db / 20))
    out = data[:min(len(data), loud[-1] + 1 + fade)].copy()
    out[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return out


def footstep_components():
    folder = BUILD / "components"
    for surface in SURFACES:
        # long enough for each surface's modes to decay (metal rings for more than 1 s)
        heel = {1: 0.8, 2: 0.3, 3: 2.0, 4: 0.3}[surface]
        for kind, label, count, length in ((1, "heel", 3, heel), (2, "grain", 6, 0.3 if surface == 3 else 0.1)):
            for index in range(1, count + 1):
                seed = surface * 1000 + kind * 100 + index
                render_csound(EXP / "02_footsteps" / "components.csd", folder / f"{label}_{surface}_{index}.wav",
                              {"SEED": seed, "SURFACE": surface, "KIND": kind, "LENGTH": length})
    return folder


def build(only=None):
    want = lambda name: only is None or name in only
    assets = []

    if want("door"):
        for action, macro in (("open", {"OPEN": 1}), ("close", {})):
            raw = RAW / f"door_{action}.wav"
            render_csound(EXP / "01_door" / "door.csd", raw, {"SEED": 11, **macro})
            assets.append(export(f"door_{action}", read(raw), ("peak", -3.0), {
                "experiment": 1, "kind": "oneshot", "tool": "csound", "seed": 11,
                "source": "experiments/01_door/door.csd"}))

    if want("footsteps"):
        folder = footstep_components()
        for surface, name in SURFACES.items():
            rendered = []
            for n, seed in enumerate(VARIANT_SEEDS, 1):
                raw = RAW / f"footstep_{name}_{n}.wav"
                length = {"wood": 1.0, "metal": 2.3}.get(name, 0.6)
                render_csound(EXP / "02_footsteps" / "compose.csd", raw,
                              {"SEED": seed + surface, "SURFACE": surface, "LENGTH": length}, ssdir=folder)
                rendered.append((n, seed + surface, read(raw)))
            # one gain per surface keeps the natural level differences between variants
            peak = max(abs(d).max() for _, _, d in rendered)
            gain = 10 ** (-4.0 / 20) / peak
            for n, seed, data in rendered:
                assets.append(export(f"footstep_{name}_{n}", trim_tail(data, peak), ("peak", -4.0), {
                    "experiment": 2, "kind": "oneshot", "tool": "csound+samples", "seed": seed,
                    "surface": name, "variant": n,
                    "source": "experiments/02_footsteps/{components,compose}.csd"}, gain=gain))

    if want("glass"):
        for tool in ("csound", "supercollider"):
            raw = RAW / f"glass_{tool}.wav"
            if tool == "csound":
                render_csound(EXP / "03_glass" / "glass.csd", raw, {"SEED": 31})
            else:
                render_supercollider(EXP / "03_glass" / "glass.scd", raw, {"SEED": 31})
            data = read(raw)[:int(2.5 * RATE)]
            assets.append(export(f"glass_{tool}", data, ("peak", -3.0), {
                "experiment": 3, "kind": "oneshot", "tool": tool, "seed": 31,
                "source": f"experiments/03_glass/glass.{'csd' if tool == 'csound' else 'scd'}"}))

    if want("fridge"):
        raw = RAW / "fridge.wav"
        render_csound(EXP / "04_fridge" / "fridge.csd", raw, {"SEED": 41})
        full = read(raw)
        loop = crossfade_loop(full, 8 * RATE, RATE // 2, "linear")
        assets.append(export("fridge_loop", loop, ("lufs", -26.0), {
            "experiment": 4, "kind": "loop", "tool": "csound", "seed": 41,
            "loop": {"start": 0, "end": 8 * RATE, "crossfade_s": 0.5, "law": "linear"},
            "source": "experiments/04_fridge/fridge.csd"}))

    if want("weather"):
        for layer, seed in (("rain", 51), ("wind", 52)):
            for tool in ("csound", "supercollider"):
                raw = RAW / f"{layer}_{tool}.wav"
                if tool == "csound":
                    macros = {"SEED": seed, **({"RAIN": 1} if layer == "rain" else {})}
                    render_csound(EXP / "05_weather" / "weather.csd", raw, macros)
                else:
                    render_supercollider(EXP / "05_weather" / "weather.scd", raw, {"SEED": seed, "LAYER": layer})
                loop = crossfade_loop(read(raw), 16 * RATE, RATE, "power")
                assets.append(export(f"{layer}_{tool}_loop", loop, ("lufs", -23.0), {
                    "experiment": 5, "kind": "loop", "tool": tool, "seed": seed,
                    "loop": {"start": 0, "end": 16 * RATE, "crossfade_s": 1.0, "law": "power"},
                    "source": f"experiments/05_weather/weather.{'csd' if tool == 'csound' else 'scd'}"}))

    if want("drone"):
        raw = RAW / "drone.wav"
        render_csound(EXP / "06_drone" / "drone.csd", raw, {"SEED": 61})
        full = read(raw)
        # skip the first 1 s so the loop starts with a filled reverb
        loop = crossfade_loop(full[RATE:], 16 * RATE, RATE, "linear")
        assets.append(export("drone_loop", loop, ("lufs", -23.0), {
            "experiment": 6, "kind": "loop", "tool": "csound", "seed": 61,
            "loop": {"start": 0, "end": 16 * RATE, "crossfade_s": 1.0, "law": "linear"},
            "source": "experiments/06_drone/drone.csd"}))
    return assets
