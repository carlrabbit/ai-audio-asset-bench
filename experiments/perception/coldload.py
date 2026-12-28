"""Fresh-process cold load of one model: imports, then weights. Argument: clap | captioner."""
import json, sys, time

start = time.perf_counter()
import torch
if sys.argv[1] == "clap":
    from transformers import ClapModel as Model, ClapProcessor as Processor
    model_dir = processor_dir = "clap"
else:
    from transformers import WhisperForConditionalGeneration as Model, WhisperProcessor as Processor
    model_dir, processor_dir = "captioner", "whisper_processor"
import common
imported = time.perf_counter()
Processor.from_pretrained(common.MODELS / processor_dir)
Model.from_pretrained(common.MODELS / model_dir).eval()
loaded = time.perf_counter()
print(json.dumps({"model": sys.argv[1], "imports_s": round(imported - start, 2),
                  "load_s": round(loaded - imported, 2)}))
