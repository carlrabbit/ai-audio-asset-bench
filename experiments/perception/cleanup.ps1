# Remove the disposable perception installation: that directory and nothing else.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path "$PSScriptRoot\..\..").Path
$root = Join-Path $repo '.tools\audio-perception'

$running = Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith("$root\", 'OrdinalIgnoreCase') }
if ($running) { throw "processes still running from ${root}: $($running.Id -join ', ')" }

if (Test-Path -LiteralPath $root) {
    if ((Get-Item -LiteralPath $root -Force).LinkType) { throw "$root is a link; not removing" }
    # uv creates junctions inside its Python directory. Remove links first so the
    # recursive delete cannot follow one out of the tree.
    Get-ChildItem -LiteralPath $root -Recurse -Force -Attributes ReparsePoint |
        ForEach-Object {
            if ($_.Target -and -not "$($_.Target)".StartsWith("$root\", 'OrdinalIgnoreCase')) {
                Write-Host "link leaving the tree: $($_.FullName) -> $($_.Target)"
            }
            $_.Delete()
        }
    Remove-Item -LiteralPath $root -Recurse -Force
}
if (Test-Path -LiteralPath $root) { throw "cleanup failed: $root still exists" }
"absent: $root"
