# CPU audio-perception preflight (M0001 A3)

Disposable research scripts, not part of the bench toolchain. Findings: [report](../../docs/research/2026-12-28-m0001-perception.md).

Needs Windows, `uv`, `pwsh`, network access for provisioning, about 3.2 GB of disk, and the M0001 WAV masters in `build/m0001/wav/` (see [../README.md](../README.md)). Run from the repository root, in order. Re-running overwrites files in `evidence/m0001/perception/`.

```powershell
python -I -B experiments/perception/external_state.py build/before.json
```

```powershell
pwsh -File experiments/perception/provision.ps1
```

```powershell
pwsh -File experiments/perception/run.ps1
```

```powershell
pwsh -NoProfile -Command ". ./experiments/perception/env.ps1; & `$PerceptionPython -s -E -B experiments/perception/inventory.py; ./experiments/perception/coldload.ps1"
```

Optional, shows why `run_caption.py` sets `language="en"`:

```powershell
pwsh -NoProfile -Command ". ./experiments/perception/env.ps1; `$env:HF_HUB_OFFLINE='1'; & `$PerceptionPython -s -E -B experiments/perception/check_decoding.py"
```

```powershell
pwsh -File experiments/perception/cleanup.ps1
```

```powershell
python -I -B experiments/perception/external_state.py build/after.json
```

Compare `before.json` and `after.json`. All uv, Python, model and temporary caches are redirected into `.tools/audio-perception/` by `env.ps1`, for the current process only. `cleanup_verification.json` was written by hand-run comparison of those snapshots from two shells.
