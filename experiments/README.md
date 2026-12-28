# M0001 experiments

Research code, not a production interface.

## Reproduce

Windows 11, PowerShell, from the repository root. Provisioning needs network access and `uv`; rendering needs no audio device.

```powershell
.\provisioning\provision.ps1
```

```powershell
.\.tools\venv\Scripts\python.exe experiments\build.py
```

```powershell
.\.tools\venv\Scripts\python.exe experiments\controls.py
```

TypeScript comparison (needs Bun 1.4.5 and the outputs of `build.py`):

```powershell
Push-Location ts; bun install --frozen-lockfile; Pop-Location; bun ts\compare.ts
```

Keep the repository under a path without characters outside the system code page: Csound cannot write to one.

## Where things are

| Path | Content |
|---|---|
| `01_door` … `06_drone` | Csound and SuperCollider sources |
| `07_calm`, `08_tension` | music21 scores; Csound percussion and texture instruments |
| `lib.py` | renderer invocation, export, loop handling |
| `build_sfx.py`, `build_music.py` | seeds, lengths, level targets, stem trims |
| `analysis.py`, `stems.py`, `controls.py` | metrics, previews, stem checks, injected defects |
| `page.py`, `build.py` | listening page; full render, evidence and package |
| `build/m0001/wav/` | 24-bit masters (generated, not committed) |
| `evidence/m0001/` | metrics, previews, exact command lines (`invocations.json`), versions, hashes (`assets.json`) |

Every command line that `build.py` runs, with its environment, is recorded in `evidence/m0001/invocations.json`. To rerender one asset group, call `build_sfx.build({"glass"})` or `build_music.build({"calm"})` from Python with `experiments` on the path.
