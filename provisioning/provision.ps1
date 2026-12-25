#requires -Version 7
<#
Non-admin provisioning of the M0001 toolchain into <repo>/.tools (gitignored).
Needs network. Requires `uv` on PATH. Changes no PATH, registry or system state.
Every download is checked against the SHA-256 in manifest.json.
#>
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$repo = Split-Path $PSScriptRoot -Parent
$tools = Join-Path $repo '.tools'
$downloads = Join-Path $tools 'downloads'
New-Item -ItemType Directory -Force $downloads | Out-Null
$manifest = Get-Content (Join-Path $PSScriptRoot 'manifest.json') -Raw | ConvertFrom-Json

foreach ($a in $manifest.artifacts) {
    $file = Join-Path $downloads ([IO.Path]::GetFileName(([uri]$a.url).AbsolutePath))
    if (-not (Test-Path $file)) {
        Write-Host "Downloading $($a.id) $($a.version)"
        Invoke-WebRequest -Uri $a.url -OutFile "$file.partial"
        Move-Item "$file.partial" $file
    }
    $hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if (-not $a.sha256) { throw "$($a.id): manifest has no sha256 (downloaded file is $hash)" }
    if ($hash -ne $a.sha256) { throw "$($a.id): SHA-256 mismatch, expected $($a.sha256), got $hash" }

    $target = Join-Path $tools $a.id
    $stamp = Join-Path $target '.sha256'
    if ((Test-Path $stamp) -and (Get-Content $stamp -Raw).Trim() -eq $hash) { continue }
    if (Test-Path $target) { Remove-Item -Recurse -Force $target }
    New-Item -ItemType Directory -Force $target | Out-Null
    if ($a.kind -eq 'zip') {
        & "$env:SystemRoot\System32\tar.exe" -xf $file -C $target
        if ($LASTEXITCODE) { throw "$($a.id): extraction failed" }
    } else {
        Copy-Item $file $target
    }
    Set-Content $stamp $hash
}

$env:UV_PYTHON_INSTALL_DIR = Join-Path $tools 'python'
$env:UV_CACHE_DIR = Join-Path $tools 'uv-cache'
$venv = Join-Path $tools 'venv'
uv python install $manifest.python --no-bin --no-registry
if ($LASTEXITCODE) { throw 'Python install failed' }
uv venv $venv --python $manifest.python --python-preference only-managed --allow-existing
if ($LASTEXITCODE) { throw 'venv creation failed' }
uv pip sync (Join-Path $PSScriptRoot 'requirements.lock') --python (Join-Path $venv 'Scripts\python.exe') --require-hashes
if ($LASTEXITCODE) { throw 'Python package install failed' }
Write-Host 'Provisioning complete.'
