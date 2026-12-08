param(
    [switch]$Install,
    [switch]$Diagnose,
    [string]$Uri
)

$ErrorActionPreference = 'Stop'
$settingsKey = 'HKCU:\Software\ChicoBoy\Drawer'
$protocolKey = 'HKCU:\Software\Classes\chicoboy-drawer'
if (($Install -or $Diagnose) -and $PSBoundParameters.ContainsKey('Uri')) { exit 2 }
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Get-AppOrigin([string]$Value) {
    $parsed = [uri]$Value
    if (-not $parsed.IsAbsoluteUri -or $parsed.UserInfo -or $parsed.Query -or $parsed.Fragment -or $parsed.AbsolutePath -ne '/' -or
        ($parsed.Scheme -ne 'https' -and ($parsed.Scheme -ne 'http' -or $parsed.Host -notin @('localhost', '127.0.0.1')))) {
        throw 'Escribe la URL HTTPS de Chico Boy, sin una ruta. Para pruebas se admite http://localhost:3000.'
    }
    return $parsed.GetLeftPart([UriPartial]::Authority)
}

if ($Install) {
    $origin = Read-Host 'URL de Chico Boy [https://chicoboy-app-t5myf.ondigitalocean.app]'
    if (-not $origin) { $origin = 'https://chicoboy-app-t5myf.ondigitalocean.app' }
    $origin = Get-AppOrigin $origin
    Add-Type -AssemblyName System.Drawing
    $printers = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | Sort-Object)
    if ($printers.Count -eq 0) { throw 'Windows no tiene impresoras instaladas.' }
    for ($i = 0; $i -lt $printers.Count; $i++) { Write-Host ('{0}. {1}' -f ($i + 1), $printers[$i]) }
    $number = 0
    if (-not [int]::TryParse((Read-Host 'Numero de la cola USB de la impresora 2Connect'), [ref]$number) -or $number -lt 1 -or $number -gt $printers.Count) {
        throw 'Selecciona una impresora de la lista.'
    }
    $printer = $printers[$number - 1]
    $output = Read-Host 'Pin del cajon en la impresora [2]. Usa 5 solo si el fabricante lo indica'
    if (-not $output) { $output = '2' }
    if ($output -notin @('2','5')) { throw 'El pin debe ser 2 o 5.' }
    $directory = Join-Path $env:LOCALAPPDATA 'ChicoBoy\Drawer'
    $entry = Join-Path $directory 'drawer-connector.ps1'
    $null = New-Item -ItemType Directory -Path $directory -Force
    if ($PSCommandPath -ne $entry) { Copy-Item -LiteralPath $PSCommandPath -Destination $entry -Force }
    $null = New-Item -Path $settingsKey -Force
    Set-ItemProperty -Path $settingsKey -Name Origin -Value $origin
    Set-ItemProperty -Path $settingsKey -Name Printer -Value $printer
    Set-ItemProperty -Path $settingsKey -Name Pin -Value $output
    $null = New-Item -Path "$protocolKey\shell\open\command" -Force
    Set-Item -Path $protocolKey -Value 'URL:Chico Boy Drawer'
    Set-ItemProperty -Path $protocolKey -Name 'URL Protocol' -Value ''
    $shell = Join-Path $PSHOME 'powershell.exe'
    Set-Item -Path "$protocolKey\shell\open\command" -Value ('"{0}" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "{1}" -Uri "%1"' -f $shell, $entry)
    Write-Host "Conector configurado para $printer. La instalacion no envia ninguna orden a la impresora."
    return
}

if ($Diagnose) {
    if (-not (Test-Path "$protocolKey\shell\open\command") -or -not (Test-Path $settingsKey)) {
        Write-Host 'El conector no esta instalado para este usuario de Windows. Ejecuta INSTALAR-CAJON-USB.cmd.'
        exit 1
    }
    $registered = (Get-Item "$protocolKey\shell\open\command").GetValue('')
    $entry = Join-Path $env:LOCALAPPDATA 'ChicoBoy\Drawer\drawer-connector.ps1'
    if (-not (Test-Path -LiteralPath $entry) -or -not $registered -or -not $registered.Contains($entry)) {
        Write-Host 'Falta el archivo registrado del conector. Vuelve a ejecutar INSTALAR-CAJON-USB.cmd.'
        exit 1
    }
    $settings = Get-ItemProperty -Path $settingsKey
    $origin = Get-AppOrigin $settings.Origin
    Write-Host "Instalacion configurada: $origin"
    Write-Host "Impresora: $($settings.Printer)"
    Add-Type -AssemblyName System.Drawing
    if ($settings.Printer -notin @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters)) {
        Write-Host 'La cola de impresion ya no existe en Windows. Instala la impresora o vuelve a configurar el conector.'
        exit 1
    }
    try {
        $health = Invoke-RestMethod -Uri "$origin/api/health" -MaximumRedirection 0 -TimeoutSec 10
        if ($health.status -ne 'ok') { throw 'Estado de la aplicacion no valido.' }
    } catch {
        Write-Host 'El conector no puede llegar a la URL configurada. Verifica la URL y la conexion.'
        exit 1
    }
    Write-Host 'El conector, la cola de impresion y la conexion estan disponibles. Esta comprobacion no abre el cajon.'
    return
}

if ($Uri -cnotmatch '^chicoboy-drawer://open/([A-Za-z0-9_-]{43})/?$') { exit 2 }
$token = $Matches[1]
$settings = Get-ItemProperty -Path $settingsKey
$endpoint = (Get-AppOrigin $settings.Origin) + '/api/drawer'
if ($settings.Pin -notin @('2','5') -or -not $settings.Printer) { exit 2 }

function Send-DrawerMessage([string]$Operation) {
    $body = @{ token = $token; operation = $Operation } | ConvertTo-Json -Compress
    Invoke-RestMethod -Uri $endpoint -Method Post -ContentType 'application/json' -Body $body -MaximumRedirection 0 -TimeoutSec 12 | Out-Null
}

try { Send-DrawerMessage 'claim' } catch { exit 3 }
$sent = $false
try {
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class ChicoBoyDrawer {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    private class Document {
        public string Name = "Chico Boy - abrir cajon";
        public string Output = null;
        public string Type = "RAW";
    }
    [DllImport("winspool.drv", EntryPoint="OpenPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
    private static extern bool Open(string name, out IntPtr handle, IntPtr defaults);
    [DllImport("winspool.drv", EntryPoint="StartDocPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
    private static extern int Start(IntPtr handle, int level, [In] Document document);
    [DllImport("winspool.drv", SetLastError=true)] private static extern bool WritePrinter(IntPtr handle, byte[] data, int length, out int written);
    [DllImport("winspool.drv", SetLastError=true)] private static extern bool EndDocPrinter(IntPtr handle);
    [DllImport("winspool.drv")] private static extern bool AbortPrinter(IntPtr handle);
    [DllImport("winspool.drv")] private static extern bool ClosePrinter(IntPtr handle);

    public static void OpenDrawer(string printer, bool usePinFive) {
        IntPtr handle;
        if (!Open(printer, out handle, IntPtr.Zero)) throw new Win32Exception();
        bool started = false;
        try {
            if (Start(handle, 1, new Document()) == 0) throw new Win32Exception();
            started = true;
            byte[] pulse = { 0x1b, 0x70, (byte)(usePinFive ? 1 : 0), 25, 250 };
            int written;
            if (!WritePrinter(handle, pulse, pulse.Length, out written) || written != pulse.Length) throw new Win32Exception();
            if (!EndDocPrinter(handle)) throw new Win32Exception();
            started = false;
        } finally {
            if (started) AbortPrinter(handle);
            ClosePrinter(handle);
        }
    }
}
'@
    [ChicoBoyDrawer]::OpenDrawer([string]$settings.Printer, $settings.Pin -eq '5')
    $sent = $true
} catch {
    $sent = $false
}
try {
    if ($sent) { Send-DrawerMessage 'sent' } else { Send-DrawerMessage 'failed' }
} catch { exit 4 }
if (-not $sent) { exit 5 }
