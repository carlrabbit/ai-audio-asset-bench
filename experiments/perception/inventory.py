"""License and size inventory of the disposable environment (run before cleanup)."""
import os
from importlib.metadata import distributions

import common


def size(path):
    total = 0
    for root, _d, files in os.walk(path):
        total += sum(os.lstat(os.path.join(root, f)).st_size for f in files)
    return total


packages = {}
for d in sorted(distributions(), key=lambda d: d.metadata["Name"].lower()):
    m = d.metadata
    declared = m.get("License-Expression") or (m.get("License") or "").strip().split("\n")[0]
    packages[m["Name"]] = {
        "version": d.version,
        "license": declared[:100],
        "license_classifiers": [c.split(" :: ")[-1] for c in m.get_all("Classifier") or []
                                if c.startswith("License ::")],
        "license_files": sorted({f.name for f in d.files or []
                                 if f.name.upper().startswith(("LICENSE", "LICENCE", "COPYING", "NOTICE"))}),
    }

root = common.REPO / ".tools" / "audio-perception"
common.save("environment.json", {
    "disk_bytes": {p.name: size(p) for p in root.iterdir() if p.is_dir()},
    "packages": packages,
})
for name, p in packages.items():
    print(name, p["version"], p["license"] or p["license_classifiers"] or p["license_files"])
