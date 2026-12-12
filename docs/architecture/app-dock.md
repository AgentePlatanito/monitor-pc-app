# App dock (lanzador de programas)

Guía del dock inferior que abre programas de la PC, con sus carpetas, sus íconos y el indicador de abierto (specs 18 y 19). Mockup: `resources/liquid_glass_dock.html`. Configuración para quien instala: [docs/setup/app-dock.md](../setup/app-dock.md).

## Qué es

- `AppDock.tsx`, dentro de `.dashboard` en todos los modos.
- Programas de la PC que se abren con un clic, opcionalmente agrupados en carpetas, con un punto debajo de los que ya están abiertos.

## Ubicación

- **Solo desde 1400px** (`display: none` por debajo).
- **Home:** fila 3 del grid, ancho completo, con los íconos centrados.
- **Otros modos:**
  - Tan ancho como sus botones, `position: fixed` abajo al centro, oculto con `translateY(150px)`.
  - Un `.app-dock-trigger` invisible de 40px a lo largo del borde inferior lo levanta tras 0.3 s de hover (`transition-delay` de CSS). Debe quedar justo antes de `.app-dock`, por el selector `trigger:hover + .app-dock`.
  - Al salir baja al instante.
  - `:focus-within` lo levanta sin demora, y también una carpeta abierta (`.app-dock:has(.app-folder.is-open)`).

## Configuración (`launcher.config.json`)

- Archivo ignorado por git en la raíz (copiar de `launcher.config.example.json`): `{ version: 1, groups: (App | Folder)[][] }`.
- Lo lee `server/launcherConfig.ts` **en cada petición**.
- **Validación de un programa:**
  - `id` en kebab-case, único en todo el archivo (programas de carpetas incluidos).
  - `name` / `target` no vacíos y recortados.
  - `args` opcional (`string[]`).
  - Como mucho uno de `icon` (nombre de Phosphor en kebab-case) o `image` (solo nombre de archivo, `.png` / `.svg` / `.webp`, en `public/app-icons/`; ver su README).
  - Sin ninguno de los dos solo se permite con un `target` absoluto, y muestra el ícono propio de Windows del programa (`autoIcon`).
  - `color` opcional `#rgb` / `#rrggbb`.
  - `process` opcional: un nombre de `.exe`, sin ruta, para el indicador de abierto.
- **Carpeta:** una entrada con `apps`: `{ id, name, icon | image (obligatorio), color?, apps: App[] }`.
  - `apps` no puede estar vacío.
  - Un solo nivel: una carpeta dentro de otra da "folders cannot be nested".
  - Sin `target` / `args` / `process`.
- `allApps(groups)` aplana las carpetas para `/launch`, `/icon` y `/running`.
- Cualquier fallo marca toda la config como `invalid`, con un mensaje que nombra la entrada (p. ej. `groups[1][2]: …` o `groups[0][0].apps[1]: …`).
- Los grupos vacíos se saltan. Entre grupos va un divisor (`.app-dock-divider`).

## Servidor (`server/launcherPlugin.ts`, dev y preview)

### `GET /api/apps/list`

- Devuelve `LauncherListDto` (`src/types/launcher.ts`):
  - `ok`, con `canLaunch` (= petición local) y grupos de `LauncherItemDto` (`kind: 'app' | 'folder'`, las carpetas con sus `apps`).
  - `missing`.
  - `invalid` + `error`.
- Responde a cualquiera y **nunca incluye `target` / `args` / `process`**.

### `POST /api/apps/launch { id }`

- JSON ≤ 4 KB. Responde 204.
- **Solo localhost** (`isLocalRequest`) y **solo same-origin** (`isSameOriginPost`).
- Errores: 400 / 409 `{ reason: 'missing' | 'invalid' }` / 404 `{ reason: 'unknown-id' | 'target-missing' }` / 502.
- El navegador solo envía el id.
- **Lanzamiento:**
  - `cmd.exe /d /s /c "start "" "target" "arg"…"` con `windowsVerbatimArguments: true` y cada pieza entrecomillada a mano. El escape con barras invertidas de Node rompe `cmd` con espacios o `&`.
  - `detached` + `unref()`, para que los programas sobrevivan al servidor.
  - Siempre lanza: no comprueba si ya está abierto.
- Un `target` absoluto (`C:\…`, `\\…`) que no existe da 404 sin llamar a `start`, que abriría un diálogo de error de Windows. Un comando de `PATH` que no existe sí lo abre, así que conviene usar rutas absolutas o `.lnk`.
- Los programas heredan los permisos del servidor: `monitor.bat` solo eleva LibreHardwareMonitor, nunca `vite preview`.

## Íconos

- `src/constants/appIcons.ts` es un mapa curado de nombre → Phosphor (peso `fill`, con el `color` de la entrada o `--text-main`). Un nombre desconocido muestra `AppWindow` + un `console.warn`.
- Las imágenes se sirven desde `/app-icons/`. Bajo `vite preview`, una imagen nueva necesita `monitor.bat build`.
- **Íconos de Windows:** `GET /api/apps/icon/<id>`.
  - Responde a cualquiera, con ETag + `no-cache`.
  - 404 si el id es desconocido, si no es `autoIcon` o si falta el archivo; 502 si falla la extracción.
  - Lo sirve `server/appIconExtractor.ts`: pide el ícono al Shell (`IShellItemImageFactory`, 256px, conservando el alfa) mediante un PowerShell de vida corta (rutas pasadas en variables de entorno, `-EncodedCommand`).
  - Cachea el PNG en `.app-icon-cache/` (ignorado por git), con clave ruta + tamaño + mtime. Los fallos se recuerdan en memoria.
  - Una imagen que no carga vuelve a `AppWindow`.
- URLs, protocolos y comandos de `PATH` no tienen archivo que leer, así que necesitan `icon` o `image`.

## Cliente

- `src/services/launcherApi.ts` y `src/hooks/useAppLauncher.ts`.
  - Carga al montar, con el `focus` de la ventana y cuando la pestaña vuelve a ser visible.
  - Una recarga fallida conserva la última lista.
  - Los lanzamientos van en paralelo, con `pendingIds`.
- **Estados:**
  - Sin lista aún / `missing` / sin grupos: no se pinta nada (Home mantiene 2 filas).
  - `invalid`: un aviso "launcher.config.json is invalid" con el motivo como tooltip.
  - `canLaunch: false` (LAN): botones deshabilitados con el tooltip "Only available on the PC".
- **Clic:**
  - Rebote `scale(0.9)` de 150 ms (`LAUNCHER_BOUNCE_MS`).
  - `.is-pending` + deshabilitado hasta que `/launch` responde.
  - Los fallos muestran un `.launcher-toast` de 6 s (`LAUNCHER_ERROR_TOAST_MS`, mismo estilo que `.tasks-toast`): "Couldn't open X", más " — file not found" con `target-missing`.
- Tooltips: `data-tooltip` + `::after`, visibles con hover y `:focus-visible`.

## Carpetas (`AppFolder.tsx`)

- Un `.app-btn.app-folder` con `aria-haspopup`, `aria-expanded`, tooltip = `name` y `--folder-color`.
- `AppDock` pinta sus programas con el mismo `AppButton` dentro de `.app-folder-panel`:
  - Un panel glass centrado 16px por encima del botón, con una flecha.
  - Como mucho 6 por fila (`--folder-columns`).
  - Fondo `rgba(20, 20, 25, 0.85)`, porque `.app-dock` es un backdrop root.
- **Apertura y cierre:**
  - `AppDock` guarda `openFolderId`: una sola carpeta abierta a la vez.
  - La cierra cualquier lanzamiento (desde el panel o desde el dock) y un cambio de modo (prop `view` desde `App.tsx`).
  - La carpeta se cierra con un segundo clic, con Esc (el foco vuelve a la carpeta) y con un `pointerdown` fuera de la carpeta y de su panel (también en otra parte del dock).
  - Al abrir, se enfoca el primer programa habilitado.
- Abierta lleva `.is-open`: fondo glass + halo en el color de la carpeta, con su tooltip oculto.
- Desde la LAN las carpetas se abren con sus programas deshabilitados.

## Indicador de abierto

### Servidor

- `GET /api/apps/running` devuelve `{ running: ids }` (`RunningAppsDto`, solo programas).
  - **Solo localhost** (403).
  - `{ running: [] }` con la config ausente o inválida.
  - 502 si falla `tasklist`.
- `server/runningApps.ts` toma los nombres de imagen de `tasklist /fo csv /nh`, sin distinguir mayúsculas.
- El nombre de cada programa se resuelve en este orden:
  1. `process`.
  2. El nombre base de un `target` `.exe` absoluto.
  3. El `.exe` al que apunta un `.lnk` absoluto. Se lee con `WScript.Shell` en un PowerShell de vida corta (rutas en una variable de entorno) y se cachea por ruta + mtime.
  4. Ninguno. URLs, protocolos, comandos de `PATH`, lanzadores tipo `Update.exe` y los `.lnk` "advertised" de Office necesitan `process`.
- El Chrome / Edge del propio dashboard no cuenta: `.browser-profile` en la línea de comandos, o un hijo de ese proceso.
  - Se clasifica con `Get-CimInstance Win32_Process`, y solo cuando hay un PID de navegador sin clasificar y no se conoce ninguno normal con ese nombre.
  - Se cachea por PID hasta que desaparece.
- La foto de procesos se cachea `RUNNING_CACHE_MS` (2 s), con una sola consulta en vuelo.

### Cliente

- `src/hooks/useRunningApps.ts` consulta:
  - Al montar.
  - Cada `LAUNCHER_RUNNING_POLL_MS` (5 s) mientras la pestaña está visible; nunca mientras está oculta.
  - Con el `focus` de la ventana.
  - `LAUNCHER_RUNNING_AFTER_LAUNCH_MS` (2 s) después de cada lanzamiento correcto (`launchCount` desde `useAppLauncher`).
- Solo consulta con `canLaunch`. Un fallo conserva el último estado.
- `.app-btn.is-running::before` es un punto de 5px debajo del ícono, en `--app-color` (el `color` de la entrada) o `--text-main`, con brillo.
- Una carpeta lo muestra cuando uno de sus programas está abierto.
- Es solo visual: un clic sigue lanzando.
