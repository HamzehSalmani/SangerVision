param(
    [Parameter(Mandatory = $true)][string]$InstallDir,
    [switch]$CloseRunning
)

$ErrorActionPreference = 'Stop'
try {
    $runtime = Join-Path $InstallDir 'python'
    $executables = @((Join-Path $runtime 'python.exe'), (Join-Path $runtime 'pythonw.exe'))
    $running = Get-Process -Name python, pythonw -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -in $executables }
    if ($running -and !$CloseRunning) { exit 10 }
    foreach ($process in $running) {
        if (!$process.HasExited) {
            Stop-Process -InputObject $process
            if (!$process.WaitForExit(5000)) { throw 'SangerVision did not exit.' }
        }
    }

    $dll = Join-Path $runtime 'python3.dll'
    if (Test-Path -LiteralPath $dll -PathType Leaf) {
        $stream = [IO.File]::Open($dll, 'Open', 'ReadWrite', 'None')
        $stream.Dispose()
    }
} catch {
    Write-Error -ErrorAction Continue $_
    exit 11
}
exit 0
