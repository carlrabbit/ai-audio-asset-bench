# CLAP-assisted authoring (M0001 A4)

Research code. Findings: [report](../../docs/research/2026-12-28-m0001-clap-authoring.md).

Needs the M0001 toolchain (`provisioning/provision.ps1`) and the M0001 masters in `build/m0001/wav/`. Rendering alone needs nothing else. From the repository root:

```powershell
.\.tools\venv\Scripts\python.exe -B experiments\a4\render.py final
```

For inquiry, provision CLAP into the disposable directory (about 0.6 GB of weights) and leave the worker running in its own terminal:

```powershell
pwsh -File experiments/perception/provision.ps1 -Only clap -Record evidence/m0001/a4/models.json
```

```powershell
pwsh -File experiments/a4/worker.ps1
```

```powershell
.\.tools\venv\Scripts\python.exe -B experiments\a4\probes.py
```

```powershell
python experiments/a4/ask.py --why "what is investigated" --prompts "first description;second description" build/m0001-a4/probes/walk_baseline.wav
```

Create `build/m0001-a4/queue/stop` to end the worker, then remove the installation:

```powershell
pwsh -File experiments/perception/cleanup.ps1
```

| File | Content |
|---|---|
| `wood_step.csd`, `fridge.csd`, `drone.csd` | Csound sources |
| `candidates.py` | every parameter set tried, with its hypothesis |
| `render.py`, `final.py` | candidate and final rendering, take selection, listening page |
| `clap_worker.py`, `ask.py` | persistent CLAP process with audio-embedding cache; recorded questions |
| `probes.py`, `dsp.py` | control signals, walking sequences, DSP measurements |
