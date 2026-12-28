@echo off
setlocal DisableDelayedExpansion
title SangerVision @VERSION@ Setup
echo.
echo   SangerVision @VERSION@ Setup
echo   Please keep this window open. It will close automatically.
echo.
set "step=Checking extracted files"
echo   [1/4] %step%...
cd /d "%~dp0" || goto error
if not exist "App\python\python.exe" goto error
if not exist "App\python\pythonw.exe" goto error
if not exist "App\vision\start.py" goto error
if not defined LOCALAPPDATA goto error
set "target=%LOCALAPPDATA%\SangerVision\App"
if not exist "check-upgrade.ps1" goto error
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0check-upgrade.ps1" "%target%"
if errorlevel 11 goto upgradeblocked
if errorlevel 10 goto running
if errorlevel 1 goto error
:copyfiles
set "step=Copying application files"
echo   [2/4] %step%...
echo         First installation can take longer while Windows checks files.
if not exist "%target%" mkdir "%target%"
if not exist "%target%" goto error
robocopy "App" "%target%" /E /MT:8 /R:1 /W:1 /NFL /NDL /NJH /NJS /NP
if errorlevel 8 goto error
set "step=Checking the installed application"
echo   [3/4] %step%...
"%target%\python\python.exe" -I -B "%target%\vision\start.py" --check "%TEMP%\SangerVisionCheck"
if errorlevel 1 goto error
set "step=Creating desktop shortcut"
echo   [4/4] %step%...
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop';$s=(New-Object -ComObject WScript.Shell).CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'SangerVision.lnk'));$s.TargetPath=$env:target+'\python\pythonw.exe';$s.Arguments='-I -B vision\start.py';$s.WorkingDirectory=$env:target;$s.IconLocation=$env:target+'\vision\Vision.ico';$s.Description='@RELEASE@';$s.Save()"
if errorlevel 1 goto error
set "step=Starting SangerVision"
cd /d "%target%" || goto error
echo.
echo   Installed. Opening SangerVision in your browser...
echo   Next time, use the SangerVision desktop shortcut.
start "" "python\pythonw.exe" -I -B vision\start.py
if errorlevel 1 goto error
exit /b 0
:running
echo   SangerVision is still running. Save your work before continuing.
choice /C YN /N /M "  Close SangerVision and continue the update? [Y/N] "
if errorlevel 2 exit /b 10
if not errorlevel 1 exit /b 10
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0check-upgrade.ps1" "%target%" -CloseRunning
if errorlevel 1 goto upgradeblocked
goto copyfiles
:upgradeblocked
echo   Setup could not access the installed Python runtime.
echo   Restart Windows and retry. If it persists, check access to:
echo   "%target%"
pause
exit /b 11
:error
echo.
echo   Setup stopped at this step: %step%.
echo   Extract the entire ZIP first and close any running desktop version.
pause
exit /b 1
