@echo off
setlocal
title @RELEASE@
echo @RELEASE@
cd /d "%~dp0"
set "target=%LOCALAPPDATA%\SangerVision\App"
if not exist "%target%" mkdir "%target%"
robocopy "App" "%target%" /E /R:1 /W:1 /NFL /NDL /NJH /NJS
if errorlevel 8 goto error
"%target%\python\python.exe" -I -B "%target%\vision\start.py" --check "%TEMP%\SangerVisionCheck"
if errorlevel 1 goto error
powershell.exe -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'SangerVision.lnk'));$s.TargetPath=$env:target+'\python\pythonw.exe';$s.Arguments='-I -B vision\start.py';$s.WorkingDirectory=$env:target;$s.IconLocation=$env:target+'\vision\Vision.ico';$s.Description='@RELEASE@';$s.Save()"
if errorlevel 1 goto error
cd /d "%target%"
start "" "python\pythonw.exe" -I -B vision\start.py
exit /b 0
:error
echo Setup failed. Extract the entire ZIP first and close any running desktop version.
pause
exit /b 1
