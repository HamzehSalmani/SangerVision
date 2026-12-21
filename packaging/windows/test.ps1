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
function Test-Installed {
    $shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($menu)
    if ($shortcut.TargetPath -ne "$app\python\pythonw.exe" -or $shortcut.WorkingDirectory -ne $app) { throw 'Bad shortcut' }
    $proc = Start-Process -FilePath $shortcut.TargetPath -ArgumentList $shortcut.Arguments -WorkingDirectory $shortcut.WorkingDirectory -PassThru
    try {
        for ($i=0;$i -lt 35;$i++) {
            if ($proc.HasExited) { throw 'App stopped' }
            try {
                $response = Invoke-WebRequest 'http://127.0.0.1:8766/' -TimeoutSec 2
                if ($response.Content -match 'SangerVision') { return }
            } catch {}
            Start-Sleep 1
        }
        throw 'Local workspace did not load'
    } finally {
        if (!$proc.HasExited) { Stop-Process -Id $proc.Id; $proc.WaitForExit() }
    }
}
Invoke-Wizard $setup '/TASKS=desktopicon'
if (!(Test-Path $desktop)) { throw 'Desktop link missing' }
Test-Installed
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
