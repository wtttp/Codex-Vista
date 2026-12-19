@echo off
setlocal
set "PS7=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\powershell\pwsh.exe"
if not exist "%PS7%" set "PS7=%ProgramFiles%\PowerShell\7\pwsh.exe"
if not exist "%PS7%" (
 echo PowerShell 7 not found. See README.md.
 pause
 exit /b 1
)
"%PS7%" -NoProfile -File "%~dp0Start-Integrated.ps1"
if errorlevel 1 pause
