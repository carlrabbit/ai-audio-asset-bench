"""LAION sound-effect captioning (Whisper Small), CPU only, greedy decoding."""
import time

START = time.perf_counter()
import torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor

import common

IMPORT_S = time.perf_counter() - START
RATE = 16000

NAMES = (["footstep_wood_1", "footstep_wood_2", "footstep_gravel_1", "footstep_metal_1", "footstep_snow_1",
          "walk_wood", "walk_gravel", "walk_metal", "walk_snow"]
         + common.ASSETS + list(common.CONTROLS))


def main():
    machine = common.host()
    t = time.perf_counter()
    processor = WhisperProcessor.from_pretrained(common.MODELS / "whisper_processor")
    model, info = WhisperForConditionalGeneration.from_pretrained(
        common.MODELS / "captioner", output_loading_info=True)
    model.eval()
    # As the model card requires: no forced transcription prompt.
    model.generation_config.forced_decoder_ids = None
    model.config.forced_decoder_ids = None
    load_s = time.perf_counter() - t
    after_load = common.memory_mb()

    def caption(name):
        start = time.perf_counter()
        x = common.load(name, RATE)
        feats = processor.feature_extractor(x[:RATE * 30], sampling_rate=RATE,
                                            return_tensors="pt").input_features
        prepared = time.perf_counter()
        with torch.inference_mode():
            # use_cache: the checkpoint config ships it disabled (a training setting).
            # language/task: without them Transformers detects a "language" per clip and the
            # captions degrade (see check_decoding.py).
            ids = model.generate(feats, max_new_tokens=400, num_beams=1, do_sample=False, use_cache=True,
                                 language="en", task="transcribe")
        end = time.perf_counter()
        return {
            "caption": processor.batch_decode(ids, skip_special_tokens=True)[0].strip(),
            "generated_tokens": int(ids.shape[1]),
            "audio_seconds": round(len(x) / RATE, 2),
            "truncated_to_30s": len(x) > RATE * 30,
            "prepare_s": round(prepared - start, 3),
            "total_s": round(end - start, 3),
        }

    first = caption("footstep_wood_1")
    results = {}
    for run in range(2):
        for n in NAMES:
            r = caption(n)
            if run == 0:
                results[n] = {**r, "total_s": [r["total_s"]]}
            else:
                if r["caption"] != results[n]["caption"]:
                    raise SystemExit(f"non-deterministic caption for {n}")
                results[n]["total_s"].append(r["total_s"])
            print(run, n, r["total_s"], r["caption"][:100], flush=True)

    common.save("captioner.json", {
        "host": machine,
        "loading": {k: sorted(map(str, v)) for k, v in info.items()},
        "settings": {"max_new_tokens": 400, "num_beams": 1, "do_sample": False, "use_cache": True,
                     "language": "en", "task": "transcribe"},
        "files": common.file_facts([n for n in NAMES if not n.startswith("walk_")]),
        "results": results,
        "timing_s": {"imports": round(IMPORT_S, 2), "model_load": round(load_s, 2),
                     "first_inference": first["total_s"]},
        "memory_mb": {"after_load": after_load, "end": common.memory_mb()},
    })


if __name__ == "__main__":
    main()
