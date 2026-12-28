# Start the CLAP worker in the disposable environment, model libraries offline.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\..\perception\env.ps1"
$env:HF_HUB_OFFLINE = '1'
& $PerceptionPython -s -E -B -u "$PSScriptRoot\clap_worker.py"
