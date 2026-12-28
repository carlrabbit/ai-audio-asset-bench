"""CLAP zero-shot labelling and audio-audio comparison, CPU only.

Scores are raw cosine similarities; `softmax` is relative to the offered label set
only and is not a calibrated probability.
"""
import time

START = time.perf_counter()
import numpy as np
import torch
from transformers import ClapModel, ClapProcessor

import common

IMPORT_S = time.perf_counter() - START
RATE, WINDOW = 48000, 48000 * 10

# Open set: every file competes against all of these.
BROAD = [
    "footsteps on a wooden floor", "footsteps on gravel", "footsteps on metal", "footsteps in snow",
    "footsteps on sand", "a door opening", "a door closing", "a creaking hinge", "glass breaking",
    "a refrigerator humming", "an electric transformer buzzing", "a fan running", "a car engine",
    "rain falling", "wind blowing", "a running stream", "a fire crackling", "a synthesizer drone",
    "a futuristic spaceship engine", "a synthesizer melody", "calm instrumental music",
    "tense suspenseful music", "a drum beat", "electronic beeping", "a person groaning",
    "a person speaking", "static noise", "a click", "something hitting a surface", "silence",
]
# Targeted competing sets: the intended description against plausible confusions.
FAMILIES = {
    "surface": (["footstep_", "walk_"], [
        "a footstep on a wooden floor", "a footstep on gravel", "a footstep on metal",
        "a footstep in snow"]),
    "fridge": (["fridge_"], [
        "a refrigerator humming", "an electric transformer buzzing", "a synthesizer drone",
        "a fan running", "a car engine idling", "air conditioning noise", "a microwave oven running"]),
    "drone": (["drone_"], [
        "a futuristic sci-fi drone ambience", "a synthesizer melody", "a musical chord being played",
        "a spaceship engine humming", "a low rumble", "an alarm siren"]),
    "rain": (["rain_"], [
        "rain falling", "a running stream", "frying food sizzling", "static noise", "a fire crackling",
        "wind blowing"]),
    "wind": (["wind_"], [
        "wind blowing", "ocean waves", "rain falling", "static noise", "traffic passing", "a waterfall"]),
    "door": (["door_"], [
        "a wooden door opening", "a wooden door closing", "a creaking floorboard", "a box being closed",
        "a metal gate", "a knock on wood"]),
    "glass": (["glass_"], [
        "a glass jar breaking", "keys jingling", "cutlery clattering", "wind chimes",
        "a ceramic plate breaking", "coins dropping"]),
    "music": (["calm_", "tension_"], [
        "calm peaceful instrumental music", "tense suspenseful music", "upbeat dance music",
        "sad orchestral music", "heroic epic music"]),
}


def windows(x):
    """Explicit 10 s windows: the processor would otherwise crop long input at random."""
    if len(x) <= WINDOW:
        return [x]
    starts = [0, len(x) - WINDOW]
    if len(x) > 3 * WINDOW:
        starts.insert(1, (len(x) - WINDOW) // 2)
    return [x[s:s + WINDOW] for s in starts]


def tensor(out):
    return out if isinstance(out, torch.Tensor) else out.pooler_output


def main():
    machine = common.host()
    local = common.MODELS / "clap"
    t = time.perf_counter()
    processor = ClapProcessor.from_pretrained(local)
    model, info = ClapModel.from_pretrained(local, output_loading_info=True)
    model.eval()
    load_s = time.perf_counter() - t
    after_load = common.memory_mb()
    scale = model.logit_scale_a.exp().item()

    def embed_text(labels, template="the sound of {}"):
        inputs = processor(text=[template.format(l) for l in labels], return_tensors="pt", padding=True)
        with torch.inference_mode():
            e = tensor(model.get_text_features(**inputs))
        return torch.nn.functional.normalize(e, dim=-1)

    def embed_audio(x):
        rows = []
        for w in windows(x):
            inputs = processor(audio=w, sampling_rate=RATE, return_tensors="pt")
            with torch.inference_mode():
                rows.append(tensor(model.get_audio_features(**inputs))[0])
        return torch.nn.functional.normalize(torch.stack(rows), dim=-1)

    t = time.perf_counter()
    broad = embed_text(BROAD)
    families = {k: (p, labels, embed_text(labels)) for k, (p, labels) in FAMILIES.items()}
    text_s = time.perf_counter() - t
    # Prompt-wording sensitivity: the same targeted sets as bare phrases.
    bare = {k: embed_text(labels, "{}") for k, (_, labels) in FAMILIES.items()}

    def score(audio, labels, text):
        per_window = (audio @ text.T).numpy()
        cos = per_window.mean(axis=0)
        soft = torch.softmax(torch.tensor(cos * scale), 0).numpy()
        order = np.argsort(-cos)
        out = [{"label": labels[i], "cosine": round(float(cos[i]), 4), "softmax": round(float(soft[i]), 4)}
               for i in order]
        tops = [labels[i] for i in per_window.argmax(axis=1)]
        return {"ranked": out, "top_per_window": tops}

    names = list(common.paths()) + [f"walk_{s}" for s in ("wood", "gravel", "metal", "snow")]
    t = time.perf_counter()
    embed_audio(common.load("footstep_wood_1", RATE))  # first inference, reported separately
    first_s = time.perf_counter() - t

    results, embeddings, latency = {}, {}, {}
    for run in range(3):
        for n in names:
            t = time.perf_counter()
            audio = embed_audio(common.load(n, RATE))
            res = {"windows": len(audio), "broad": score(audio, BROAD, broad)}
            res["broad"]["ranked"] = res["broad"]["ranked"][:8]
            for key, (prefixes, labels, text) in families.items():
                if n.startswith(tuple(prefixes)):
                    res["family"] = {"set": key, **score(audio, labels, text)}
            latency.setdefault(n, []).append(time.perf_counter() - t)
            if "family" in res:
                key = res["family"]["set"]
                res["family_bare_prompt"] = score(audio, families[key][1], bare[key])["ranked"][:2]
            if run == 0:
                results[n] = res
                embeddings[n] = torch.nn.functional.normalize(audio.mean(0), dim=0)
            elif not torch.allclose(embeddings[n], torch.nn.functional.normalize(audio.mean(0), dim=0), atol=1e-5):
                raise SystemExit(f"non-deterministic embedding for {n}")

    # Cross-check the embedding route against the model's own forward logits.
    inputs = processor(text=["the sound of rain falling"], audio=common.load("rain_csound_loop", RATE)[:WINDOW],
                       sampling_rate=RATE, return_tensors="pt", padding=True)
    with torch.inference_mode():
        forward = model(**inputs).logits_per_audio.item()
    own = (embed_audio(common.load("rain_csound_loop", RATE)[:WINDOW]) @ embed_text(["rain falling"]).T).item() * scale

    matrix_names = [n for n in names if not n.startswith("control_")]
    m = torch.stack([embeddings[n] for n in matrix_names])
    sim = (m @ m.T).numpy()
    reference = {n: [{"other": matrix_names[j], "cosine": round(float(sim[i, j]), 4)}
                     for j in np.argsort(-sim[i]) if j != i][:4] for i, n in enumerate(matrix_names)}

    common.save("clap.json", {
        "host": machine,
        "loading": {k: sorted(map(str, v)) for k, v in info.items()},
        "forward_check": {"model_logit": forward, "embedding_route_logit": own},
        "logit_scale": scale,
        "files": common.file_facts([n for n in names if not n.startswith("walk_")]),
        "results": results,
        "nearest_audio": reference,
        "similarity": {"names": matrix_names, "cosine": np.round(sim, 3).tolist()},
        "timing_s": {
            "imports": round(IMPORT_S, 2), "model_load": round(load_s, 2),
            "text_embeddings_all_labels": round(text_s, 2), "first_inference": round(first_s, 2),
            "per_file_end_to_end": {n: [round(v, 3) for v in vs] for n, vs in latency.items()},
        },
        "memory_mb": {"after_load": after_load, "end": common.memory_mb()},
    })


if __name__ == "__main__":
    main()
