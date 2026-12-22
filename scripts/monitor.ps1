# Inicia / detiene todo el Monitor PC: LibreHardwareMonitor (como admin),
# el dashboard (vite preview, puerto 4173), go2rtc (camara, puerto 1984) y
# Chrome con el dashboard a pantalla completa.
# Uso: monitor.bat [start|stop|restart|status|build]   (sin argumento: menu)
# Solo compila cuando cambio algo del frontend desde el ultimo build.
# Configuracion opcional en .env (ver docs/setup/monitor-bat.md):
#   MONITOR_LHM_EXE         ruta a LibreHardwareMonitor.exe (sin ella no se lanza LHM)
#   MONITOR_BROWSER_SCREEN  numero de pantalla (\\.\DISPLAYn); sin ella, la principal

param(
    [ValidateSet('start', 'stop', 'restart', 'status', 'build', '')]
    [string]$Action = ''
)

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$ViteJs = Join-Path $Root 'node_modules\vite\bin\vite.js'
$Dist = Join-Path $Root 'dist'
$BuildStamp = Join-Path $Dist '.build-stamp'

# Lee .env de la raiz: lineas CLAVE=valor, ignora comentarios y vacias, sin
# expandir variables. Quita las comillas que envuelvan el valor completo.
function Read-DotEnv([string]$Path) {
    $values = @{}
    if (-not (Test-Path $Path)) { return $values }
    foreach ($line in Get-Content -Path $Path -Encoding UTF8) {
        $trimmed = $line.Trim()
        if ($trimmed -eq '' -or $trimmed.StartsWith('#')) { continue }
        $eq = $trimmed.IndexOf('=')
        if ($eq -lt 1) { continue }
        $key = $trimmed.Substring(0, $eq).Trim()
        $value = $trimmed.Substring($eq + 1).Trim()
        if ($value.Length -ge 2 -and ($value[0] -eq '"' -or $value[0] -eq "'") -and $value[-1] -eq $value[0]) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        $values[$key] = $value
    }
    $values
}

$DotEnv = Read-DotEnv (Join-Path $Root '.env')

# LibreHardwareMonitor: solo si MONITOR_LHM_EXE apunta a un archivo existente.
$LhmExe = $DotEnv['MONITOR_LHM_EXE']
$LhmConfigured = [bool]$LhmExe -and (Test-Path -LiteralPath $LhmExe -PathType Leaf)
$LhmNotConfiguredText = 'LibreHardwareMonitor no configurado: define MONITOR_LHM_EXE en .env'

# Pantalla del dashboard: un entero positivo; si falta o no es numerico, $null (principal).
$BrowserScreen = $null
$screenText = $DotEnv['MONITOR_BROWSER_SCREEN']
if ($screenText -match '^\d+$' -and [int]$screenText -gt 0) { $BrowserScreen = [int]$screenText }
$BrowserScreenLabel = if ($BrowserScreen) { "pantalla $BrowserScreen" } else { 'pantalla principal' }

$LhmTask = 'MonitorPC-LibreHardwareMonitor'
$PreviewPort = 4173
$CameraPort = 1984
$LhmPort = 8085
# Chrome (o Edge si no esta) con un perfil propio: con el perfil normal, si
# Chrome ya esta abierto ignora la posicion y abre una pestana mas.
$BrowserExe = @(
    'C:\Program Files\Google\Chrome\Application\chrome.exe',
    'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
) | Where-Object { Test-Path $_ } | Select-Object -First 1
$BrowserProfile = Join-Path $Root '.browser-profile'
# localhost (no la IP): Calendar, Tasks, Notes y el launcher solo responden ahi.
$DashboardUrl = "http://localhost:$PreviewPort"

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

function Get-LhmTask { Get-ScheduledTask -TaskName $LhmTask -ErrorAction SilentlyContinue }

# La tarea apunta al ejecutable configurado (comparacion sin mayusculas).
function Test-LhmTaskCurrent($Task) {
    $execute = @($Task.Actions)[0].Execute
    $execute -and ($execute.Trim('"') -ieq $LhmExe)
}

function Register-LhmTask([string]$Reason) {
    # Registrar una tarea con RunLevel Highest requiere admin: se hace en un
    # PowerShell elevado (unico aviso UAC). Despues la tarea lanza LHM con
    # privilegios altos sin volver a preguntar. -Force reemplaza una tarea
    # existente (p. ej. con otro ejecutable).
    $exe = $LhmExe -replace "'", "''"
    $dir = (Split-Path $LhmExe) -replace "'", "''"
    $script = @"
`$action = New-ScheduledTaskAction -Execute '$exe' -WorkingDirectory '$dir'
`$principal = New-ScheduledTaskPrincipal -UserId '$env:USERDOMAIN\$env:USERNAME' -LogonType Interactive -RunLevel Highest
`$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName '$LhmTask' -Action `$action -Principal `$principal -Settings `$settings -Force | Out-Null
"@
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($script))
    Write-Warn "$Reason (acepta el aviso UAC)..."
    try {
        Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden `
            -ArgumentList '-NoProfile', '-EncodedCommand', $encoded
    } catch {
        return $false
    }
    $task = Get-LhmTask
    $null -ne $task -and (Test-LhmTaskCurrent $task)
}

function Write-LhmNotConfigured {
    Write-Warn $LhmNotConfiguredText
    if ($LhmExe) { Write-Warn "  (no existe: $LhmExe)" }
}

function Start-Lhm {
    Write-Step 'LibreHardwareMonitor'
    if (-not $LhmConfigured) { Write-LhmNotConfigured; return }
    if (Get-LhmProcess) { Write-Ok 'Ya estaba corriendo.'; return }

    $task = Get-LhmTask
    $hasTask = $false
    if (-not $task) {
        $hasTask = Register-LhmTask 'Creando la tarea programada para LHM como admin (solo esta vez)'
    } elseif (-not (Test-LhmTaskCurrent $task)) {
        $hasTask = Register-LhmTask 'La tarea de LHM apunta a otro ejecutable; se vuelve a registrar'
    } else {
        $hasTask = $true
    }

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
    if (-not $LhmConfigured) { Write-LhmNotConfigured; return }
    if (-not (Get-LhmProcess)) { Write-Ok 'No estaba corriendo.'; return }
    if (Get-LhmTask) {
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
    # Sin --host: vite.config.ts lo deja en 127.0.0.1 (spec 26, nada en la LAN).
    Start-Process node -ArgumentList "`"$ViteJs`"", 'preview' -WorkingDirectory $Root -WindowStyle Hidden
    if (Wait-Port $PreviewPort) { Write-Ok "Listo: http://localhost:$PreviewPort" }
    else { Write-Warn 'El servidor no respondio a tiempo; revisa con: npm run serve' }
}

# ---------- Navegador ----------

function Get-BrowserProcesses {
    @(Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe' OR Name = 'msedge.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains($BrowserProfile) })
}

function Get-TargetScreen {
    Add-Type -AssemblyName System.Windows.Forms
    if (-not $BrowserScreen) { return [System.Windows.Forms.Screen]::PrimaryScreen }
    $screens = [System.Windows.Forms.Screen]::AllScreens
    $target = $screens | Where-Object { $_.DeviceName -eq "\\.\DISPLAY$BrowserScreen" } | Select-Object -First 1
    if ($target) { return $target }
    Write-Warn "No se encontro la pantalla $BrowserScreen; se usa la principal."
    [System.Windows.Forms.Screen]::PrimaryScreen
}

function Start-Browser {
    Write-Step "Navegador ($BrowserScreenLabel)"
    if (-not $BrowserExe) { Write-Warn 'No se encontro Chrome ni Edge.'; return }
    if (-not (Test-Port $PreviewPort)) { Write-Warn 'El dashboard no esta corriendo; no se abre.'; return }
    if ((Get-BrowserProcesses).Count -gt 0) { Write-Ok 'Ya estaba abierto.'; return }
    # La ventana nace dentro de la pantalla destino y --start-fullscreen la
    # expande a esa pantalla. --app: sin pestanas ni barra; F11 sale.
    $bounds = (Get-TargetScreen).Bounds
    Start-Process $BrowserExe -ArgumentList @(
        "--user-data-dir=`"$BrowserProfile`"",
        "--app=$DashboardUrl",
        "--window-position=$($bounds.X + 50),$($bounds.Y + 50)",
        '--window-size=800,500',
        '--start-fullscreen',
        '--no-first-run',
        '--no-default-browser-check'
    )
    Write-Ok "Abierto: $DashboardUrl"
}

function Stop-Browser {
    Write-Step 'Navegador'
    $procIds = @(Get-BrowserProcesses | ForEach-Object ProcessId)
    if ($procIds.Count -eq 0) { Write-Ok 'No estaba abierto.'; return }
    # Cierre limpio primero: matarlo deja el aviso de "restaurar paginas".
    foreach ($procId in $procIds) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc -and $proc.MainWindowHandle -ne 0) { $null = $proc.CloseMainWindow() }
    }
    $deadline = (Get-Date).AddSeconds(3)
    while ((Get-Date) -lt $deadline -and (Get-BrowserProcesses).Count -gt 0) { Start-Sleep -Milliseconds 250 }
    foreach ($p in Get-BrowserProcesses) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
    Write-Ok 'Cerrado.'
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
    Start-Browser
}

function Invoke-Stop([switch]$KeepLhm) {
    # Tambien en restart/build: al reabrirse carga el bundle nuevo.
    Stop-Browser
    Write-Step 'Dashboard'
    Stop-Port $PreviewPort 'Dashboard'
    Stop-Camera
    if (-not $KeepLhm) { Stop-Lhm }
}

function Show-Status {
    $row = { param($name, $on, $extra) $text = if ($on) { 'corriendo' } else { 'detenido' }
        Write-Host ('  {0,-22} {1,-10} {2}' -f $name, $text, $extra) -ForegroundColor $(if ($on) { 'Green' } else { 'DarkGray' }) }
    Write-Step 'Estado'
    if ($LhmConfigured) {
        & $row 'LibreHardwareMonitor' ($null -ne (Get-LhmProcess)) $(if (Test-Port $LhmPort) { "web :$LhmPort" } else { 'web apagada' })
    } else {
        Write-Host ('  {0,-22} {1,-10} {2}' -f 'LibreHardwareMonitor', 'no configurado', 'define MONITOR_LHM_EXE en .env') -ForegroundColor Yellow
    }
    & $row 'Dashboard' (Test-Port $PreviewPort) "http://localhost:$PreviewPort"
    & $row 'go2rtc (camara)' (Test-Port $CameraPort) ":$CameraPort"
    & $row 'Navegador' ((Get-BrowserProcesses).Count -gt 0) $BrowserScreenLabel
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
