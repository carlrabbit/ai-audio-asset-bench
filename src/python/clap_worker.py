"""Session-scoped CPU CLAP process: a folder queue, no server.

    clap_worker.py <model dir> <cache dir> <queue dir> <model identity>

Audio embeddings are cached by file content and model identity. It exits when `stop` appears in the
queue folder or after 30 idle minutes.
"""
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import soxr
import torch
from transformers import ClapModel, ClapProcessor

MODEL, CACHE, QUEUE = map(Path, sys.argv[1:4])
IDENTITY = sys.argv[4]  # model revision and weights digest
PREPROCESSING = "mono-mean;48k;first+last-10s;v1"
RATE, WINDOW, IDLE_LIMIT = 48000, 480000, 1800


def tensor(out):
    return out if isinstance(out, torch.Tensor) else out.pooler_output


def publish(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data), encoding="utf-8")
    os.replace(tmp, path)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    started = time.perf_counter()
    processor = ClapProcessor.from_pretrained(MODEL)
    model = ClapModel.from_pretrained(MODEL).eval()
    publish(QUEUE / "worker.json", {"pid": os.getpid(), "model": IDENTITY, "loadSeconds": round(time.perf_counter() - started, 1)})
    texts = {}

    def embed_audio(path):
        raw = Path(path).read_bytes()
        key = hashlib.sha256(raw + IDENTITY.encode() + PREPROCESSING.encode()).hexdigest()
        cached = CACHE / f"{key}.npy"
        digest = hashlib.sha256(raw).hexdigest()
        if cached.exists():
            return np.load(cached), True, digest
        x, sr = sf.read(path, dtype="float32", always_2d=True)
        x = x.mean(axis=1)
        if sr != RATE:
            x = soxr.resample(x, sr, RATE).astype(np.float32)
        # explicit windows: the processor would otherwise crop long input at random
        starts = [0] if len(x) <= WINDOW else [0, len(x) - WINDOW]
        rows = []
        for s in starts:
            inputs = processor(audio=x[s:s + WINDOW], sampling_rate=RATE, return_tensors="pt")
            with torch.inference_mode():
                rows.append(tensor(model.get_audio_features(**inputs))[0])
        e = torch.nn.functional.normalize(torch.stack(rows), dim=-1).mean(0)
        e = torch.nn.functional.normalize(e, dim=0).numpy()
        np.save(cached, e)
        return e, False, digest

    def embed_texts(prompts):
        missing = [p for p in prompts if p not in texts]
        if missing:
            inputs = processor(text=missing, return_tensors="pt", padding=True)
            with torch.inference_mode():
                e = torch.nn.functional.normalize(tensor(model.get_text_features(**inputs)), dim=-1).numpy()
            texts.update(zip(missing, e))
        return np.stack([texts[p] for p in prompts])

    idle = time.time()
    while not (QUEUE / "stop").exists() and time.time() - idle < IDLE_LIMIT:
        for request in sorted(QUEUE.glob("*.request.json")):
            answer = request.with_name(request.name.replace(".request.", ".response."))
            try:
                q = json.loads(request.read_text(encoding="utf-8"))
                t0 = time.perf_counter()
                audio = [embed_audio(f) for f in q["files"]]
                against = [embed_audio(f) for f in q.get("against", [])]
                a = np.stack([e for e, _, _ in audio])
                if q.get("prompts"):
                    other = embed_texts(q["prompts"])
                else:
                    other = np.stack([e for e, _, _ in against])
                out = {"cosine": np.round(a @ other.T, 4).astype(float).tolist(),
                       "model": IDENTITY,
                       "files": [{"sha256": d, "cached": c} for _, c, d in audio],
                       "against": [{"sha256": d, "cached": c} for _, c, d in against],
                       "seconds": round(time.perf_counter() - t0, 3)}
            except Exception as e:  # report to the caller, keep serving
                out = {"error": f"{type(e).__name__}: {e}"}
            publish(answer, out)
            request.unlink()
            idle = time.time()
        time.sleep(0.05)
    (QUEUE / "worker.json").unlink(missing_ok=True)


if __name__ == "__main__":
    main()
