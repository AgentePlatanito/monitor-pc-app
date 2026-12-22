# CLAUDE.md

Guía para Claude Code (claude.ai/code) en este repositorio. Es el núcleo: solo lo transversal. El detalle de cada área está en `docs/architecture/`; lee la guía que corresponda **solo cuando la tarea la necesite** (ver la tabla del final).

## Proyecto

Liquid Glass System Monitor: un dashboard React + Vite para Windows que muestra sensores del PC (CPU/GPU, temperaturas, RAM, almacenamiento, potencia, ventiladores, red) con estética glassmorphism ("Liquid Glass"), más Google Calendar, Google Tasks, notas de Notion, Pomodoro, una cámara de seguridad y un lanzador de programas. La referencia de diseño es `resources/liquid_glass_calendar.html` (mockup estático: side dock + modos); el App dock usa `resources/liquid_glass_dock.html`. El README y las guías de instalación (`docs/setup/`) son para quien clona el repo.

## Comandos

- `npm run dev`: servidor de desarrollo de Vite (5173).
- `npm run build`: chequeo de tipos (`tsc -b`) y build de producción.
- `npm run lint`: ESLint sobre el proyecto.
- `npm run preview`: preview del build (4173).
- `npm run camera`: arranca go2rtc (`scripts/start-go2rtc.mjs`).
- `scripts\monitor.bat [start|stop|restart|status|build]` (sin argumento → menú): levanta todo en segundo plano: LibreHardwareMonitor elevado vía la tarea programada `MonitorPC-LibreHardwareMonitor`, go2rtc y `vite preview` en 4173, y abre el dashboard en una ventana `--app` de Chrome/Edge con el perfil propio `.browser-profile/`. Solo hace `vite build` (sin `tsc`) si las entradas son más nuevas que `dist/.build-stamp`. Detalle completo en `docs/setup/monitor-bat.md`.

No hay test runner configurado.

## Arquitectura general

- **Build:** Vite + `@vitejs/plugin-react`. TypeScript con project references: `tsconfig.app.json` (app) y `tsconfig.node.json` (config de Vite). `vite.config.ts` monta los plugins de servidor (`ptzPlugin`, `calendarPlugin`, `notesPlugin`, `launcherPlugin`) en dev y en preview, y el proxy `/go2rtc/api/webrtc`.
- **Entry point:** `src/main.tsx` monta `src/App.tsx` en `index.html`.
- **Modos:** `AppView` en `App.tsx` (`'home' | 'tasks' | 'notes' | 'system' | 'pomodoro' | 'camera' | 'shortcuts'`). `.dashboard` lleva `data-mode` con el mismo valor y la ubicación de los módulos se escribe por modo con selectores `[data-mode]`. App **solo monta los módulos del modo activo** (el polling de sensores solo corre en System; la cámara solo conecta en Camera).
- **Estilos:** CSS plano (`src/App.css`, `src/index.css`), sin framework; el glass usa `backdrop-filter`.
- **Gráficos:** gauges y donuts en SVG inline hecho a mano, sin librería de gráficos. Sigue la estructura SVG del mockup.
- **Íconos:** Phosphor Icons (`@phosphor-icons/react`).
- **Datos de sensores:** `resources/data.json` es una respuesta de ejemplo del web server de LibreHardwareMonitor: un árbol recursivo de nodos (`Text`, `Min`, `Value`, `Max`, `SensorId` / `HardwareId`, `Type`, `Children`). Toda lógica de datos recorre `Children` y busca por `SensorId` / `Type`; nunca esperes un objeto plano de métricas.

## Reglas transversales

- **Solo localhost:** el servidor (dev, preview y go2rtc) escucha solo en `127.0.0.1`. `server/localhostOnlyPlugin.ts` va primero en `plugins` y cubre toda petición, estáticos y proxy `/go2rtc` incluidos: 403 si el peer no es loopback o el `Host` no es `localhost`, y `308` de `127.0.0.1` a `localhost`. Además, cada ruta (Calendar, Tasks, Notes, PTZ, la lista, íconos, lanzamiento y estado de apps) exige `isLocalRequest` (`server/localRequest.ts`: peer loopback y `Host` `localhost`) como defensa en profundidad.
- **POST same-origin:** todo POST con efectos (sign out de Calendar, Tasks, Notes, launcher, PTZ) exige `isSameOriginPost` (mismo archivo): `Content-Type: application/json` cuando hay cuerpo y `Sec-Fetch-Site` / `Origin` del mismo host. Una página de otro sitio abierta en el navegador del PC también pasa `isLocalRequest`.
- **Secretos solo en el servidor:** las variables sin `VITE_` (`CAMERA_*`, `GOOGLE_*`, `CALENDAR_TOKEN_SECRET`, `NOTION_*`, `MONITOR_*`) se leen en Node (`loadEnv` en `vite.config.ts`, scripts) y nunca entran en el bundle. Solo `VITE_*` llega al cliente.
- **Sin UI optimista con Google:** las mutaciones de Tasks esperan la respuesta de Google, corren de a una y luego recargan. Notes también espera a Notion y reemplaza la nota con su respuesta.
- **Atajos:** todo atajo nuevo se añade a `SHORTCUT_GROUPS` (`src/constants/shortcuts.ts`), que alimenta la vista Keys.
- **Scrollbars y foco:** solo en `index.css` (globales). No añadas reglas de scrollbar ni anillos de foco por componente.
- **Paneles:** un `.task-edit-panel` abierto bloquea el dock y los atajos de navegación para no perder borradores (`src/hooks/usePanelDismiss.ts`).
- **Carga:** las primeras cargas muestran skeletons con la forma de la card, nunca un texto de carga (`src/components/LoadingSkeletons.tsx`).
- **Archivos locales con secretos (ignorados por git):** `.env`, `.calendar-token`, `launcher.config.json`. Nunca los commitees.

## Lee esto cuando toques…

| Si la tarea toca… | Lee |
| --- | --- |
| Side dock, `AppView`, `useGlobalShortcuts`, vista Keys | [docs/architecture/navegacion-y-atajos.md](docs/architecture/navegacion-y-atajos.md) |
| Grid por modo, breakpoints, CSS, skeletons, foco, scrollbars | [docs/architecture/layout-y-estilos.md](docs/architecture/layout-y-estilos.md) |
| Sensores, System, polling, `RefreshRateControl`, Clock, clima | [docs/architecture/sistema-y-reloj.md](docs/architecture/sistema-y-reloj.md) |
| Calendar, OAuth de Google, `.calendar-token`, colores | [docs/architecture/calendario.md](docs/architecture/calendario.md) |
| Google Tasks, `/api/tasks/*`, paneles de tareas, drag & drop | [docs/architecture/tareas.md](docs/architecture/tareas.md) |
| Notes, Notion, Markdown, editor Tiptap, orden de notas | [docs/architecture/notas.md](docs/architecture/notas.md) |
| App dock, `launcher.config.json`, carpetas, íconos, indicador de abierto | [docs/architecture/app-dock.md](docs/architecture/app-dock.md) |
| Camera, go2rtc, WebRTC, PTZ/ONVIF, zoom digital | [docs/architecture/camara.md](docs/architecture/camara.md) |
| Pomodoro, sesión restaurada, sonidos, notificaciones | [docs/architecture/pomodoro.md](docs/architecture/pomodoro.md) |

## Mantenimiento de esta documentación

- Un cambio en un área actualiza **su guía** en `docs/architecture/`, no este núcleo, salvo que cambie algo transversal (comandos, reglas de arriba, la lista de modos o de guías).
- Un cambio que afecte a quien instala (variables de `.env`, pasos de configuración) actualiza también su guía en `docs/setup/` y, si hace falta, el README.
- Este archivo no usa imports `@…`: las guías se abren con la herramienta de lectura solo cuando la tarea las necesita. Mantenlo en ≤ 8 KB.
