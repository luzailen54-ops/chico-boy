$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$toolsRoot=[IO.Path]::GetFullPath((Join-Path $projectRoot '.tools'))
if(-not $toolsRoot.StartsWith($projectRoot+[IO.Path]::DirectorySeparatorChar)){throw 'Ruta de herramientas inválida'}
$binPath=Join-Path $toolsRoot 'pgsql17/bin'
New-Item -ItemType Directory -Force $binPath | Out-Null
$zipPath=Join-Path $toolsRoot 'postgresql-17-download.zip'
Invoke-WebRequest -Uri 'https://get.enterprisedb.com/postgresql/postgresql-17.12-2-windows-x64-binaries.zip' -OutFile $zipPath
if((Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne '520c8c6f19abb3b31fa83ec5e486e2f769eedd7593d94e60a7cda8a5bfb4df91'){throw 'El archivo no coincide con el checksum oficial. No se extraerá.'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($zipPath)
try{foreach($entry in $archive.Entries){if($entry.FullName -match '^pgsql/bin/(pg_dump.exe|pg_restore.exe|psql.exe|[^/]+\.dll)$'){[IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $binPath $entry.Name),$true)}elseif($entry.FullName -in @('pgsql/server_license.txt','pgsql/commandlinetools_3rd_party_licenses.txt')){[IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path (Join-Path $toolsRoot 'pgsql17') $entry.Name),$true)}}}finally{$archive.Dispose()}
& (Join-Path $binPath 'pg_dump.exe') --version
if($LASTEXITCODE -ne 0){throw 'No se pudo ejecutar pg_dump'}
& (Join-Path $binPath 'pg_restore.exe') --version
if($LASTEXITCODE -ne 0){throw 'No se pudo ejecutar pg_restore'}
Remove-Item -LiteralPath $zipPath
Write-Output 'Herramientas de respaldo preparadas. No se modificó la base de datos.'
