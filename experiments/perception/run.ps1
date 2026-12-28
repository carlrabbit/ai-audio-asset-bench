# Run both perception models, one process at a time, with the network disabled
# for the model libraries. Requires provision.ps1 and the M0001 WAV masters.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\env.ps1"
$env:HF_HUB_OFFLINE = '1'
foreach ($script in 'run_clap.py', 'run_caption.py') {
    # Not -I: the sibling module common.py must be importable.
    & $PerceptionPython -s -E -B "$PSScriptRoot\$script"
    if ($LASTEXITCODE) { throw "$script failed" }
}
