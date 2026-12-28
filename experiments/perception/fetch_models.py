"""Download pinned model files into the disposable directory and record provenance.

Only data files are fetched (weights, configs, tokenizer files, four card example
clips). No repository code is downloaded or executed.
"""
import argparse, hashlib, json, os, sys
from pathlib import Path

from huggingface_hub import HfApi, snapshot_download

REPO = Path(__file__).resolve().parents[2]
ROOT = REPO / ".tools" / "audio-perception"
OUT = REPO / "evidence" / "m0001" / "perception" / "models.json"

TOKENIZER = ["tokenizer.json", "tokenizer_config.json", "vocab.json", "merges.txt",
             "special_tokens_map.json"]
MODELS = {
    "clap": ("laion/clap-htsat-unfused", "8fa0f1c6d0433df6e97c127f64b2a1d6c0dcda8a",
             ["README.md", "config.json", "preprocessor_config.json", "pytorch_model.bin", *TOKENIZER]),
    "captioner": ("laion/sound-effect-captioning-whisper", "bb36f9c6534037a8d1d78cff97d119dd37da478a",
                  ["README.md", "config.json", "generation_config.json", "model.safetensors",
                   "preprocessor_config.json", "examples/*.mp3"]),
    # The captioner card says to take the processor from the base repository.
    "whisper_processor": ("openai/whisper-small", "973afd24965f72e36ca33b3055d56a652f456b4d",
                          ["README.md", "preprocessor_config.json", "normalizer.json",
                           "added_tokens.json", *TOKENIZER]),
}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


args = argparse.ArgumentParser()
args.add_argument("--only", choices=sorted(MODELS), action="append", help="fetch a subset (default: all)")
args.add_argument("--record", type=Path, default=OUT, help="provenance file to write")
args = args.parse_args()
OUT = args.record

record = {}
for key, (repo_id, revision, patterns) in MODELS.items():
    if args.only and key not in args.only:
        continue
    info = HfApi().model_info(repo_id, revision=revision, files_metadata=True)
    local = Path(snapshot_download(repo_id, revision=revision, allow_patterns=patterns,
                                   local_dir=ROOT / "models" / key))
    remote = {s.rfilename: s for s in info.siblings}
    files = {}
    for p in sorted(local.rglob("*")):
        rel = p.relative_to(local).as_posix()
        if not p.is_file() or rel not in remote:
            continue
        digest = sha256(p)
        lfs = remote[rel].lfs
        if lfs and lfs.sha256 != digest:
            sys.exit(f"hash mismatch: {repo_id} {rel}")
        files[rel] = {"bytes": p.stat().st_size, "sha256": digest,
                      "verified_against_hub_lfs": bool(lfs)}
    record[key] = {"repo": repo_id, "revision": revision,
                   "license": (info.card_data or {}).get("license"),
                   "gated": info.gated, "files": files}
    print(key, repo_id, sum(f["bytes"] for f in files.values()), "bytes")
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(record, indent=1) + "\n", encoding="utf-8")
