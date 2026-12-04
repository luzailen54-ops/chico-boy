@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Necesitas instalar Node.js 24 para iniciar Chico Boy.
  pause
  exit /b 1
)
if not exist node_modules\embedded-postgres\package.json (
  echo Preparando los componentes. La primera vez se necesita internet.
  call npm.cmd ci
  if errorlevel 1 (
    echo No se pudieron instalar los componentes.
    pause
    exit /b 1
  )
)
node node_modules\prisma\build\index.js generate
if errorlevel 1 (
  echo No se pudo preparar el acceso a datos.
  pause
  exit /b 1
)
node --import tsx scripts\local.mjs
if errorlevel 1 (
  echo No se pudo iniciar. Conserva este mensaje para revisar el problema.
  pause
)
