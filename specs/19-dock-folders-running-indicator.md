# 19 — Dock de programas: carpetas e indicador de programa abierto

**Estado:** Implementado
**Depende de:** SPEC 18
**Fecha:** 2026-10-30

**Objetivo:** Agrupar programas del dock en carpetas que se abren como un panel flotante con un clic, y marcar con un punto los programas que ya están abiertos en el PC.

## Por qué existe este spec

- El dock del spec 18 ya tiene 5 grupos y ~20 programas. Las carpetas permiten agrupar (p. ej. "Desarrollo": Terminal, VS Code, Figma, Git) sin alargar el dock.
- El spec 18 dejó fuera el indicador de "abierto" a propósito, como próximo spec.
- El navegador no puede ver procesos. Lo hace el servidor Node de Vite, igual que ya lanza los programas.

## Alcance

**Incluido:**

- **Carpetas en `launcher.config.json`:**
  - Una entrada de un grupo puede ser una carpeta: `{ id, name, icon | image, color?, apps: [...] }`, sin `target` ni `args`.
  - `apps` es un array no vacío de programas con el mismo formato del spec 18.
  - Un solo nivel: una carpeta dentro de una carpeta deja la config `invalid`.
  - La carpeta necesita `icon` o `image` (no tiene `target` del que sacar un ícono de Windows).
  - Los `id` siguen siendo únicos en todo el archivo, carpetas y programas de carpetas incluidos.
  - `/launch` y `/icon/<id>` encuentran también los programas de dentro de las carpetas.
- **Campo nuevo `process` (opcional) en cada programa:** nombre de imagen del proceso (`"WhatsApp.exe"`), para el indicador. Ver "Detección".
- **Panel de la carpeta (`AppFolder.tsx`):**
  - Clic en la carpeta abre el panel. Se cierra con otro clic en la carpeta, Esc, `pointerdown` fuera del dock, al lanzar un programa del panel o al cambiar de modo.
  - Solo una carpeta abierta a la vez.
  - Panel glass (`.app-folder-panel`) encima del botón, centrado sobre él, con una flecha/separación de 16px, como la imagen. Hasta 6 íconos por fila; más pasan a otra fila.
  - Los programas del panel son los mismos `.app-btn` del dock (tooltip, rebote, `.is-pending`, toast de error, LAN deshabilitado).
  - Botón carpeta: `.app-btn.app-folder` con `aria-haspopup="true"` y `aria-expanded`. Abierta → `.is-open`: fondo glass tenue y halo en el color de la carpeta, como el botón resaltado de la imagen. Tooltip = `name`.
  - Teclado: abrir lleva el foco al primer programa del panel; Esc cierra y devuelve el foco a la carpeta.
  - Modo flotante (fuera de Home): con una carpeta abierta el dock queda arriba aunque el cursor salga (`.app-dock:has(.app-folder.is-open)`).
  - Desde la LAN la carpeta se abre igual; sus programas están deshabilitados con "Only available on the PC".
- **Indicador de abierto:**
  - Punto de 5px debajo del ícono (`.app-btn.is-running::before`; `::after` ya es el tooltip), en el `color` de la entrada o `--text-main`, con un leve glow.
  - La carpeta muestra el punto si alguno de sus programas está abierto.
  - Es solo visual: el clic sigue lanzando, como en el spec 18.
- **Detección (servidor, `server/runningApps.ts`):**
  - `tasklist /fo csv /nh` → nombres de imagen y PID en ejecución (comparación sin mayúsculas).
  - Nombre de proceso de cada programa, en orden: `process` si está → basename del `target` si es una ruta absoluta a `.exe` → si es `.lnk`, el `.exe` al que apunta (resuelto con `WScript.Shell` en un PowerShell de corta vida, mismo patrón que `appIconExtractor.ts`: rutas en variables de entorno, `-EncodedCommand`; cacheado en memoria por ruta + fecha del archivo) → si no, sin indicador.
  - **Procesos del dashboard ignorados:** los `chrome.exe` / `msedge.exe` con `--user-data-dir` en `.browser-profile` (el Chrome `--app` de `monitor.bat`) no cuentan. Se consulta la línea de comandos con `Get-CimInstance Win32_Process` solo cuando aparece un PID de esos nombres que todavía no está clasificado. La clasificación se cachea por PID y se olvida cuando el PID desaparece.
  - Respuesta cacheada 2 s en el servidor (`RUNNING_CACHE_MS`).
- **Ruta nueva `GET /api/apps/running`:**
  - `200 { running: string[] }`: ids de programas abiertos (nunca carpetas; el cliente calcula la carpeta).
  - **Solo localhost** (`isLocalRequest`): `403` desde la LAN.
  - Config ausente o inválida → `200 { running: [] }`. Falla de `tasklist` → `502 { error }`.
- **Cliente:**
  - `src/hooks/useRunningApps.ts`: consulta al montar, cada 5 s mientras la pestaña está visible, al recuperar el foco y 2 s después de cada lanzamiento. Solo si `canLaunch`. Una falla mantiene el último estado.
  - `src/constants/launcher.ts`: `LAUNCHER_RUNNING_POLL_MS = 5_000`, `LAUNCHER_RUNNING_AFTER_LAUNCH_MS = 2_000`.
- **Ejemplo y documentación:** `launcher.config.example.json` con una carpeta "Development" y un `process`; `CLAUDE.md` (sección del dock).

**Fuera de alcance (para specs futuros):**

- Traer al frente la ventana de un programa ya abierto (el clic sigue lanzando).
- Carpetas anidadas.
- Ícono automático de carpeta (mosaico con los íconos de sus programas).
- Abrir carpetas con hover.
- Navegación con flechas dentro del panel.
- Ver programas abiertos desde la LAN.
- Detectar por ruta completa del ejecutable.
- Editar carpetas desde la UI.

## Modelo de datos

```jsonc
// launcher.config.json (version sigue en 1: el formato solo suma campos)
{
  "version": 1,
  "groups": [
    [
      {
        "id": "dev", "name": "Desarrollo", "icon": "folder", "color": "#00e5ff",
        "apps": [
          { "id": "terminal", "name": "Terminal", "target": "wt", "icon": "terminal-window", "color": "#00ff87", "process": "WindowsTerminal.exe" },
          { "id": "vscode", "name": "VS Code", "target": "C:\\…\\Code.exe" }
        ]
      },
      { "id": "whatsapp", "name": "WhatsApp", "target": "whatsapp:", "icon": "whatsapp-logo", "process": "WhatsApp.exe" }
    ]
  ]
}
```

Validación nueva (`server/launcherConfig.ts`, mismo estilo de mensajes `groups[0][0].apps[1]: …`):

- Una entrada con `apps` es carpeta: `id`, `name`, a lo sumo uno de `icon` / `image` y al menos uno, `color` opcional. `target`, `args` o `process` en una carpeta → `invalid`.
- `apps`: array no vacío; cada elemento es un programa (una entrada con `apps` dentro → `invalid`: "folders cannot be nested").
- `process`: string, solo nombre de archivo (sin `/`, `\`), terminado en `.exe` (sin mayúsculas). Opcional.

```ts
// server/launcherConfig.ts
export interface LauncherApp { /* spec 18 */ process?: string }
export interface LauncherFolder { id: string; name: string; icon?: string; image?: string; color?: string; apps: LauncherApp[] }
export type LauncherItem = LauncherApp | LauncherFolder; // carpeta = tiene `apps`
// LauncherConfigResult ok → groups: LauncherItem[][]
// helper: allApps(groups): LauncherApp[] (aplana carpetas) para /launch, /icon y /running

// src/types/launcher.ts
export interface LauncherAppDto { kind: 'app'; id: string; name: string; icon?: string; image?: string; autoIcon?: true; color?: string }
export interface LauncherFolderDto { kind: 'folder'; id: string; name: string; icon?: string; image?: string; color?: string; apps: LauncherAppDto[] }
export type LauncherItemDto = LauncherAppDto | LauncherFolderDto;
export type LauncherListDto =
  | { status: 'ok'; canLaunch: boolean; groups: LauncherItemDto[][] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };
export interface RunningAppsDto { running: string[] }
```

`process` no viaja al cliente (como `target` y `args`).

## Archivos

- Nuevos:
  - `server/runningApps.ts`
  - `src/components/AppFolder.tsx`
  - `src/hooks/useRunningApps.ts`
- Modificados:
  - `server/launcherConfig.ts`, `server/launcherPlugin.ts`
  - `src/types/launcher.ts`, `src/services/launcherApi.ts`, `src/hooks/useAppLauncher.ts` (avisa del lanzamiento para la consulta a los 2 s)
  - `src/constants/launcher.ts`, `src/components/AppDock.tsx` (`AppButton` reutilizado por el panel), `src/App.css`
  - `launcher.config.example.json`, `CLAUDE.md`

## Plan de implementación

1. **Config con carpetas y `process`.**
   - Tipos, validación y `allApps` en `launcherConfig.ts`. `/launch` e `/icon` usan `allApps`. `/list` manda `kind` y las carpetas.
   - Prueba manual: `curl …/api/apps/list` con una carpeta la devuelve con sus `apps` y sin `target` / `args` / `process`; una carpeta anidada o sin ícono devuelve `invalid` con la entrada.
2. **Dock con carpetas (cerradas).**
   - Tipos del cliente, `AppDock.tsx` renderiza `kind: 'folder'` como botón carpeta con su ícono y tooltip.
   - Prueba manual: la carpeta aparece en su grupo; los demás programas siguen igual.
3. **Panel de la carpeta.**
   - `AppFolder.tsx`: abrir/cerrar (clic, Esc, clic fuera, lanzar, cambio de modo), `.is-open`, foco, estilos del panel, dock flotante fijo mientras está abierta.
   - Prueba manual: abrir "Desarrollo" muestra sus íconos encima; clic en uno lo abre y cierra el panel.
4. **Detección en el servidor.**
   - `server/runningApps.ts` (`tasklist`, nombres por entrada, resolución de `.lnk`, exclusión de `.browser-profile`, caché 2 s) y `GET /api/apps/running` (localhost only).
   - Prueba manual: con VS Code abierto, `curl http://localhost:4173/api/apps/running` incluye `"vscode"`; con solo el dashboard en Chrome, no incluye `"chrome"`.
5. **Indicador en el cliente.**
   - `useRunningApps.ts`, constantes, `.is-running` en programas y carpetas, consulta a los 2 s de lanzar.
   - Prueba manual: abrir Figma desde el dock → el punto aparece en ≤ 2–5 s en Figma y en su carpeta; cerrarlo → desaparece en ≤ 5 s.
6. **Ejemplo y documentación.** `launcher.config.example.json` y `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] Una config sin carpetas ni `process` (spec 18) sigue siendo válida y se ve igual que antes.
- [ ] Una carpeta con `icon: "folder"` y 4 programas aparece en el dock como un solo botón con el tooltip de su `name`.
- [ ] Clic en la carpeta muestra el panel glass encima del botón con sus 4 íconos en una fila, y el botón queda resaltado (`.is-open`).
- [ ] Una carpeta con 8 programas muestra 6 en la primera fila y 2 en la segunda.
- [ ] El panel se cierra con un segundo clic en la carpeta, con Esc, con un clic fuera del dock y al lanzar un programa del panel.
- [ ] Abrir una carpeta cierra la otra que estuviera abierta.
- [ ] Con teclado: Enter en la carpeta abre el panel con el foco en el primer programa; Esc lo cierra y el foco vuelve a la carpeta.
- [ ] Fuera de Home, con una carpeta abierta, el dock no se esconde al sacar el cursor; al cerrarla se esconde.
- [ ] Un programa de una carpeta se lanza, muestra `.is-pending` y su toast de error igual que uno del dock.
- [ ] Una carpeta dentro de otra, una carpeta sin `icon` ni `image`, una carpeta con `target` o con `apps: []` muestran "launcher.config.json is invalid" con el motivo.
- [ ] Un `id` de un programa de carpeta repetido en otro grupo deja la config `invalid`.
- [ ] `/api/apps/list` nunca incluye `target`, `args` ni `process`.
- [ ] Con VS Code abierto (target `C:\…\Code.exe`), su botón muestra el punto en su color; al cerrarlo, el punto desaparece en ≤ 5 s.
- [ ] Una entrada `.lnk` (Warp) muestra el punto con el programa abierto.
- [ ] WhatsApp (`target: "whatsapp:"`) solo muestra el punto si tiene `process`; sin `process` nunca lo muestra.
- [ ] Con solo el dashboard de `monitor.bat` abierto en Chrome, Chrome no muestra el punto; al abrir una ventana normal de Chrome, sí.
- [ ] La carpeta muestra el punto si al menos uno de sus programas está abierto.
- [ ] Clic en un programa abierto lo vuelve a lanzar (el indicador no cambia el comportamiento).
- [ ] Desde la LAN, `GET /api/apps/running` responde `403`, el dock no muestra puntos y las carpetas abren con sus programas deshabilitados.
- [ ] Con la pestaña oculta no hay peticiones a `/api/apps/running`.

## Decisiones tomadas y descartadas

- **Sí: carpeta = entrada con `apps` dentro de un grupo.** Encaja en el formato del spec 18 sin cambiar `version`.
- **No: carpetas anidadas.** Un nivel cubre el caso; anidar complica el panel y el foco.
- **Sí: ícono obligatorio en la carpeta.** No tiene `target` para el ícono de Windows.
- **No: mosaico automático 2×2.** Lindo, pero se puede sumar después.
- **Sí: abrir con clic.** Funciona igual con mouse, teclado y táctil. Elección del usuario.
- **No: abrir con hover.** Frágil con teclado y táctil.
- **Sí: lanzar cierra el panel.** Comportamiento de menú; abrir varios seguidos es raro.
- **Sí: punto debajo del ícono.** Estilo macOS, discreto. Elección del usuario.
- **No: barra estilo Windows 11 ni halo de fondo.** El halo ya se usa para la carpeta abierta.
- **Sí: el clic sigue lanzando.** Traer al frente choca con las restricciones de `SetForegroundWindow` desde un proceso en segundo plano; va en otro spec.
- **Sí: detección por nombre de proceso con `tasklist`.** Barato (~100 ms), sin PowerShell en cada consulta.
- **No: ruta completa con `Get-Process`.** ~0.5 s de PowerShell por consulta y los procesos elevados no exponen su ruta.
- **Sí: `process` opcional + derivación del `target`.** Cero config para `.exe` y `.lnk`; URLs, protocolos y comandos del `PATH` lo necesitan explícito.
- **Sí: ignorar el Chrome del dashboard.** Si no, Chrome aparece siempre abierto. La consulta de línea de comandos solo corre para PIDs nuevos de `chrome.exe` / `msedge.exe`.
- **Sí: endpoint aparte `/api/apps/running`.** `/list` se recarga solo con el foco; el estado cambia mucho más seguido.
- **Sí: cada 5 s visible + a los 2 s de lanzar + caché de 2 s.** Equilibrio entre inmediatez y procesos lanzados. Elección del usuario.
- **Sí: `/running` solo localhost.** Desde la Wi‑Fi no se debe ver qué programas usa el PC. Elección del usuario.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Accesos directos "anunciados" de Office (`Excel.lnk`) no tienen `TargetPath` | Sin indicador para ellos; se arregla con `"process": "EXCEL.EXE"`. Documentado en el ejemplo. |
| Dos programas distintos con el mismo nombre de imagen | Ambos se marcan abiertos. Aceptado: raro en un dock personal. |
| Apps que siguen corriendo en la bandeja (Discord, Docker) aparecen abiertas sin ventana | Aceptado: el proceso está vivo. |
| `.app-dock` tiene `backdrop-filter` y es raíz de backdrop: el blur del panel hijo no ve la página de atrás | Fondo del panel más opaco (`rgba(20, 20, 25, 0.85)`). Si no alcanza, el panel se renderiza fuera de `.app-dock` (hermano), posicionado con el rect del botón. |
| `Get-CimInstance` tarda ~0.5–1 s | Solo corre para PIDs de navegador sin clasificar; el resultado se cachea por PID. |
| Un `tasklist` lento solapa consultas | Caché de 2 s y una sola consulta en vuelo compartida por las peticiones. |

## Lo que **no** está en este spec

- Traer al frente la ventana de un programa abierto.
- Carpetas anidadas o con ícono automático.
- Abrir carpetas con hover.
- Flechas dentro del panel.
- Programas abiertos visibles desde la LAN.
- Detección por ruta completa.
- Editar carpetas desde la UI.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
