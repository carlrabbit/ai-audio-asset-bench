"""Inputs, audio loading and measurement shared by the two perception runs."""
import hashlib, json, os, platform, subprocess, sys
from importlib.metadata import version
from pathlib import Path

import numpy as np
import psutil
import soundfile as sf
import soxr

REPO = Path(__file__).resolve().parents[2]
MODELS = REPO / ".tools" / "audio-perception" / "models"
WAV = REPO / "build" / "m0001" / "wav"
EVIDENCE = REPO / "evidence" / "m0001" / "perception"

FOOTSTEPS = [f"footstep_{s}_{i}" for s in ("wood", "gravel", "metal", "snow") for i in range(1, 5)]
ASSETS = ["door_open", "door_close", "glass_csound", "fridge_loop", "drone_loop",
          "rain_csound_loop", "wind_csound_loop", "calm_mix", "tension_mix"]
# The model card's example clips: a check that the integration reproduces published behaviour.
CONTROLS = {
    "control_groan": "example_01_vocal_burst_groan.mp3",
    "control_sonar": "example_02_sonar_beeps.mp3",
    "control_edm": "example_03_upbeat_electronic_music.mp3",
    "control_whine": "example_04_mechanical_whine.mp3",
}


def paths():
    out = {n: WAV / f"{n}.wav" for n in FOOTSTEPS + ASSETS}
    out.update({n: MODELS / "captioner" / "examples" / f for n, f in CONTROLS.items()})
    return out


def load(name, rate):
    """Mono float32 at `rate`. `walk_<surface>` joins the four variants with 0.4 s gaps."""
    if name.startswith("walk_"):
        gap = np.zeros(int(0.4 * rate), np.float32)
        steps = [load(f"footstep_{name[5:]}_{i}", rate) for i in range(1, 5)]
        return np.concatenate([x for s in steps for x in (s, gap)])
    x, sr = sf.read(paths()[name], dtype="float32", always_2d=True)
    x = x.mean(axis=1)
    return x if sr == rate else soxr.resample(x, sr, rate).astype(np.float32)


def file_facts(names):
    out = {}
    for n in names:
        p = paths()[n]
        i = sf.info(p)
        out[n] = {"path": p.relative_to(REPO).as_posix(), "seconds": round(i.duration, 3),
                  "rate": i.samplerate, "channels": i.channels,
                  "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}
    return out


def memory_mb():
    m = psutil.Process().memory_info()
    return {"rss": round(m.rss / 2**20), "peak_working_set": round(m.peak_wset / 2**20),
            "peak_commit": round(m.peak_pagefile / 2**20)}


def host():
    import torch
    cpu = subprocess.run(["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"],
                         capture_output=True, text=True).stdout.strip()
    vm = psutil.virtual_memory()
    return {"cpu": cpu, "cores": psutil.cpu_count(False), "logical": psutil.cpu_count(True),
            "ram_gb": round(vm.total / 2**30, 1), "ram_available_gb_at_start": round(vm.available / 2**30, 1),
            "os": platform.platform(), "python": sys.version.split()[0],
            "torch": torch.__version__, "torch_threads": torch.get_num_threads(),
            "cuda_available": torch.cuda.is_available(),
            "packages": {p: version(p) for p in ("torch", "transformers", "tokenizers", "safetensors",
                                                 "huggingface_hub", "numpy", "soundfile", "soxr")},
            "offline": os.environ.get("HF_HUB_OFFLINE") == "1"}


def save(name, data):
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    (EVIDENCE / name).write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8")
