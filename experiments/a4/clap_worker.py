"""Long-lived CLAP process for iterative inquiry: a folder queue, no server.

Run with the disposable perception environment (see worker.ps1). Audio embeddings
are cached by file content, so follow-up text questions cost only text embedding.
Stops when `stop` appears in the queue folder or after two idle hours.
"""
import hashlib, json, sys, time
from pathlib import Path

START = time.perf_counter()
import numpy as np
import torch
from transformers import ClapModel, ClapProcessor

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "perception"))
import common

IMPORT_S = time.perf_counter() - START
QUEUE = common.REPO / "build" / "m0001-a4" / "queue"
CACHE = common.REPO / ".tools" / "audio-perception" / "embeddings"
RATE, WINDOW = 48000, 480000


def tensor(out):
    return out if isinstance(out, torch.Tensor) else out.pooler_output


def main():
    QUEUE.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    (QUEUE / "stop").unlink(missing_ok=True)
    started = time.perf_counter()
    processor = ClapProcessor.from_pretrained(common.MODELS / "clap")
    model = ClapModel.from_pretrained(common.MODELS / "clap").eval()
    print(f"ready: imports {IMPORT_S:.1f}s, load {time.perf_counter() - started:.1f}s", flush=True)
    texts = {}

    def embed_text(prompts):
        missing = [p for p in prompts if p not in texts]
        if missing:
            inputs = processor(text=missing, return_tensors="pt", padding=True)
            with torch.inference_mode():
                e = torch.nn.functional.normalize(tensor(model.get_text_features(**inputs)), dim=-1)
            texts.update(zip(missing, e))
        return torch.stack([texts[p] for p in prompts]), len(missing)

    def embed_audio(path):
        data = Path(path).read_bytes()
        cached = CACHE / (hashlib.sha256(data).hexdigest() + ".npy")
        if cached.exists():
            return torch.from_numpy(np.load(cached)), True
        x, sr = common.sf.read(path, dtype="float32", always_2d=True)
        x = x.mean(axis=1)
        if sr != RATE:
            x = common.soxr.resample(x, sr, RATE).astype(np.float32)
        # explicit windows: the processor would otherwise crop long input at random
        starts = [0] if len(x) <= WINDOW else [0, len(x) - WINDOW]
        rows = []
        for s in starts:
            inputs = processor(audio=x[s:s + WINDOW], sampling_rate=RATE, return_tensors="pt")
            with torch.inference_mode():
                rows.append(tensor(model.get_audio_features(**inputs))[0])
        e = torch.nn.functional.normalize(torch.nn.functional.normalize(torch.stack(rows), dim=-1).mean(0), dim=0)
        np.save(cached, e.numpy())
        return e, False

    idle = time.time()
    while not (QUEUE / "stop").exists() and time.time() - idle < 7200:
        for request in sorted(QUEUE.glob("*.request.json")):
            answer = request.with_name(request.name.replace(".request.", ".response."))
            try:
                q = json.loads(request.read_text(encoding="utf-8"))
                t0 = time.perf_counter()
                audio = [embed_audio(f) for f in q["files"]]
                t1 = time.perf_counter()
                text, new_texts = embed_text(q["prompts"])
                cos = (torch.stack([a for a, _ in audio]) @ text.T).numpy()
                t2 = time.perf_counter()
                out = {"cosine": np.round(cos, 4).tolist(),
                       "audio_cached": [c for _, c in audio], "new_texts": new_texts,
                       "audio_s": round(t1 - t0, 3), "text_and_score_s": round(t2 - t1, 4),
                       "memory_mb": common.memory_mb()}
            except Exception as e:  # report to the caller, keep serving
                out = {"error": repr(e)}
            tmp = answer.with_suffix(".tmp")
            tmp.write_text(json.dumps(out), encoding="utf-8")
            request.unlink()
            tmp.replace(answer)
            idle = time.time()
        time.sleep(0.05)
    print("stopped", flush=True)


if __name__ == "__main__":
    main()
