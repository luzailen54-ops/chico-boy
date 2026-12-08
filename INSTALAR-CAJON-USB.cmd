@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\drawer-connector.ps1" -Install
if errorlevel 1 echo No se pudo configurar el conector.
pause
