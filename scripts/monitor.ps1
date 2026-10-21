# Inicia / detiene todo el Monitor PC: LibreHardwareMonitor (como admin),
# el dashboard (vite preview, puerto 4173) y go2rtc (camara, puerto 1984).
# Uso: monitor.bat [start|stop|restart|status|build]   (sin argumento: menu)
# Solo compila cuando cambio algo del frontend desde el ultimo build.

param(
    [ValidateSet('start', 'stop', 'restart', 'status', 'build', '')]
    [string]$Action = ''
)

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$ViteJs = Join-Path $Root 'node_modules\vite\bin\vite.js'
$Dist = Join-Path $Root 'dist'
$BuildStamp = Join-Path $Dist '.build-stamp'
$LhmExe = 'D:\PROGRAMAS\LibreHardwareMonitor\LibreHardwareMonitor.exe'
$LhmTask = 'MonitorPC-LibreHardwareMonitor'
$PreviewPort = 4173
$CameraPort = 1984
$LhmPort = 8085

# Archivos que entran en el bundle de dist/.
$BuildInputs = @('src', 'public', 'index.html', 'vite.config.ts', 'package.json', 'package-lock.json', '.env') +
    @(Get-ChildItem -Path $Root -Filter 'tsconfig*.json' -File | ForEach-Object Name)
# Archivos que lee el proceso de vite preview al arrancar (plugins de server/).
$ServerInputs = @('server', 'vite.config.ts', '.env')

function Write-Step([string]$Text) { Write-Host "> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "  $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "  $Text" -ForegroundColor Yellow }

function Get-LatestWrite([string[]]$Paths) {
    $latest = [datetime]::MinValue
    foreach ($p in $Paths) {
        $full = Join-Path $Root $p
        if (-not (Test-Path $full)) { continue }
        $item = Get-Item $full
        $files = if ($item.PSIsContainer) { Get-ChildItem $full -Recurse -File } else { @($item) }
        foreach ($f in $files) { if ($f.LastWriteTime -gt $latest) { $latest = $f.LastWriteTime } }
    }
    $latest
}

function Get-PortPids([int]$Port) {
    @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 })
}

function Test-Port([int]$Port) { (Get-PortPids $Port).Count -gt 0 }

function Wait-Port([int]$Port, [int]$TimeoutSec = 10) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        if (Test-Port $Port) { return $true }
        Start-Sleep -Milliseconds 250
    }
    $false
}

function Stop-Port([int]$Port, [string]$Name) {
    $procIds = Get-PortPids $Port
    if ($procIds.Count -eq 0) { Write-Ok "$Name no estaba corriendo."; return }
    foreach ($procId in $procIds) { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue }
    Write-Ok "$Name detenido."
}

# ---------- LibreHardwareMonitor ----------

function Get-LhmProcess { Get-Process -Name 'LibreHardwareMonitor' -ErrorAction SilentlyContinue }

function Register-LhmTask {
    # Registrar una tarea con RunLevel Highest requiere admin: se hace una
    # sola vez en un PowerShell elevado (unico aviso UAC). Despues la tarea
    # lanza LHM con privilegios altos sin volver a preguntar.
    $script = @"
`$action = New-ScheduledTaskAction -Execute '$LhmExe' -WorkingDirectory '$(Split-Path $LhmExe)'
`$principal = New-ScheduledTaskPrincipal -UserId '$env:USERDOMAIN\$env:USERNAME' -LogonType Interactive -RunLevel Highest
`$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName '$LhmTask' -Action `$action -Principal `$principal -Settings `$settings -Force | Out-Null
"@
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script))
    Write-Warn 'Creando la tarea programada para LHM como admin (solo esta vez, acepta el aviso UAC)...'
    try {
        Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden `
            -ArgumentList '-NoProfile', '-EncodedCommand', $encoded
    } catch {
        return $false
    }
    $null -ne (Get-ScheduledTask -TaskName $LhmTask -ErrorAction SilentlyContinue)
}

function Start-Lhm {
    Write-Step 'LibreHardwareMonitor'
    if (Get-LhmProcess) { Write-Ok 'Ya estaba corriendo.'; return }
    if (-not (Test-Path $LhmExe)) { Write-Warn "No se encontro $LhmExe"; return }

    $hasTask = $null -ne (Get-ScheduledTask -TaskName $LhmTask -ErrorAction SilentlyContinue)
    if (-not $hasTask) { $hasTask = Register-LhmTask }

    if ($hasTask) {
        Start-ScheduledTask -TaskName $LhmTask
        Write-Ok 'Iniciado como administrador.'
    } else {
        Write-Warn 'No se pudo crear la tarea; se abre con aviso UAC.'
        try {
            Start-Process $LhmExe -Verb RunAs -WorkingDirectory (Split-Path $LhmExe)
            Write-Ok 'Iniciado como administrador.'
        } catch {
            Write-Warn 'UAC cancelado: LHM no se inicio.'
        }
    }
}

function Stop-Lhm {
    Write-Step 'LibreHardwareMonitor'
    if (-not (Get-LhmProcess)) { Write-Ok 'No estaba corriendo.'; return }
    if (Get-ScheduledTask -TaskName $LhmTask -ErrorAction SilentlyContinue) {
        Stop-ScheduledTask -TaskName $LhmTask -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 500
    }
    $proc = Get-LhmProcess
    if ($proc) {
        try {
            $proc | Stop-Process -Force
        } catch {
            # Abierto a mano como admin: matarlo requiere elevacion.
            try {
                Start-Process taskkill -Verb RunAs -Wait -WindowStyle Hidden `
                    -ArgumentList '/IM', 'LibreHardwareMonitor.exe', '/F'
            } catch {
                Write-Warn 'UAC cancelado: LHM sigue abierto.'
                return
            }
        }
    }
    Write-Ok 'Detenido.'
}

# ---------- Build ----------

function Test-BuildNeeded {
    if (-not (Test-Path (Join-Path $Dist 'index.html')) -or -not (Test-Path $BuildStamp)) { return $true }
    (Get-LatestWrite $BuildInputs) -gt (Get-Item $BuildStamp).LastWriteTime
}

function Invoke-Build([switch]$Force) {
    Write-Step 'Build del dashboard'
    if (-not $Force -and -not (Test-BuildNeeded)) { Write-Ok 'Al dia, no hace falta compilar.'; return $false }
    Push-Location $Root
    try {
        # vite build sin tsc -b: el chequeo de tipos es lo lento y no cambia
        # el bundle (npm run build sigue disponible para validar tipos).
        & node $ViteJs build --logLevel warn | Out-Host
        if ($LASTEXITCODE -ne 0) { throw "vite build fallo (codigo $LASTEXITCODE)." }
    } finally {
        Pop-Location
    }
    Set-Content -Path $BuildStamp -Value (Get-Date -Format o)
    Write-Ok 'Compilado.'
    $true
}

# ---------- Dashboard y camara ----------

function Start-Preview([bool]$Rebuilt) {
    Write-Step "Dashboard (puerto $PreviewPort)"
    $procIds = Get-PortPids $PreviewPort
    if ($procIds.Count -gt 0) {
        $started = (Get-Process -Id $procIds[0] -ErrorAction SilentlyContinue).StartTime
        # vite preview cachea la lista de archivos de dist/ y carga server/ al
        # arrancar: tras un build o un cambio en server/ hay que reiniciarlo.
        if (-not $Rebuilt -and $started -and (Get-LatestWrite $ServerInputs) -lt $started) {
            Write-Ok "Ya estaba corriendo: http://localhost:$PreviewPort"
            return
        }
        foreach ($procId in $procIds) { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue }
        Write-Ok 'Reiniciando para cargar los cambios...'
    }
    Start-Process node -ArgumentList "`"$ViteJs`"", 'preview', '--host' -WorkingDirectory $Root -WindowStyle Hidden
    if (Wait-Port $PreviewPort) { Write-Ok "Listo: http://localhost:$PreviewPort" }
    else { Write-Warn 'El servidor no respondio a tiempo; revisa con: npm run serve' }
}

function Start-Camera {
    Write-Step "go2rtc / camara (puerto $CameraPort)"
    if (Test-Port $CameraPort) { Write-Ok 'Ya estaba corriendo.'; return }
    Start-Process node -ArgumentList 'scripts/start-go2rtc.mjs' -WorkingDirectory $Root -WindowStyle Hidden
    Write-Ok 'Iniciado en segundo plano.'
}

function Stop-Camera {
    Write-Step 'go2rtc / camara'
    # Se mata go2rtc.exe y tambien su node lanzador (start-go2rtc.mjs).
    $procIds = @(Get-PortPids $CameraPort) + @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
        Where-Object { $_.CommandLine -like '*start-go2rtc.mjs*' } | ForEach-Object ProcessId)
    if ($procIds.Count -eq 0) { Write-Ok 'go2rtc no estaba corriendo.'; return }
    foreach ($procId in $procIds) { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue }
    Write-Ok 'go2rtc detenido.'
}

# ---------- Acciones ----------

function Invoke-Start([switch]$ForceBuild) {
    Start-Lhm
    $rebuilt = Invoke-Build -Force:$ForceBuild
    Start-Camera
    Start-Preview $rebuilt
}

function Invoke-Stop([switch]$KeepLhm) {
    Write-Step 'Dashboard'
    Stop-Port $PreviewPort 'Dashboard'
    Stop-Camera
    if (-not $KeepLhm) { Stop-Lhm }
}

function Show-Status {
    $row = { param($name, $on, $extra) $text = if ($on) { 'corriendo' } else { 'detenido' }
        Write-Host ('  {0,-22} {1,-10} {2}' -f $name, $text, $extra) -ForegroundColor $(if ($on) { 'Green' } else { 'DarkGray' }) }
    Write-Step 'Estado'
    & $row 'LibreHardwareMonitor' ($null -ne (Get-LhmProcess)) $(if (Test-Port $LhmPort) { "web :$LhmPort" } else { 'web apagada' })
    & $row 'Dashboard' (Test-Port $PreviewPort) "http://localhost:$PreviewPort"
    & $row 'go2rtc (camara)' (Test-Port $CameraPort) ":$CameraPort"
    Write-Host ('  {0,-22} {1}' -f 'Build', $(if (Test-BuildNeeded) { 'desactualizado' } else { 'al dia' }))
}

function Invoke-Action([string]$Name) {
    switch ($Name) {
        'start' { Invoke-Start }
        'stop' { Invoke-Stop }
        'restart' { Invoke-Stop -KeepLhm; Invoke-Start }
        'build' { Invoke-Stop -KeepLhm; Invoke-Start -ForceBuild }
        'status' { Show-Status }
    }
}

$interactive = $Action -eq ''
if ($interactive) {
    Write-Host ''
    Write-Host '  Monitor PC' -ForegroundColor White
    Write-Host '  1) Iniciar'
    Write-Host '  2) Detener'
    Write-Host '  3) Reiniciar'
    Write-Host '  4) Estado'
    Write-Host '  5) Forzar build y reiniciar'
    Write-Host '  0) Salir'
    $choice = Read-Host '  Opcion'
    $Action = @{ '1' = 'start'; '2' = 'stop'; '3' = 'restart'; '4' = 'status'; '5' = 'build' }[$choice]
    if (-not $Action) { exit 0 }
}

try {
    Invoke-Action $Action
} catch {
    Write-Host "  Error: $($_.Exception.Message)" -ForegroundColor Red
    if ($interactive) { Read-Host '  Enter para cerrar' | Out-Null }
    exit 1
}
if ($interactive) { Read-Host '  Enter para cerrar' | Out-Null }
