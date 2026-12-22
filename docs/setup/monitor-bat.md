# Uso diario con `scripts\monitor.bat`

`scripts\monitor.bat` levanta todo el Monitor PC en segundo plano, sin ventanas de terminal abiertas, y lo abre a pantalla completa en Chrome. Es un envoltorio de `scripts\monitor.ps1` (PowerShell).

```bat
scripts\monitor.bat            :: menú interactivo
scripts\monitor.bat start
scripts\monitor.bat stop
scripts\monitor.bat restart
scripts\monitor.bat status
scripts\monitor.bat build
```

## Qué hace cada comando

| Comando | Qué hace |
| --- | --- |
| `start` | Arranca LibreHardwareMonitor (si está configurado), compila si hace falta, arranca go2rtc y `vite preview` en el puerto **4173**, y abre el dashboard |
| `stop` | Cierra la ventana del dashboard, `vite preview`, go2rtc y LibreHardwareMonitor |
| `restart` | `stop` (sin cerrar LHM) + `start`. La ventana se reabre con el bundle nuevo |
| `build` | Como `restart`, pero fuerza un `vite build` |
| `status` | Muestra el estado de cada pieza y si el build está al día |

Sin argumento muestra un menú con las mismas opciones.

## Detalles

- **Build incremental:** solo ejecuta `vite build` (sin `tsc`, que es lo lento; `npm run build` sigue validando los tipos) cuando `src/`, `public/`, `index.html`, `vite.config.ts`, `package*.json`, `tsconfig*.json` o `.env` son más nuevos que `dist/.build-stamp`. Cambiar cualquier variable de `.env` dispara un rebuild, aunque no sea `VITE_`.
- **Reinicio de la preview:** `vite preview` se reinicia tras un build o si cambió algo en `server/`, `vite.config.ts` o `.env` (los plugins del servidor se cargan al arrancar).
- **go2rtc:** se lanza con `scripts/start-go2rtc.mjs` (ver [camara.md](camara.md)). Sin cámara configurada simplemente no arranca y la vista Camera queda en `offline`.
- **Navegador:** Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) o, si no está, Edge, abierto como ventana `--app` (sin pestañas ni barra) a pantalla completa en la pantalla configurada, apuntando a `http://localhost:4173`. `F11` sale de pantalla completa.
- **Perfil propio `.browser-profile/`** (ignorado por git): así la ventana del dashboard se encuentra y nunca se duplica aunque tengas tu Chrome normal abierto, y `stop` la cierra sin tocar el resto. El indicador de "abierto" del App dock tampoco la cuenta como tu Chrome.
- Se usa `localhost`: el dashboard solo escucha en `127.0.0.1` y solo responde a `http://localhost` (`http://127.0.0.1:4173` redirige ahí). Desde otro dispositivo de la red no conecta.

## LibreHardwareMonitor y la tarea programada

LHM necesita permisos de administrador para leer todos los sensores. Para no pedir UAC en cada arranque, `start` crea **una sola vez** la tarea programada **`MonitorPC-LibreHardwareMonitor`** (nivel de ejecución más alto, con tu usuario) en un PowerShell elevado: ese es el único aviso UAC. Después la tarea lanza LHM elevado sin preguntar.

- Si `MONITOR_LHM_EXE` cambia, `start` detecta que la tarea apunta a otro ejecutable y la vuelve a registrar (otro aviso UAC).
- Si no se puede crear la tarea (UAC cancelado), abre LHM directamente con aviso UAC.
- Solo LHM se eleva: `vite preview` y los programas del App dock corren con tus permisos normales.
- Para quitar la tarea: `Unregister-ScheduledTask -TaskName MonitorPC-LibreHardwareMonitor` en un PowerShell como administrador.

## Variables en `.env`

Ambas son opcionales y solo las lee `monitor.ps1` (no llevan `VITE_` y no entran en el bundle):

```env
# Ruta completa a LibreHardwareMonitor.exe. Sin ella, monitor.bat no lanza LHM.
MONITOR_LHM_EXE=C:\Programas\LibreHardwareMonitor\LibreHardwareMonitor.exe
# Número de pantalla de Windows (\\.\DISPLAYn) para el dashboard. Sin ella: principal.
MONITOR_BROWSER_SCREEN=1
```

- **Sin `MONITOR_LHM_EXE`, o si la ruta no existe:** `start` y `stop` avisan *"LibreHardwareMonitor no configurado: define MONITOR_LHM_EXE en .env"*, saltan LHM y siguen con el resto. Puedes abrir LHM a mano.
- **Sin `MONITOR_BROWSER_SCREEN`, o con un valor no numérico:** el dashboard se abre en la pantalla principal. Si el número no corresponde a ninguna pantalla conectada, avisa y usa la principal.
- El número de pantalla es el de *Configuración → Sistema → Pantalla → Identificar*.
- El valor se toma tal cual: sin expandir variables (`%USERPROFILE%` no funciona); las comillas que envuelven el valor se quitan.

## Ver el estado

```text
> scripts\monitor.bat status
> Estado
  LibreHardwareMonitor   corriendo  web :8085
  Dashboard              corriendo  http://localhost:4173
  go2rtc (camara)        corriendo  :1984
  Navegador              corriendo  pantalla 3
  Build                  al dia
```

- LHM aparece como **no configurado** sin `MONITOR_LHM_EXE`, y "web apagada" si corre pero su web server no escucha en el 8085.
- Si el dashboard no arranca, prueba en primer plano con `npm run serve` para ver el error.
