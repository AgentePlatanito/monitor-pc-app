# 18 — Dock de programas: lanzar aplicaciones del PC desde el dashboard

**Estado:** Implementado
**Depende de:** SPEC 11, SPEC 12, SPEC 17
**Fecha:** 2026-10-29

**Objetivo:** Agregar un dock inferior de programas, configurado en un archivo JSON, que abre aplicaciones, accesos directos o URLs del PC con un clic desde el dashboard.

## Por qué existe este spec

- El dashboard vive en la pantalla del PC. El usuario quiere abrir sus programas (Terminal, VS Code, Spotify, Discord…) desde ahí, con la estética del mockup `resources/liquid_glass_dock.html`.
- El navegador no puede abrir programas. Lo hace el servidor Node de Vite, igual que Calendar, Tasks y Notes ya hablan con APIs externas desde `server/`.
- Agregar un programa tiene que ser sencillo: una entrada en un JSON, sin tocar código y sin rebuild. Un ícono nuevo de Phosphor cuesta una línea; un logo propio, soltar una imagen en una carpeta.
- Abrir programas es una acción con efecto real en el PC. Por eso el servidor solo abre lo que está en el JSON, y solo si la petición viene del propio PC.

## Alcance

**Incluido:**

- **Archivo de configuración `launcher.config.json`** (raíz del repo):
  - Ignorado por git (rutas personales del PC). Se versiona `launcher.config.example.json` con los 6 programas del mockup.
  - Lo lee el servidor. El cliente nunca ve `target` ni `args`.
  - Se relee en **cada** petición a `/api/apps/*`: un cambio en el JSON se ve al recargar la lista, sin reiniciar ni hacer build.
  - Los programas van en **grupos**. Entre grupo y grupo el dock dibuja un divisor (`.app-dock-divider`), como el mockup.
- **Cada programa:**
  - `id` único (kebab-case), `name` (tooltip y `aria-label`), `target` y `args` opcional.
  - `target`: cualquier cosa que acepte el shell de Windows: ruta a `.exe`, `.lnk` o carpeta; un comando del `PATH` (`wt`, `code`); una URL (`https://…`, `spotify:`, `ms-settings:`).
  - Ícono: **a lo sumo uno** de `icon` (nombre de Phosphor en kebab-case, peso `fill`, como el mockup) o `image` (nombre de archivo dentro de `public/app-icons/`). Sin ninguno, el ícono real del programa (ver abajo), lo que solo vale con un `target` de ruta absoluta.
  - `color` opcional (hex `#rrggbb` o `#rgb`) para el ícono Phosphor y su `drop-shadow` en hover. Sin color usa `--text-main`. Con `image` o el ícono de Windows se ignora.
- **Ícono real del programa (`autoIcon`):** sin `icon` ni `image`, el servidor pide a Windows el ícono del `target` (`.exe`, `.lnk`, …) a 256px con `IShellItemImageFactory` (los mismos íconos que el Explorador y la barra de tareas), en un PowerShell de corta vida (`server/appIconExtractor.ts`, ~0.5 s). El PNG queda en `.app-icon-cache/` (ignorado por git) con una clave de ruta + tamaño + fecha del archivo, así un programa actualizado trae su ícono nuevo. Una extracción fallida se recuerda en memoria. Si la imagen no carga, el botón muestra `AppWindow`.
- **Íconos Phosphor por nombre:** `src/constants/appIcons.ts` mapea nombre → componente de `@phosphor-icons/react`. Arranca con los del ejemplo (`terminal-window`, `code`, `browser`, `spotify-logo`, `discord-logo`, `notepad`). Sumar uno = un import y una línea. Un nombre que no está en el mapa usa `AppWindow` y deja un `console.warn` con el nombre.
- **Imágenes propias:** carpeta `public/app-icons/` (versionada, con un `README.md` corto). PNG, SVG o WebP, mostradas al tamaño del ícono (2.2rem), `object-fit: contain`.
- **Lanzamiento (servidor):**
  - Plugin Vite nuevo `server/launcherPlugin.ts`, montado en `configureServer` y `configurePreviewServer`, igual que `notesPlugin.ts`.
  - Lectura y validación del JSON en `server/launcherConfig.ts`.
  - Abre con `spawn('cmd.exe', ['/d', '/s', '/c', 'start', '""', target, ...args], { detached: true, stdio: 'ignore', windowsHide: true })` y `unref()`. El proceso queda independiente del servidor: reiniciar o cerrar `vite preview` no cierra el programa.
  - *Nota de implementación:* Node escapa las comillas con `\`, que `cmd.exe` no entiende (un argumento con espacios o `&` hacía salir a `cmd` con 1). Por eso se usa `windowsVerbatimArguments: true` y la línea se arma a mano: `/d /s /c "start "" "target" "arg"…"`, cada pieza entre comillas (las comillas internas se duplican).
  - Si `target` es una ruta absoluta (`C:\…`, `\\…`) y no existe, responde `404 { reason: 'target-missing' }` sin llamar a `start`.
  - Un código de salida distinto de 0 de `cmd.exe` responde `502 { error }`.
  - **Siempre lanza:** si el programa ya está abierto, se ejecuta igual. Cada app decide si abre otra ventana o trae la suya al frente.
  - **Solo localhost** para lanzar: `isLocalRequest` de `server/localRequest.ts`.
- **Rutas `/api/apps/*`:**
  - `GET /api/apps/list` → `200 LauncherListDto`. Responde a cualquiera (no expone `target` ni `args`) e incluye `canLaunch` (= petición local).
  - `POST /api/apps/launch` `{ id }` (JSON ≤ 4 KB) → `204`.
  - Errores de `/launch`: `403` no local, `400` cuerpo inválido, `409 { reason: 'missing' | 'invalid' }` config ausente o inválida, `404 { reason: 'unknown-id' | 'target-missing' }`, `502 { error }` falla al lanzar.
  - `GET /api/apps/icon/<id>` → `200 image/png` con `ETag` y `Cache-Control: no-cache` (`304` si no cambió). Responde a cualquiera. `404` id desconocido, entrada con `icon` / `image` o archivo inexistente; `502` Windows no dio ícono.
- **Componente `AppDock.tsx`** (dentro de `.dashboard`, en todos los modos):
  - Markup y estilos del mockup: `.app-dock`, `.app-btn` con tooltip `data-tooltip` (`::after`), `.app-dock-divider`, `.app-dock-trigger`.
  - Botones `type="button"` con `aria-label` = `name`. El foco usa el anillo global de `index.css`.
  - **Home (≥ 1400px):** el grid pasa a `grid-template-rows: 1fr 1fr auto` y el dock ocupa la 3ª fila a todo el ancho del grid, con los íconos centrados, en el flujo normal.
  - **Resto de modos (≥ 1400px):** dock `position: fixed`, abajo al centro, oculto (`translateY(150px)`). Solo tan ancho como sus botones. Zona invisible `.app-dock-trigger` de 40px de alto en el borde inferior. Con el cursor 0.3 s sobre la zona o sobre el dock, sube. Al salir baja sin retardo. `:focus-within` también lo muestra (teclado).
  - **Por debajo de 1400px:** dock y zona de activación ocultos (`display: none`).
  - Sin lista cargada todavía, config ausente (`status: 'missing'`) o grupos vacíos: el dock no se renderiza y Home vuelve a 2 filas.
  - Config inválida (`status: 'invalid'`): el dock se muestra con un solo aviso "launcher.config.json is invalid" y el motivo como tooltip, en vez de los botones.
  - Desde la LAN (`canLaunch: false`): botones deshabilitados y tooltip "Only available on the PC".
- **Feedback del clic:**
  - Rebote `scale(0.9)` de 150 ms, como el mockup.
  - El botón queda deshabilitado (`.is-pending`) mientras el servidor responde. Los demás siguen activos.
  - Si falla, un toast de 6 s `.launcher-toast` "Couldn't open Spotify" (+ "file not found" con `target-missing`), con el mismo estilo que `.tasks-toast`.
- **Cliente:**
  - `src/types/launcher.ts` (DTOs), `src/services/launcherApi.ts` (fetch), `src/hooks/useAppLauncher.ts`.
  - El hook pide la lista al montar y cuando la ventana recupera el foco (`focus` / `visibilitychange`). Una falla de red al recargar mantiene la última lista.
  - `src/constants/launcher.ts`: `LAUNCHER_ERROR_TOAST_MS = 6_000`, `LAUNCHER_BOUNCE_MS = 150`.
- **Documentación:** `CLAUDE.md` (sección del dock de programas) y `public/app-icons/README.md`.

**Fuera de alcance (para specs futuros):**

- Indicador de "abierto" y traer al frente la ventana de un programa ya abierto (próximo spec).
- Editar la lista de programas desde la UI.
- Extraer el ícono real del `.exe`.
- Lanzar desde la LAN (tablet como control remoto).
- Dock por debajo de 1400px.
- Lanzar como administrador.
- Reordenar programas con drag & drop.

## Modelo de datos

```jsonc
// launcher.config.json
{
  "version": 1,
  "groups": [
    [
      { "id": "terminal", "name": "Terminal", "target": "wt", "icon": "terminal-window", "color": "#00ff87" },
      { "id": "vscode", "name": "VS Code", "target": "code", "icon": "code", "color": "#00e5ff" },
      { "id": "browser", "name": "Browser", "target": "https://www.google.com", "icon": "browser", "color": "#ff3366" }
    ],
    [
      { "id": "spotify", "name": "Spotify", "target": "spotify:", "icon": "spotify-logo", "color": "#1ed760" },
      { "id": "discord", "name": "Discord", "target": "C:\\Users\\me\\AppData\\Local\\Discord\\Update.exe", "args": ["--processStart", "Discord.exe"], "icon": "discord-logo", "color": "#5865F2" },
      { "id": "notion", "name": "Notion", "target": "notion:", "image": "notion.png" }
    ]
  ]
}
```

Reglas de validación (`server/launcherConfig.ts`). Cualquier falla → la config entera es `invalid` con un mensaje que nombra la entrada (`groups[1][2]: "icon" and "image" are mutually exclusive`):

- `version` = `1`.
- `groups`: array de arrays. Los grupos vacíos se ignoran.
- `id`: `/^[a-z0-9]+(-[a-z0-9]+)*$/`, único en todo el archivo.
- `name` y `target`: strings no vacíos (sin espacios a los costados).
- `args`: array de strings, opcional.
- A lo sumo uno de `icon` (kebab-case) o `image` (solo nombre de archivo: sin `/`, `\` ni `..`; extensión `.png`, `.svg` o `.webp`). Ninguno solo con un `target` absoluto (`C:\…`, `\\…`).
- `color`: `/^#([0-9a-f]{3}|[0-9a-f]{6})$/i`, opcional.

```ts
// src/types/launcher.ts
export interface LauncherAppDto {
  id: string;
  name: string;
  icon?: string;   // Phosphor name, kebab-case
  image?: string;  // file name in public/app-icons/
  autoIcon?: true; // neither: GET /api/apps/icon/<id>
  color?: string;
}

export type LauncherListDto =
  | { status: 'ok'; canLaunch: boolean; groups: LauncherAppDto[][] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };
```

## Archivos

- Nuevos:
  - `launcher.config.example.json`
  - `public/app-icons/README.md`
  - `server/launcherConfig.ts`, `server/launcherPlugin.ts`, `server/appIconExtractor.ts`
  - `src/types/launcher.ts`, `src/services/launcherApi.ts`, `src/hooks/useAppLauncher.ts`
  - `src/constants/launcher.ts`, `src/constants/appIcons.ts`
  - `src/components/AppDock.tsx`
- Modificados:
  - `.gitignore` (+ `launcher.config.json`, `.app-icon-cache/`)
  - `vite.config.ts` (registra `launcherPlugin`)
  - `src/App.tsx` (monta `<AppDock />` dentro de `.dashboard`)
  - `src/App.css` (estilos del dock, fila 3 de Home, modo flotante, toast)
  - `CLAUDE.md`

## Plan de implementación

1. **Config y validación.**
   - `launcher.config.example.json`, `.gitignore`, `server/launcherConfig.ts` (lee el archivo en cada llamada, valida, devuelve `ok` / `missing` / `invalid`).
2. **Plugin con `/list`.**
   - `server/launcherPlugin.ts` con `GET /api/apps/list`. Registrarlo en `vite.config.ts`.
   - Prueba manual: `curl http://localhost:5173/api/apps/list` devuelve los grupos sin `target`; sin archivo devuelve `missing`; con un `id` repetido devuelve `invalid` con el motivo.
3. **Lanzamiento.**
   - `POST /api/apps/launch` con `spawn` + `start`, validación de ruta absoluta y todos los códigos de error.
   - Prueba manual: `curl -X POST -d '{"id":"terminal"}' …/api/apps/launch` abre Windows Terminal y responde `204`.
4. **Dock estático en Home.**
   - Tipos, `launcherApi.ts`, `useAppLauncher.ts` (lista al montar y al recuperar el foco), `appIcons.ts`, `AppDock.tsx`.
   - Estilos del mockup, fila 3 en Home, oculto bajo 1400px, sin dock si la config falta.
   - Prueba manual: los 6 íconos del ejemplo con sus colores, divisor y tooltips.
5. **Clic y feedback.** Rebote, `.is-pending`, toast de error, botones deshabilitados con `canLaunch: false`, aviso de config inválida.
6. **Modo flotante.** `.app-dock-trigger`, ocultamiento, retardo de 0.3 s y `:focus-within` en los modos que no son Home.
7. **Imágenes propias.** Soporte de `image` + `public/app-icons/README.md`.
8. **Documentación.** `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] `git status` no muestra `launcher.config.json` y sí `launcher.config.example.json`.
- [ ] Copiar el ejemplo a `launcher.config.json` muestra en Home (≥ 1400px) los 6 programas en dos grupos con un divisor entre ellos, debajo de Clock y Calendar, sin solaparlos.
- [ ] Cada ícono Phosphor usa el color de su entrada; pasar el cursor muestra el tooltip con `name` y el ícono sube con `drop-shadow`.
- [ ] Clic en "Terminal" abre Windows Terminal y el botón rebota.
- [ ] Una entrada con `target: "https://example.com"` abre la URL en el navegador predeterminado.
- [ ] Una entrada con un `.lnk` del menú Inicio abre el programa del acceso directo.
- [ ] Agregar una entrada nueva al JSON y volver a la pestaña (foco) la muestra en el dock sin reiniciar `vite`.
- [ ] Una entrada con `"image": "notion.png"` y el archivo en `public/app-icons/` muestra esa imagen.
- [ ] Una entrada con `"icon": "no-existe"` muestra `AppWindow` y deja un `console.warn`.
- [ ] Una entrada con `target` `C:\…\Code.exe` sin `icon` ni `image` muestra el ícono real de VS Code; la segunda carga sale de `.app-icon-cache/`.
- [ ] Una entrada sin `icon` ni `image` con `target` `wt` o una URL deja la config `invalid`.
- [ ] Un `id` repetido o una entrada con `icon` e `image` a la vez muestra "launcher.config.json is invalid" en el dock, con el motivo en el tooltip.
- [ ] Sin `launcher.config.json`, no hay dock y Home tiene sus 2 filas.
- [ ] Una entrada con `target` `C:\no\existe.exe` muestra el toast "Couldn't open … — file not found" durante 6 s.
- [ ] Mientras `/launch` responde, el botón tiene `.is-pending` y no acepta otro clic.
- [ ] Con un programa ya abierto, clic en su botón lo vuelve a lanzar (no hay indicador de "abierto").
- [ ] En System, Tasks, Notes, Focus y Camera el dock no se ve. Con el cursor 0.3 s en el borde inferior sube, y al salir del dock baja.
- [ ] Llegar con Tab a un botón del dock flotante lo hace visible.
- [ ] Por debajo de 1400px de ancho no hay dock ni zona de activación.
- [ ] Desde otro dispositivo de la LAN, los botones están deshabilitados con el tooltip "Only available on the PC", y `POST /api/apps/launch` responde `403`.
- [ ] `/api/apps/list` nunca incluye `target` ni `args`.
- [ ] `POST /api/apps/launch { "id": "x" }` con un id que no está en el JSON responde `404` y no ejecuta nada.
- [ ] Cerrar `vite preview` (`monitor.bat stop`) no cierra los programas abiertos desde el dock.

## Decisiones tomadas y descartadas

- **Sí: JSON en disco leído por el servidor.** Una sola fuente de verdad. Se edita sin código y sin rebuild.
- **No: constante TS en `src/`.** Cada cambio obliga a rebuild.
- **Sí: releer el JSON en cada petición.** El archivo es chico. Los cambios se ven sin reiniciar.
- **No: leerlo solo al arrancar.** Obliga a `monitor.bat restart` por cada programa nuevo.
- **Sí: el cliente envía solo el `id`.** El servidor nunca ejecuta texto que venga del navegador.
- **Sí: Phosphor por nombre + imagen propia.** Phosphor da la estética neón del mockup; la imagen cubre logos que Phosphor no tiene.
- **Sí (revisado): el ícono real del `.exe` cuando no hay `icon` ni `image`.** Los íconos genéricos de Phosphor (`code`, `browser`, `notepad`) no se distinguían de un vistazo. El costo (PowerShell / System.Drawing) se paga una vez por programa gracias a la caché. Para URLs y comandos del `PATH` sigue haciendo falta `image` o `icon`.
- **No: Simple Icons.** Logos de marca monocromos, pero quitó casi todas las marcas de Microsoft (VS Code, Teams) y suma una dependencia.
- **Sí: mapa curado de íconos (`appIcons.ts`).** Un ícono nuevo es una línea. Importar todo Phosphor por nombre suma ~1 MB al bundle.
- **No: Phosphor dinámico completo.** Mismo motivo.
- **Sí: `target` vía `cmd /c start`.** Cubre `.exe`, `.lnk`, carpetas, comandos del `PATH`, URLs y apps de la Store.
- **No: solo `.exe` + args.** No abre URLs ni apps UWP.
- **Sí: chequear la existencia de rutas absolutas antes de `start`.** `start` con un archivo inexistente abre un diálogo de error de Windows en vez de devolver un error limpio.
- **Sí: lanzar solo desde localhost.** Igual que Calendar, Tasks y Notes. Abrir programas tiene efecto real en el PC.
- **No: lanzar desde la LAN.** Cualquiera en la Wi‑Fi podría abrir programas.
- **Sí: `/list` responde a todos, sin `target` ni `args`.** Desde la LAN el dock se ve, deshabilitado.
- **Sí: config ignorada por git + ejemplo versionado.** Las rutas son personales del PC.
- **Sí: ubicación igual al mockup.** Fila fija en Home (a todo el ancho, decidido en la implementación); flotante auto-ocultable en los demás modos, con 0.3 s de retardo en vez del 1.2 s del mockup (más rápido, sin aparecer al pasar el cursor de largo).
- **Sí: oculto bajo 1400px.** Solo tiene sentido en la pantalla del PC, y bajo 640px chocaría con la barra de navegación inferior.
- **Sí: siempre lanzar.** Elección del usuario. El indicador de "abierto" va en el próximo spec.
- **Sí: rebote + toast de error de 6 s.** Igual que los toasts de Tasks y Notes.
- **Sí: grupos como arrays de arrays.** El divisor sale solo entre grupos; no hace falta una entrada "divider".
- **Sí: proceso `detached` + `unref()`.** Los programas sobreviven a reinicios del servidor.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| `vite preview` corre elevado y los programas heredan permisos de administrador | `monitor.bat` solo eleva LibreHardwareMonitor (tarea programada). Documentado en `CLAUDE.md`. |
| `start` con un comando inexistente del `PATH` abre un diálogo de Windows | Solo las rutas absolutas se chequean antes. Documentado en el ejemplo: preferir rutas absolutas o `.lnk`. |
| Comillas o espacios en `target` / `args` mal interpretados por `cmd.exe` | Cada pieza va entre comillas en una línea verbatim (`windowsVerbatimArguments`), y el título vacío `""` va antes del `target`. Probado con espacios, `&`, `^` y comillas. |
| JSON editado a mano con errores | Validación completa con el motivo y la entrada. El dock muestra el aviso en vez de fallar en silencio. |
| La zona de activación de 40px tapa clics en el borde inferior de otras tarjetas | Solo existe fuera de Home y ≥ 1400px; el grid está capado a 720px de alto y no llega al borde. |

## Lo que **no** está en este spec

- Indicador de "abierto" y foco de la ventana existente (próximo spec).
- Editar la lista desde la UI.
- Ícono real del `.exe`.
- Lanzar desde la LAN.
- Dock por debajo de 1400px.
- Lanzar como administrador.
- Reordenar con drag & drop.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
