# Dot-source to redirect every uv / Python / model / temp location into the
# disposable directory. Process-local only; nothing is persisted.
$PerceptionRepo = (Resolve-Path "$PSScriptRoot\..\..").Path
$PerceptionRoot = Join-Path $PerceptionRepo '.tools\audio-perception'

$env:UV_CACHE_DIR               = "$PerceptionRoot\uv-cache"
$env:UV_PYTHON_INSTALL_DIR      = "$PerceptionRoot\python"
$env:UV_PYTHON_BIN_DIR          = "$PerceptionRoot\python-bin"
$env:UV_PYTHON_INSTALL_BIN      = '0'
$env:UV_PYTHON_INSTALL_REGISTRY = '0'
$env:UV_PYTHON_PREFERENCE       = 'only-managed'
$env:UV_NO_CONFIG               = '1'
$env:HF_HOME                    = "$PerceptionRoot\hf"
$env:HF_HUB_CACHE               = "$PerceptionRoot\hf\hub"
$env:HF_XET_CACHE               = "$PerceptionRoot\hf\xet"
$env:HF_HUB_DISABLE_TELEMETRY   = '1'
$env:HF_HUB_DISABLE_IMPLICIT_TOKEN = '1'
$env:HF_HUB_DISABLE_XET         = '1'
$env:TORCH_HOME                 = "$PerceptionRoot\torch"
$env:XDG_CACHE_HOME             = "$PerceptionRoot\xdg"
$env:MPLCONFIGDIR               = "$PerceptionRoot\mpl"
$env:PYTHONDONTWRITEBYTECODE    = '1'
$env:TMP = $env:TEMP = $env:TMPDIR = "$PerceptionRoot\tmp"
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$PerceptionPython = "$PerceptionRoot\venv\Scripts\python.exe"
