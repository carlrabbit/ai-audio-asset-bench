"""Which decoder prompt reproduces the captioner card's published predictions?

The checkpoint is a multilingual Whisper. Recent Transformers then detects a
"language" per clip and inserts it into the decoder prompt unless one is given.
"""
import time

import torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor

import common

processor = WhisperProcessor.from_pretrained(common.MODELS / "whisper_processor")
model = WhisperForConditionalGeneration.from_pretrained(common.MODELS / "captioner").eval()
model.generation_config.forced_decoder_ids = None
model.config.forced_decoder_ids = None

VARIANTS = {
    "card_code": {},
    "language_en": {"language": "en", "task": "transcribe"},
    "language_en_notimestamps": {"language": "en", "task": "transcribe", "return_timestamps": False},
}
out = {}
for name in [*common.CONTROLS, "door_close", "drone_loop"]:
    feats = processor.feature_extractor(common.load(name, 16000)[:480000], sampling_rate=16000,
                                        return_tensors="pt").input_features
    for variant, kwargs in VARIANTS.items():
        t = time.perf_counter()
        with torch.inference_mode():
            ids = model.generate(feats, max_new_tokens=400, num_beams=1, do_sample=False,
                                 use_cache=True, **kwargs)
        raw = processor.batch_decode(ids, skip_special_tokens=False)[0]
        out.setdefault(name, {})[variant] = {"raw": raw, "seconds": round(time.perf_counter() - t, 2)}
        print(name, variant, out[name][variant]["seconds"], raw[:330], flush=True)
common.save("decoding_check.json", out)
