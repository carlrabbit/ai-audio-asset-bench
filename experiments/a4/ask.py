"""Ask the running CLAP worker one question and record it.

    python experiments/a4/ask.py --why "..." --prompts "a ;b ;c" file.wav [file.wav ...]

Scores are raw cosine similarities: relative evidence within one question, not
probabilities. The mean over the given prompts is also shown subtracted (rel),
which separates "likes this file more" from "likes this wording more".
"""
import argparse, json, sys, time, uuid
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
QUEUE = REPO / "build" / "m0001-a4" / "queue"
LOG = REPO / "evidence" / "m0001" / "a4" / "inquiries.jsonl"

p = argparse.ArgumentParser()
p.add_argument("--why", required=True, help="the question being investigated")
p.add_argument("--prompts", required=True, help="descriptions separated by ';'")
p.add_argument("files", nargs="+")
a = p.parse_args()

prompts = [s.strip() for s in a.prompts.split(";") if s.strip()]
files = [str(Path(f).resolve()) for f in a.files]
ident = f"{time.time_ns()}-{uuid.uuid4().hex[:6]}"
QUEUE.mkdir(parents=True, exist_ok=True)
tmp = QUEUE / f"{ident}.tmp"
tmp.write_text(json.dumps({"files": files, "prompts": prompts}), encoding="utf-8")
started = time.perf_counter()
tmp.replace(QUEUE / f"{ident}.request.json")
answer = QUEUE / f"{ident}.response.json"
while not answer.exists():
    if time.perf_counter() - started > 180:
        sys.exit("no answer: is worker.ps1 running?")
    time.sleep(0.05)
time.sleep(0.02)
r = json.loads(answer.read_text(encoding="utf-8"))
answer.unlink()
if "error" in r:
    sys.exit(r["error"])
wall = round(time.perf_counter() - started, 3)

names = [Path(f).stem for f in files]
width = max(12, max(map(len, names)) + 1)
print(f"Q: {a.why}")
print(" " * 46 + "".join(n.rjust(width) for n in names))
for j, text in enumerate(prompts):
    print(f"{text[:45]:46}" + "".join(f"{r['cosine'][i][j]:{width}.3f}" for i in range(len(files))))
print(f"(audio cached {sum(r['audio_cached'])}/{len(files)}, new texts {r['new_texts']}, "
      f"audio {r['audio_s']}s, text+score {r['text_and_score_s']}s, round trip {wall}s)")

LOG.parent.mkdir(parents=True, exist_ok=True)
with LOG.open("a", encoding="utf-8", newline="\n") as f:
    f.write(json.dumps({"why": a.why, "files": [Path(x).relative_to(REPO).as_posix() for x in files],
                        "prompts": prompts, "cosine": r["cosine"],
                        "latency_s": {"audio": r["audio_s"], "text_and_score": r["text_and_score_s"], "round_trip": wall},
                        "audio_cached": r["audio_cached"], "new_texts": r["new_texts"],
                        "peak_working_set_mb": r["memory_mb"]["peak_working_set"]}) + "\n")
