"""Independent audio decoder (libsndfile). Reads a JSON list of jobs on stdin, prints JSON facts.

Each job: {"path": file, "raw": optional float32 interleaved output path}. ffmpeg is not used for
frame counts because its Vorbis decoding does not trim to the stream's final granule position.
"""
import json
import sys

import numpy as np
import soundfile as sf

out = []
for job in json.load(sys.stdin):
    try:
        with sf.SoundFile(job["path"]) as f:
            data = f.read(dtype="float32", always_2d=True)
            fact = {"format": f.format, "subtype": f.subtype, "sampleRate": f.samplerate,
                    "channels": f.channels, "frames": int(len(data))}
        fact["finite"] = bool(np.isfinite(data).all())
        if job.get("raw"):
            data.astype("<f4").tofile(job["raw"])
    except Exception as e:  # reported per file; the caller treats it as a contract failure
        fact = {"error": f"{type(e).__name__}: {e}"}
    out.append(fact)
json.dump({"libsndfile": sf.__libsndfile_version__, "files": out}, sys.stdout)
