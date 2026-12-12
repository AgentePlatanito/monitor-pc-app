# 25 — Repo público: README interactivo, CLAUDE.md dividido y limpieza para publicar

**Estado:** Implementado
**Depende de:** SPEC 02, SPEC 08, SPEC 13, SPEC 15, SPEC 17, SPEC 18, SPEC 24
**Fecha:** 2026-12-12

**Objetivo:** Dejar el repo listo para hacerlo público con un README en español interactivo y guías de configuración por integración, un `CLAUDE.md` corto que deriva a guías temáticas leídas según haga falta, y sin datos personales ni valores fijos de esta PC.

## Por qué existe este spec

1. `CLAUDE.md` pesa unos 30 KB y se carga entero en cada sesión, aunque la tarea solo toque Notes o el App dock. `AGENTS.md` es una copia casi exacta, y mantener dos copias ya produjo desajustes.
2. El README describe 5 modos (hoy son 6 más Keys) y menciona `scripts/start-all.bat` / `stop-all.bat`, que ya no existen. Tampoco explica Notes (Notion), el App dock, los atajos ni `monitor.bat`, y no muestra cómo se ve la app. Quien clone el repo no puede ponerlo en marcha.
3. Hay datos personales y valores de esta PC versionados:
   - `.env.example`: la IP LAN propia, la ubicación propia (distrito y ciudad) y el `HardwareId` de la NIC propia.
   - `resources/data.json`: el nombre de equipo propio y los GUID de las NIC.
   - Specs 02 y 03: la misma IP, la misma ubicación y el mismo GUID de la NIC.
   - Mockups `resources/*.html`: el nombre del distrito propio como texto de ejemplo del clima.
   - `scripts/monitor.ps1`: la ruta fija de LibreHardwareMonitor en esta PC y la pantalla 3.
4. Faltan piezas básicas de un repo público: `LICENSE`, metadatos en `package.json` y un índice de `specs/`. Además, `specs/` tiene dos archivos con el número 16.

## Alcance

**Incluido:**

- **README.md (español), interactivo:**
  - Encabezado con captura principal (`docs/images/home.png`), una frase de qué es y badges de stack (React, Vite, TypeScript) y de licencia MIT.
  - Sección "Modos": un `<details>` por modo (Home, Tasks, Notes, System, Focus, Camera, Keys, App dock), cada uno con su captura de `docs/images/` y 2–4 líneas de qué hace.
  - Diagrama Mermaid de arquitectura: navegador → `vite preview` / `vite dev` con sus plugins (`calendarPlugin`, `notesPlugin`, `launcherPlugin`, `ptzPlugin`, proxy `/go2rtc`) → LibreHardwareMonitor, go2rtc, cámara ONVIF, Google APIs, Notion API, Open-Meteo. Debe marcar qué rutas son **solo localhost**.
  - Sección "Requisitos": Windows 10/11, Node.js en la versión mínima que pide Vite 8 (leída del `engines` de `node_modules/vite/package.json`), Chrome o Edge, y LibreHardwareMonitor con su web server activo.
  - Sección "Inicio rápido" en 5 pasos: clonar, `npm install --include=dev`, copiar `.env.example` a `.env`, `npm run dev`, abrir `http://localhost:5173`. Debe indicar que todo lo demás es opcional y que la app funciona sin ninguna integración.
  - Tabla "Integraciones": integración → qué habilita → qué necesitas → ¿opcional? → enlace a su guía en `docs/setup/`.
  - Un `<details>` por integración con un checklist corto (`- [ ]`) y el enlace a su guía completa.
  - Sección "Uso diario con `monitor.bat`" con los comandos `start | stop | restart | status | build`.
  - Sección "Atajos de teclado" (tabla resumida de `SHORTCUT_GROUPS` + `Alt+K` para la vista Keys).
  - Sección "Seguridad y privacidad": rutas solo localhost, POST same-origin, sin control de acceso a la cámara en la LAN, no exponer el puerto fuera de la red, y qué archivos locales guardan secretos (`.env`, `.calendar-token`, `launcher.config.json`).
  - Sección "Estructura del repo" (árbol de carpetas de primer nivel con una línea cada una).
  - Sección "Desarrollo con specs": qué es `specs/`, enlace a `specs/README.md`, los skills `/spec` y `/spec-impl` en `.claude/skills/`, y los comandos `npm run build` / `npm run lint`.
  - Sección "Licencia".
- **Guías de configuración en `docs/setup/` (español):**
  - `sensores.md`: activar el web server de LibreHardwareMonitor (puerto 8085), `VITE_SENSOR_API_URL`, cómo encontrar el `HardwareId` de la NIC en `data.json` para `VITE_NETWORK_NIC_ID` (codificado `%7B…%7D`), y qué muestra la app sin LHM ("Disconnected").
  - `clima.md`: `VITE_WEATHER_LAT`, `VITE_WEATHER_LON` y `VITE_WEATHER_LOCATION_NAME` (Open-Meteo, sin API key).
  - `camara.md`: se mueve la sección actual del README (go2rtc, ffmpeg, `.env`, requisitos EZVIZ, firewall, PTZ/ONVIF, zoom digital, atajos). Se reemplaza la mención a `start-all.bat` / `stop-all.bat` por `monitor.bat`.
  - `google.md`: se mueve la sección actual del README (Google Cloud, scopes, redirect URIs, `.env`, uso, nombres de las 3 listas de Tasks).
  - `notion.md`: crear la integración interna, compartir la base con ella, `NOTION_TOKEN` / `NOTION_DATABASE_ID`, y las 5 propiedades canónicas (`Title`, `Content`, `Label`, `Fixed`, `Archived`) con su tipo. Debe aclarar que los nombres no distinguen mayúsculas y que solo se pueden poner etiquetas que ya existen en Notion.
  - `app-dock.md`: `launcher.config.json` a partir de `launcher.config.example.json`, campos (`id`, `name`, `target`, `args`, `icon`, `image`, `color`, `process`), carpetas, ícono automático de Windows, indicador de abierto y cuándo hace falta `process`. Enlaza a `public/app-icons/README.md`.
  - `monitor-bat.md`: qué arranca y detiene, la tarea programada `MonitorPC-LibreHardwareMonitor` (un solo aviso UAC), el perfil `.browser-profile/`, las nuevas variables `MONITOR_LHM_EXE` / `MONITOR_BROWSER_SCREEN`, y cómo ver el estado.
- **Capturas en `docs/images/`:**
  - Nombres fijos: `home.png`, `tasks.png`, `notes.png`, `system.png`, `focus.png`, `camera.png`, `keys.png` y `app-dock.png`.
  - `docs/images/README.md` lista cada captura con el modo, la resolución sugerida (la ventana del dashboard a 1920×1080 o más) y un aviso: revisar que no se vean eventos, tareas, notas o la cámara con datos privados.
  - Las capturas las toma el usuario. El implementador deja los enlaces del README apuntando a esos nombres.
- **`CLAUDE.md` dividido (español):**
  - `CLAUDE.md` queda como núcleo de ≤ 8 KB:
    - Proyecto, comandos y "no hay test runner".
    - Arquitectura general: build, entry point, `AppView` / `data-mode`, montaje solo del modo activo, CSS plano y glass, SVG propio para gauges, Phosphor y forma del árbol de `data.json`.
    - Reglas transversales: rutas localhost + `isSameOriginPost`, variables sin `VITE_` solo en servidor, sin UI optimista en Google, añadir atajos a `SHORTCUT_GROUPS`, scrollbars y foco solo en `index.css`.
    - Una tabla **"Lee esto cuando toques…"** que enlaza cada guía de `docs/architecture/`.
    - La regla de mantenimiento: un cambio en un área actualiza su guía temática, no el núcleo, salvo que cambie algo transversal.
  - El núcleo **no** usa imports `@…`. Las guías se abren con la herramienta de lectura solo cuando la tarea las necesita.
  - Guías en `docs/architecture/` (traducidas al español sin perder detalle, a partir del `CLAUDE.md` actual):
    - `navegacion-y-atajos.md`: `SideDock`, bloqueo con panel abierto, `useGlobalShortcuts`, vista Keys.
    - `layout-y-estilos.md`: grid de 20 columnas por modo, breakpoints, skeletons (spec 23), foco y scrollbars.
    - `sistema-y-reloj.md`: sensores, polling, `RefreshRateControl`, `ClockCard` + `WeatherInline`.
    - `calendario.md`: Calendar, OAuth, `.calendar-token`, colores, caché por semana.
    - `tareas.md`: Google Tasks, rutas `/api/tasks/*`, orden, paneles, drag & drop.
    - `notas.md`: Notion, propiedades, Markdown, editor Tiptap, orden por pestaña.
    - `app-dock.md`: launcher, config, carpetas, íconos, indicador de abierto.
    - `camara.md`: go2rtc, WebRTC, PTZ/ONVIF, zoom digital, estados `connecting` / `offline`.
    - `pomodoro.md`: estado, restauración de sesión, sonidos y notificaciones.
  - Las guías `camara.md` y `pomodoro.md` se escriben a partir del código actual y de los specs 05–10, porque el `CLAUDE.md` actual casi no cubre esas áreas.
  - Ningún dato del `CLAUDE.md` actual se pierde: cada párrafo termina en el núcleo o en una guía.
- **Eliminar duplicados de agentes:** borrar `AGENTS.md` y la carpeta `.agents/`. `CLAUDE.md` es la única fuente. `skills-lock.json` se mantiene porque describe el origen de los skills de `.claude/skills/`.
- **`scripts/monitor.ps1` configurable desde `.env`:**
  - Lee `.env` de la raíz (líneas `CLAVE=valor`, ignora comentarios y vacías, sin expandir variables) y toma `MONITOR_LHM_EXE` y `MONITOR_BROWSER_SCREEN`.
  - Sin `MONITOR_LHM_EXE`, o si la ruta no existe: avisa ("LibreHardwareMonitor no configurado: define MONITOR_LHM_EXE en .env"), salta LHM y sigue con el resto. `status` muestra LHM como "no configurado".
  - Si la tarea `MonitorPC-LibreHardwareMonitor` ya existe con otro ejecutable, se vuelve a registrar con la ruta nueva (un aviso UAC).
  - Sin `MONITOR_BROWSER_SCREEN`, o con un valor no numérico: usa la pantalla principal.
  - Se quitan las rutas y la pantalla fijas del script.
- **Anonimizar datos versionados:**
  - `.env.example` con placeholders:
    - `VITE_SENSOR_API_URL=http://localhost:8085/data.json`
    - NIC `VITE_NETWORK_NIC_ID=/nic/%7BTU-GUID-DE-RED%7D`
    - Coordenadas y nombre genéricos con comentario de cómo obtenerlos.
    - Cámara `CAMERA_IP=192.168.1.50` de ejemplo.
    - Las nuevas `MONITOR_LHM_EXE` / `MONITOR_BROWSER_SCREEN` comentadas.
    - Comentarios en español y agrupados por integración, con enlace a la guía de cada una.
  - `resources/data.json`: el nombre de equipo propio → `MY-PC`, más cualquier otro identificador personal que aparezca al revisarlo (número de serie, nombre de usuario). Al revisarlo aparecieron los 8 GUID de NIC (→ `00000000-0000-0000-0000-00000000000N`) y el nombre del proveedor de VPN en un adaptador (→ "OpenVPN Data Channel Offload").
  - Specs 02 y 03: la IP propia → `192.168.1.100`, la ubicación propia → `Mi ciudad` y el GUID de la NIC propia → `TU-GUID-DE-RED`. No se cambia nada más de esos specs.
  - Mockups `resources/*.html`: el nombre del distrito propio → `Mi ciudad`, solo en ese texto.
- **Limpieza para publicar:**
  - `LICENSE` MIT con `Copyright (c) 2026 Edwin Cajan`.
  - `package.json`: quitar `"private": true` y añadir `description`, `repository` (`https://github.com/AgentePlatanito/monitor-pc-app`), `license: "MIT"`, `keywords` y `engines.node` (la misma versión mínima del README).
  - `specs/16-task-forms-and-repeat.md` se borra: `Repeat` nunca se implementó y `16-task-forms.md` es el spec vigente.
  - `specs/README.md` (español): qué es el método spec-driven, estados usados y una tabla índice de los 25 specs (número, título, estado, enlace).
  - El spec 24 menciona "SPEC 25" para el pulido de System. Esa referencia pasa a "un spec futuro", porque este spec ocupa el número 25.
  - `public/app-icons/README.md` se traduce al español y se arreglan los caracteres rotos (`â€¦`, `Ã—`).

**Fuera de alcance (para specs futuros):**

- Versión en inglés del README o de las guías.
- GIF animados o video de demo (solo PNG estáticos).
- Reescribir el historial de git.
- Soporte para Linux o macOS, Docker o instalador.
- Asistente de configuración interactivo (CLI o página de setup).
- CI (GitHub Actions), plantillas de issues/PR, `CONTRIBUTING.md` y `CODE_OF_CONDUCT.md`.
- Cambios de comportamiento en la app (`src/`, `server/`). El único código que cambia es `scripts/monitor.ps1`.
- El pulido de métricas de System anunciado en el spec 24.
- Tests automatizados.

## Modelo de datos

No hay persistencia nueva ni cambios en rutas HTTP. Se agregan dos variables opcionales a `.env`, leídas solo por `scripts/monitor.ps1`:

```env
# Ruta completa a LibreHardwareMonitor.exe. Sin ella, monitor.bat no lanza LHM.
MONITOR_LHM_EXE=C:\Programas\LibreHardwareMonitor\LibreHardwareMonitor.exe
# Número de pantalla de Windows (\\.\DISPLAYn) para el dashboard. Sin ella: principal.
MONITOR_BROWSER_SCREEN=1
```

Convenciones:

- Las variables `MONITOR_*` no llevan `VITE_` y no entran en el bundle.
- `monitor.ps1` ya cuenta `.env` como entrada del build, así que cambiar estas variables dispara un rebuild innecesario pero inofensivo. Se acepta.

Estructura de documentación resultante:

```text
README.md                    # público, español, interactivo
LICENSE                      # MIT
CLAUDE.md                    # núcleo ≤ 8 KB + tabla "Lee esto cuando toques…"
docs/
  architecture/              # guías para el agente y para quien contribuye
    navegacion-y-atajos.md  layout-y-estilos.md  sistema-y-reloj.md
    calendario.md  tareas.md  notas.md  app-dock.md  camara.md  pomodoro.md
  setup/                     # guías de configuración para quien instala
    sensores.md  clima.md  camara.md  google.md  notion.md  app-dock.md  monitor-bat.md
  images/                    # capturas (las toma el usuario) + README.md
specs/README.md              # índice de specs
```

## Archivos

- **Nuevos:**
  - `LICENSE` y `specs/README.md`.
  - `docs/images/README.md`.
  - Los 9 archivos de `docs/architecture/` y los 7 de `docs/setup/`.
- **Modificados:**
  - `README.md` (reescrito) y `CLAUDE.md` (reducido a núcleo).
  - `.env.example`, `package.json` (y `package-lock.json`, solo `license` y `engines`) y `scripts/monitor.ps1`.
  - `resources/data.json` y los 7 mockups `resources/*.html` que nombran el distrito propio (solo ese texto).
  - `specs/02-live-sensor-api-integration.md`, `specs/03-ultrawide-layout-clock-weather-network.md` y `specs/24-panel-draft-safety-notion-schema-lint.md` (solo la referencia a SPEC 25).
  - `public/app-icons/README.md`.
- **Eliminados:** `AGENTS.md`, `.agents/` (completa) y `specs/16-task-forms-and-repeat.md`.
- **Sin cambios:** `src/`, `server/`, `.claude/skills/`, `skills-lock.json`, `specs/.spec-config.yml`, `.gitignore`, `scripts/monitor.bat` y el resto de `resources/`.

## Plan de implementación

1. **Guías de arquitectura.** Crear `docs/architecture/*.md` traduciendo y repartiendo cada bloque del `CLAUDE.md` actual, y escribir `camara.md` y `pomodoro.md` a partir del código y de los specs 05–10. Prueba manual: cada párrafo del `CLAUDE.md` actual tiene un lugar en alguna guía.
2. **Núcleo de `CLAUDE.md` y borrado de duplicados.** Reescribir `CLAUDE.md` como núcleo (≤ 8 KB) con la tabla "Lee esto cuando toques…". Borrar `AGENTS.md` y `.agents/`. Prueba manual: todos los enlaces de la tabla abren un archivo existente.
3. **`monitor.ps1` configurable.** Leer `.env`, usar `MONITOR_LHM_EXE` / `MONITOR_BROWSER_SCREEN` con los valores por defecto descritos y volver a registrar la tarea si cambió el ejecutable. Prueba manual: `scripts\monitor.bat status` y `start` funcionan en esta PC con las variables puestas en `.env`. Sin `MONITOR_LHM_EXE` avisan y siguen.
4. **Anonimización.** Actualizar `.env.example` (placeholders + variables `MONITOR_*`), `resources/data.json` y los specs 02/03. Prueba manual: grep sin resultados de la IP LAN propia, la ubicación propia, el nombre de equipo propio, la ruta fija de LHM ni el GUID de la NIC propia en los archivos versionados (los valores están en el `.env` local y en el historial de git, no en este spec).
5. **Guías de configuración.** Crear `docs/setup/*.md`, moviendo las secciones de cámara y Google del README actual y escribiendo las de sensores, clima, Notion, App dock y `monitor.bat`. Traducir y arreglar `public/app-icons/README.md`.
6. **README interactivo.** Reescribir `README.md` con todas las secciones del alcance, incluidos el diagrama Mermaid, los `<details>` por modo e integración y la tabla de integraciones. Crear `docs/images/README.md`.
7. **Limpieza para publicar.** Añadir `LICENSE`, ajustar `package.json`, borrar `specs/16-task-forms-and-repeat.md`, crear `specs/README.md` y cambiar la referencia a SPEC 25 en el spec 24.

## Criterios de aceptación

- [ ] `AGENTS.md` y `.agents/` no existen; `CLAUDE.md` pesa ≤ 8 KB y no contiene imports `@`.
- [ ] La tabla "Lee esto cuando toques…" de `CLAUDE.md` enlaza las 9 guías de `docs/architecture/` y todos los enlaces resuelven.
- [ ] Cada tema del `CLAUDE.md` anterior (navegación, atajos, layout, skeletons, Calendar, Tasks, Notes, App dock) aparece en alguna guía de `docs/architecture/` con el mismo nivel de detalle.
- [ ] El README está en español y contiene: captura principal, badges, 8 `<details>` de modos, diagrama Mermaid que renderiza en GitHub, requisitos, inicio rápido en 5 pasos, tabla de integraciones, un `<details>` por integración, `monitor.bat`, atajos, seguridad, estructura, specs y licencia.
- [ ] El README no menciona `start-all.bat` ni `stop-all.bat`, y todos sus enlaces relativos apuntan a archivos existentes, salvo las capturas de `docs/images/` que aún no se tomaron.
- [ ] Existen los 7 archivos de `docs/setup/` y cada integración de la tabla del README enlaza al suyo.
- [ ] Un grep en los archivos versionados (incluido este spec) no encuentra la IP LAN propia, la ubicación propia, el nombre de equipo propio, la ruta fija de LHM, el GUID de la NIC propia ni el proveedor de VPN.
- [ ] Con `MONITOR_LHM_EXE` y `MONITOR_BROWSER_SCREEN=3` en `.env`, `scripts\monitor.bat start` se comporta igual que antes en esta PC.
- [ ] Sin `MONITOR_LHM_EXE`, `scripts\monitor.bat start` avisa que LHM no está configurado, arranca go2rtc, la preview y el navegador, y `status` muestra LHM como "no configurado".
- [ ] Sin `MONITOR_BROWSER_SCREEN`, el dashboard se abre en la pantalla principal.
- [ ] Existe `LICENSE` (MIT). `package.json` no tiene `"private"` y tiene `description`, `repository`, `license`, `keywords` y `engines.node`.
- [ ] `specs/16-task-forms-and-repeat.md` no existe y `specs/README.md` lista los 25 specs con su estado.
- [ ] `npm run build` y `npm run lint` pasan sin errores ni warnings.
- [ ] `git diff --stat main` no muestra cambios en `src/` ni en `server/`.

## Decisiones tomadas y descartadas

- **Sí: mantener `specs/` y `resources/` en el repo público.** Elección del usuario. Muestran el método spec-driven y las decisiones del proyecto, y `data.json` sirve de ejemplo del formato de LHM. Solo se anonimizan.
- **No: quitar los specs del repo.** Se pierde la parte más valiosa para quien quiera entender o continuar el proyecto, y seguirían en el historial.
- **Sí: borrar `AGENTS.md` y `.agents/`.** Elección del usuario. `CLAUDE.md` es la única fuente y se acaban las copias desincronizadas.
- **Sí: núcleo corto + guías en `docs/architecture/` que se leen bajo demanda.** Así el contexto de cada sesión solo carga lo transversal.
- **No: imports `@` en `CLAUDE.md`.** Claude Code los carga siempre, así que no ahorran contexto.
- **Sí: todo en español** (README, guías de setup y de arquitectura, núcleo de `CLAUDE.md`). Elección del usuario. Hay un solo idioma que mantener.
- **No: README bilingüe.** Duplica el mantenimiento. Queda para otro spec si llega.
- **Sí: "interactivo" = capturas por modo + `<details>` plegables + diagrama Mermaid.** Elección del usuario. GitHub renderiza las tres cosas sin herramientas extra.
- **No: badges dinámicos ni tabla de features aparte.** No fueron elegidos. Solo se ponen los badges estáticos de stack y licencia.
- **Sí: las capturas las toma el usuario.** Muestran datos reales (calendario, tareas, notas, cámara), y solo el usuario sabe qué puede publicar.
- **Sí: `monitor.ps1` lee `MONITOR_LHM_EXE` y `MONITOR_BROWSER_SCREEN` de `.env`.** Elección del usuario. Es el único cambio de código, y sin él el script no sirve en otra PC.
- **No: solo documentar "edita estas líneas".** Obliga a cada persona a modificar código versionado y a generar conflictos al actualizar.
- **Sí: LICENSE MIT y `package.json` sin `private`.** Elección del usuario. Ver el riesgo de publicación accidental en npm.
- **Sí: borrar `specs/16-task-forms-and-repeat.md`.** `Repeat` no existe en `src/`, así que ese spec dice "Hecho" sin estarlo. Queda en el historial.
- **Sí: mantener `skills-lock.json`.** Describe el origen (`Klerith/fernando-skills`) de los skills que siguen en `.claude/skills/`.
- **No: reescribir el historial de git.** Se verificó que `.env`, `.calendar-token` y `launcher.config.json` nunca se commitearon. La IP LAN y la ciudad en commits viejos son de bajo riesgo.
- **Sí: anonimizar también los mockups `resources/*.html` (solo el texto de la ubicación).** Decidido al implementar: el alcance decía que no cambiaban, pero el criterio del grep lo exigía. Se cambia solo ese texto visible.
- **Sí: quitar el GUID de la NIC de los specs 02 y 03.** Decidido al implementar: el alcance solo nombraba la IP y la ubicación, pero el criterio del grep incluía el GUID.
- **Sí: anonimizar todos los GUID de NIC y el proveedor de VPN de `data.json`.** Decidido al implementar: entran en "cualquier otro identificador personal".
- **Sí: este spec no cita los valores personales.** Decidido al implementar: describirlos en lugar de copiarlos evita que el propio spec los publique y que falle su criterio del grep.
- **Sí: este spec toma el número 25.** Es el siguiente número libre. El pulido de System que el spec 24 había llamado "SPEC 25" usará el siguiente número cuando se escriba.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Sin `"private": true`, un `npm publish` accidental sube el paquete | No hay script de publish. El README no lo menciona. Si el usuario lo prefiere, puede volver a poner `private` sin afectar nada más. |
| Los skills de `.claude/skills/` vienen de `Klerith/fernando-skills` y su licencia puede no permitir redistribuirlos | Antes de hacer público el repo, revisar la licencia de ese repo. Si no lo permite, quitar `.claude/skills/` y enlazar al origen desde `specs/README.md`. |
| `public/sounds/*.mp3` y los logos de `public/app-icons/` (ChatGPT, Claude) tienen una licencia desconocida | El implementador lista su origen en `public/app-icons/README.md` y en el README. Si no se conoce, el usuario decide si los quita antes de publicar. |
| Al traducir y repartir `CLAUDE.md` se pierde un detalle que el agente necesitaba | El paso 1 exige ubicar cada párrafo del archivo anterior, y un criterio de aceptación lo verifica por tema. |
| Las capturas muestran datos privados (eventos, tareas, notas, cámara) | `docs/images/README.md` avisa qué revisar. El usuario las toma y decide qué publicar. |
| Cambiar `MONITOR_LHM_EXE` deja la tarea programada con el ejecutable viejo | `monitor.ps1` compara la acción de la tarea con la ruta configurada y la vuelve a registrar si difiere. |
| Los enlaces a capturas quedan rotos hasta que el usuario las tome | Está aceptado y documentado en los criterios. `docs/images/README.md` lista exactamente qué falta. |

## Lo que **no** está en este spec

- README o guías en inglés.
- GIF o video de demo.
- Reescritura del historial de git.
- Linux, macOS, Docker o instalador.
- Asistente de configuración interactivo.
- CI, plantillas de issues/PR, `CONTRIBUTING.md` y `CODE_OF_CONDUCT.md`.
- Cambios en `src/` o `server/`.
- Pulido de métricas de System.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
