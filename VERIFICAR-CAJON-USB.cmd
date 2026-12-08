@echo off
setlocal
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%~dp0scripts\drawer-connector.ps1" -Diagnose
pause
