# Disposable provisioning for the M0001 A3 perception preflight.
# Everything lands in .tools/audio-perception/; remove it with cleanup.ps1.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\env.ps1"

uv python install 3.13.18 --no-bin --no-registry
if ($LASTEXITCODE) { throw 'python install failed' }
uv venv "$PerceptionRoot\venv" --python 3.13.18 --allow-existing
if ($LASTEXITCODE) { throw 'venv failed' }
uv pip sync "$PSScriptRoot\requirements.lock" --python $PerceptionPython --require-hashes --torch-backend cpu
if ($LASTEXITCODE) { throw 'sync failed' }
& $PerceptionPython -I -B "$PSScriptRoot\fetch_models.py"
if ($LASTEXITCODE) { throw 'model download failed' }
