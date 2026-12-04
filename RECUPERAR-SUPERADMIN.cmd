@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Se necesita Node.js 24, igual que para iniciar Chico Boy.
  pause
  exit /b 1
)
node --import tsx scripts\recover-superadmin.mjs
pause
