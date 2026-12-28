# Cold-load timing with compiled bytecode (uv installs without it, which inflates imports).
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\env.ps1"
$env:HF_HUB_OFFLINE = '1'
& $PerceptionPython -I -m compileall -q "$PerceptionRoot\venv\Lib\site-packages" | Out-Null
$rows = foreach ($model in 'clap', 'captioner', 'clap', 'captioner', 'clap', 'captioner') {
    $started = Get-Date
    $line = & $PerceptionPython -s -E -B "$PSScriptRoot\coldload.py" $model 2>$null | Select-Object -Last 1
    $row = $line | ConvertFrom-Json
    $row | Add-Member process_wall_s ([math]::Round(((Get-Date) - $started).TotalSeconds, 2)) -PassThru
}
$out = "$PerceptionRepo\evidence\m0001\perception\coldload.json"
$rows | ConvertTo-Json | Set-Content -LiteralPath $out -Encoding utf8
Get-Content $out -Raw
