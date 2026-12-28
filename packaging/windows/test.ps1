$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Use an isolated GitHub-hosted Windows runner' }
$env:VISION_DESKTOP_TEST = '1'
$root = Join-Path $env:LOCALAPPDATA 'SangerVision'
$app = Join-Path $root 'App'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'SangerVision.lnk'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'SangerVision.lnk'
$setup = (Resolve-Path 'output/SangerVision-Setup-x64.exe').Path
$db = "$root\projects.sqlite"
if (Test-Path $root) { throw 'Expected a clean runner' }
function Invoke-Wizard([string]$exe,[string]$flags) {
    $p = Start-Process -FilePath $exe -ArgumentList "/SILENT /SUPPRESSMSGBOXES /NORESTART /LOG=setup.log $flags" -Wait -PassThru
    if ($p.ExitCode) {
        Get-Content setup.log -Tail 20
        throw "Setup exit code $($p.ExitCode)"
    }
}
function Test-Installed([switch]$TestBusyUpgrade) {
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($menu)
    if ($shortcut.TargetPath -ne "$app\python\pythonw.exe" -or $shortcut.WorkingDirectory -ne $app) { throw 'Bad shortcut' }
    $proc = Start-Process -FilePath $shortcut.TargetPath -ArgumentList $shortcut.Arguments -WorkingDirectory $shortcut.WorkingDirectory -PassThru
    try {
        $base = 'http://127.0.0.1:8766'
        $release = Get-Content ../release.json -Raw | ConvertFrom-Json
        $pageReady = $false
        for ($i=0;$i -lt 35;$i++) {
            if ($proc.HasExited) { throw 'App stopped' }
            try {
                $response = Invoke-WebRequest "$base/" -TimeoutSec 2
                if ($response.Content -match 'SangerVision') { $pageReady = $true; break }
            } catch {}
            Start-Sleep 1
        }
        if (!$pageReady) { throw 'Local workspace did not load' }
        $ready = Invoke-WebRequest "$base/desktop-ready" -TimeoutSec 2
        if (($ready.Headers['X-SangerVision-Build'] -join '') -ne $release.build) { throw 'Installed build mismatch' }
        $servedApp = Join-Path $env:RUNNER_TEMP 'sangervision-app.js'
        Invoke-WebRequest "$base/static/app.js" -OutFile $servedApp
        if ((Get-FileHash $servedApp).Hash -ne (Get-FileHash source/App/vision/static/app.js).Hash) { throw 'Installed interface mismatch' }
        if ($TestBusyUpgrade) {
            $dll = "$app\python\python3.dll"
            $hashes = Get-FileHash $dll, $db
            $upgrade = Start-Process -FilePath $setup -ArgumentList '/SILENT /SUPPRESSMSGBOXES /NORESTART /LOG=busy-setup.log' -Wait -PassThru
            if ($upgrade.ExitCode -ne 7 -or !(Select-String busy-setup.log 'SangerVision is still running' -Quiet)) {
                Get-Content busy-setup.log -Tail 30
                throw "Setup did not stop at the upgrade check (exit $($upgrade.ExitCode))"
            }
            Push-Location source
            try {
                cmd.exe /d /c 'call Install.cmd <nul'
                if ($LASTEXITCODE -ne 10) { throw 'Install.cmd did not stop at the upgrade check' }
            } finally { Pop-Location }
            if ($proc.HasExited) { throw 'Upgrade check stopped the running application' }
            foreach ($file in $hashes) {
                if ((Get-FileHash -LiteralPath $file.Path).Hash -ne $file.Hash) {
                    throw "Upgrade check changed $($file.Path)"
                }
            }
            & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ./check-upgrade.ps1 $app -CloseRunning
            if ($LASTEXITCODE -ne 0 -or !$proc.WaitForExit(5000)) {
                throw 'Confirmed upgrade did not release the running application'
            }
        }
    } finally {
        if (!$proc.HasExited) { Stop-Process -Id $proc.Id; $proc.WaitForExit() }
    }
}
Invoke-Wizard $setup '/TASKS=desktopicon'
if (!(Test-Path $desktop)) { throw 'Desktop link missing' }
Test-Installed -TestBusyUpgrade
Write-Host 'Fresh install, desktop and Start menu shortcuts and launch passed'
$marker = "$root\refs\preserve-test.txt"
Set-Content $marker 'local data'
$hash = (Get-FileHash $db).Hash
Invoke-Wizard $setup '/TASKS=desktopicon'
if ((Get-FileHash $db).Hash -ne $hash) { throw 'Database changed on update' }
Invoke-Wizard "$app\unins000.exe" ''
if ((Test-Path $menu) -or (Test-Path $desktop) -or (Test-Path "$app\vision\start.py")) { throw 'Uninstall incomplete' }
if ((Get-FileHash $db).Hash -ne $hash -or !(Test-Path $marker)) { throw 'Data changed on uninstall' }
Write-Host 'Reinstall and uninstall preserved local data'
Push-Location source
try {
    cmd.exe /d /c 'call Install.cmd <nul'
    if ($LASTEXITCODE) { throw 'Legacy installation failed' }
    Start-Sleep 6
    Get-Process pythonw -ErrorAction SilentlyContinue | Where-Object Path -eq "$app\python\pythonw.exe" | Stop-Process
} finally { Pop-Location }
Start-Sleep 2
$hash = (Get-FileHash $db).Hash
Invoke-Wizard $setup '/TASKS=desktopicon'
if ((Get-FileHash $db).Hash -ne $hash -or !(Test-Path $marker)) { throw 'Legacy upgrade changed user data' }
Test-Installed
Write-Host 'Upgrade from Install.cmd and launch passed'
