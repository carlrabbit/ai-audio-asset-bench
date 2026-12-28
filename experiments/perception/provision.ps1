# Disposable provisioning for the M0001 A3 perception preflight.
# Everything lands in .tools/audio-perception/; remove it with cleanup.ps1.
# -Only clap -Record <file> fetches one model and writes its provenance elsewhere (A4).
param([string]$Only, [string]$Record)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\env.ps1"

uv python install 3.13.18 --no-bin --no-registry
if ($LASTEXITCODE) { throw 'python install failed' }
uv venv "$PerceptionRoot\venv" --python 3.13.18 --allow-existing
if ($LASTEXITCODE) { throw 'venv failed' }
uv pip sync "$PSScriptRoot\requirements.lock" --python $PerceptionPython --require-hashes --torch-backend cpu
if ($LASTEXITCODE) { throw 'sync failed' }
$fetch = @()
if ($Only) { $fetch += '--only', $Only }
if ($Record) { $fetch += '--record', $Record }
& $PerceptionPython -I -B "$PSScriptRoot\fetch_models.py" @fetch
if ($LASTEXITCODE) { throw 'model download failed' }
