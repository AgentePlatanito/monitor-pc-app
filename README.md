# 🖥️ Liquid Glass System Monitor

<p align="center">
  <img src="docs/images/home.png" alt="Vista Home del dashboard: reloj con clima y calendario de la semana" width="100%">
</p>

<p align="center">
  Un dashboard para Windows con estética <b>Liquid Glass</b> que reúne los sensores del PC, tu calendario, tareas y notas, un Pomodoro, una cámara de seguridad y un lanzador de programas en una sola pantalla.
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white">
  <img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white">
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-green"></a>
</p>

Pensado para una pantalla secundaria siempre encendida (ideal ultrawide, desde 1400px de ancho), funciona también en pantallas pequeñas y desde el móvil en la red local. Todo es opcional: la app arranca sin ninguna integración configurada.

## Índice

- [Modos](#-modos)
- [Arquitectura](#-arquitectura)
- [Requisitos](#-requisitos)
- [Inicio rápido](#-inicio-rápido)
- [Integraciones](#-integraciones)
- [Uso diario con `monitor.bat`](#-uso-diario-con-monitorbat)
- [Atajos de teclado](#-atajos-de-teclado)
- [Seguridad y privacidad](#-seguridad-y-privacidad)
- [Estructura del repo](#-estructura-del-repo)
- [Desarrollo con specs](#-desarrollo-con-specs)
- [Licencia](#-licencia)

## 🧭 Modos

Un dock lateral (abajo en pantallas de menos de 640px) cambia entre modos; el reloj con el clima acompaña a todos. Haz clic en cada uno para ver la captura.

<details>
<summary><b>🏠 Home</b> — reloj grande y Google Calendar</summary>

<br>
<img src="docs/images/home.png" alt="Modo Home" width="100%">

Reloj con clima completo (humedad, viento, lluvia, sensación térmica) y tu Google Calendar en vista **Day** o **Week**: eventos de todo el día, solapados lado a lado, línea de hora actual y un popover con los detalles (ubicación, Meet, descripción). Navega días o semanas con `‹ Today ›`.
</details>

<details>
<summary><b>✅ Tasks</b> — Google Tasks en tres columnas</summary>

<br>
<img src="docs/images/tasks.png" alt="Modo Tasks" width="100%">

Tus listas **"Debo 🔴"**, **"Debería 🟡"** y **"Podría 🟢"** como columnas, agrupadas en Today / Tomorrow / Later. Crea, edita (título, notas, fecha, subtareas), completa, borra y arrastra tareas entre listas. Cada cambio espera la respuesta de Google.
</details>

<details>
<summary><b>📝 Notes</b> — notas de Notion en mosaico</summary>

<br>
<img src="docs/images/notes.png" alt="Modo Notes" width="100%">

Notas de una base de datos de Notion en un mosaico al estilo Google Keep: fijadas, etiquetas con colores, búsqueda, archivadas y orden manual arrastrando. El editor tiene formato (negrita, títulos, listas, checklists) que se guarda como Markdown al cerrar el panel.
</details>

<details>
<summary><b>📊 System</b> — sensores del PC</summary>

<br>
<img src="docs/images/system.png" alt="Modo System" width="100%">

CPU y GPU con velocímetros, RAM en anillo, almacenamiento, potencia, ventiladores y red, leídos de LibreHardwareMonitor. Gráficos SVG hechos a mano, sin librerías. El reloj incluye el selector de frecuencia de refresco y el aviso "Disconnected".
</details>

<details>
<summary><b>🍅 Focus</b> — temporizador Pomodoro</summary>

<br>
<img src="docs/images/focus.png" alt="Modo Focus" width="100%">

Pomodoro con focus, descanso y repeticiones configurables, sonidos y notificaciones de escritorio. Sigue corriendo en otras vistas (el dock muestra el tiempo restante) y sobrevive a recargar o cerrar el navegador.
</details>

<details>
<summary><b>📹 Camera</b> — cámara de seguridad en vivo</summary>

<br>
<img src="docs/images/camera.png" alt="Modo Camera" width="100%">

Video en vivo de una cámara EZVIZ por WebRTC (vía go2rtc), con audio, control PTZ por ONVIF (mantener para girar, Auto Center) y zoom digital de 1x a 4x. Se controla también con el teclado.
</details>

<details>
<summary><b>⌨️ Keys</b> — leyenda de atajos</summary>

<br>
<img src="docs/images/keys.png" alt="Vista Keys" width="100%">

Una vista oculta que solo se abre con `Alt+K` y lista todos los atajos de teclado agrupados. `Alt+K` otra vez vuelve a donde estabas.
</details>

<details>
<summary><b>🚀 App dock</b> — lanzador de programas</summary>

<br>
<img src="docs/images/app-dock.png" alt="App dock" width="100%">

Una barra de programas de tu PC que se abren con un clic, con carpetas, el ícono propio de cada programa y un punto debajo de los que ya están abiertos. En Home ocupa la fila inferior; en los demás modos aparece al acercar el mouse al borde de abajo. Solo desde 1400px de ancho.
</details>

## 🧱 Arquitectura

No hay un backend aparte: los plugins de Vite (`server/`) corren dentro de `vite dev` o `vite preview` y guardan los secretos en Node. El navegador nunca ve tokens ni contraseñas.

```mermaid
flowchart LR
  subgraph PC["PC con Windows"]
    B["Navegador<br/>Chrome / Edge"]
    subgraph V["vite preview :4173 / vite dev :5173"]
      APP["App React"]
      CAL["calendarPlugin<br/>/api/calendar/* y /api/tasks/*<br/>🔒 solo localhost"]
      NOTES["notesPlugin<br/>/api/notes/*<br/>🔒 solo localhost"]
      LAUNCH["launcherPlugin<br/>/api/apps/launch y /running 🔒 solo localhost<br/>/api/apps/list y /icon: LAN"]
      PTZ["ptzPlugin<br/>/api/ptz/*<br/>LAN, solo same-origin"]
      PROXY["proxy /go2rtc/api/webrtc"]
    end
    LHM["LibreHardwareMonitor<br/>:8085/data.json"]
    G2R["go2rtc<br/>API 127.0.0.1:1984<br/>WebRTC :8555"]
    PROGS["Programas de Windows"]
  end
  CAM["Cámara EZVIZ<br/>RTSP :554 · ONVIF :80"]
  GAPI["Google Calendar API<br/>Google Tasks API"]
  NAPI["Notion API"]
  OM["Open-Meteo"]

  B --> APP
  B -- "sensores" --> LHM
  B -- "clima" --> OM
  B --> CAL
  B --> NOTES
  B --> LAUNCH
  B --> PTZ
  B -- "SDP" --> PROXY
  CAL --> GAPI
  NOTES --> NAPI
  LAUNCH --> PROGS
  PTZ -- "SOAP" --> CAM
  PROXY --> G2R
  G2R -- "RTSP" --> CAM
  G2R -. "video WebRTC" .-> B
```

🔒 **Solo localhost** = responde únicamente a un navegador abierto en la misma PC con `http://localhost` (la excepción es `/api/calendar/status`). Desde otro dispositivo de la red esas cards muestran "only available on the PC".

## 📋 Requisitos

- **Windows 10 u 11** (el lanzador, los íconos de programas y `monitor.bat` dependen de Windows).
- **Node.js `^20.19.0 || >=22.12.0`** (lo que pide Vite 8).
- **Google Chrome o Microsoft Edge.**
- **[LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)** con su web server activo, para la vista System (opcional para todo lo demás).

## ⚡ Inicio rápido

1. **Clona el repositorio:**

   ```bash
   git clone https://github.com/AgentePlatanito/monitor-pc-app.git
   cd monitor-pc-app
   ```

2. **Instala las dependencias** (`--include=dev` evita que se salten las de desarrollo si tu shell tiene `NODE_ENV=production`):

   ```bash
   npm install --include=dev
   ```

3. **Crea tu `.env`** a partir del ejemplo:

   ```bash
   copy .env.example .env
   ```

4. **Arranca el servidor de desarrollo:**

   ```bash
   npm run dev
   ```

5. **Abre [`http://localhost:5173`](http://localhost:5173)** en el navegador.

Eso es todo. **Todo lo demás es opcional:** la app funciona sin ninguna integración, y cada card sin configurar lo indica. Configura solo lo que vayas a usar con la tabla de abajo.

## 🔌 Integraciones

| Integración | Qué habilita | Qué necesitas | ¿Opcional? | Guía |
| --- | --- | --- | --- | --- |
| Sensores | Modo System | LibreHardwareMonitor con web server | Sí | [sensores.md](docs/setup/sensores.md) |
| Clima | Clima en el reloj | Coordenadas de tu ciudad (Open-Meteo, sin API key) | Sí | [clima.md](docs/setup/clima.md) |
| Google | Calendar en Home y modo Tasks | Proyecto de Google Cloud con cliente OAuth | Sí | [google.md](docs/setup/google.md) |
| Notion | Modo Notes | Integración interna de Notion y una base de datos | Sí | [notion.md](docs/setup/notion.md) |
| Cámara | Modo Camera | Cámara EZVIZ con RTSP y ONVIF, go2rtc y ffmpeg | Sí | [camara.md](docs/setup/camara.md) |
| App dock | Lanzador de programas | `launcher.config.json` | Sí | [app-dock.md](docs/setup/app-dock.md) |
| `monitor.bat` | Arranque en segundo plano y pantalla completa | Opcional: `MONITOR_LHM_EXE`, `MONITOR_BROWSER_SCREEN` | Sí | [monitor-bat.md](docs/setup/monitor-bat.md) |

<details>
<summary><b>📊 Sensores (LibreHardwareMonitor)</b></summary>

- [ ] Descargar LibreHardwareMonitor y abrirlo como administrador
- [ ] Activar **Options → Remote Web Server → Run** (puerto 8085)
- [ ] Poner `VITE_SENSOR_API_URL` en `.env`
- [ ] Copiar el `HardwareId` de tu tarjeta de red a `VITE_NETWORK_NIC_ID` (con `%7B` / `%7D`)
- [ ] Si tu hardware es distinto, ajustar los `SensorId` de `src/services/sensorApi.ts`

Guía completa: [docs/setup/sensores.md](docs/setup/sensores.md)
</details>

<details>
<summary><b>🌤️ Clima (Open-Meteo)</b></summary>

- [ ] Buscar las coordenadas de tu ciudad
- [ ] Poner `VITE_WEATHER_LAT`, `VITE_WEATHER_LON` y `VITE_WEATHER_LOCATION_NAME` en `.env`

Guía completa: [docs/setup/clima.md](docs/setup/clima.md)
</details>

<details>
<summary><b>📅 Google Calendar y Tasks</b></summary>

- [ ] Crear un proyecto en Google Cloud y habilitar Calendar API y Tasks API
- [ ] Configurar la pantalla de consentimiento (External, In production) con los scopes `calendar.readonly` y `tasks`
- [ ] Crear un cliente OAuth "Web application" con los redirect URIs de `localhost:5173` y `localhost:4173`
- [ ] Poner `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_WEB_CLIENT_SECRET`, `GOOGLE_ALLOWED_EMAIL` y `CALENDAR_TOKEN_SECRET` en `.env`
- [ ] Crear en Google Tasks las listas "Debo 🔴", "Debería 🟡" y "Podría 🟢"
- [ ] Iniciar sesión desde `http://localhost`

Guía completa: [docs/setup/google.md](docs/setup/google.md)
</details>

<details>
<summary><b>📝 Notion</b></summary>

- [ ] Crear una integración interna y copiar su token
- [ ] Crear una base de datos con `Title`, `Content`, `Label`, `Fixed` y `Archived`
- [ ] Compartir la base con la integración (**Connections**)
- [ ] Poner `NOTION_TOKEN` y `NOTION_DATABASE_ID` en `.env`

Guía completa: [docs/setup/notion.md](docs/setup/notion.md)
</details>

<details>
<summary><b>📹 Cámara (go2rtc + ONVIF)</b></summary>

- [ ] Descargar `go2rtc.exe` (y opcionalmente `ffmpeg.exe`) en `bin/`
- [ ] En la app EZVIZ: activar RTSP y ONVIF, desactivar el cifrado de imagen, usar H.264
- [ ] Poner `CAMERA_IP`, `CAMERA_VERIFICATION_CODE` (y `CAMERA_ONVIF_PORT`, `VITE_CAMERA_NAME`) en `.env`
- [ ] Ejecutar `npm run camera` y comprobar `http://localhost:1984`
- [ ] Para verla desde la LAN: abrir el puerto 8555 en el firewall (perfil privado)

Guía completa: [docs/setup/camara.md](docs/setup/camara.md)
</details>

<details>
<summary><b>🚀 App dock</b></summary>

- [ ] Copiar `launcher.config.example.json` a `launcher.config.json`
- [ ] Añadir tus programas (`id`, `name`, `target`) y, si quieres, carpetas
- [ ] Añadir `process` a las entradas con URL, protocolo o comando del `PATH` para ver el punto de abierto

Guía completa: [docs/setup/app-dock.md](docs/setup/app-dock.md)
</details>

<details>
<summary><b>⚙️ <code>monitor.bat</code></b></summary>

- [ ] Poner `MONITOR_LHM_EXE` en `.env` para que arranque LibreHardwareMonitor (un solo aviso UAC)
- [ ] Poner `MONITOR_BROWSER_SCREEN` si quieres el dashboard en otra pantalla
- [ ] Ejecutar `scripts\monitor.bat start`

Guía completa: [docs/setup/monitor-bat.md](docs/setup/monitor-bat.md)
</details>

## 🔁 Uso diario con `monitor.bat`

`scripts\monitor.bat` levanta todo en segundo plano (LibreHardwareMonitor, go2rtc y `vite preview` en el puerto 4173), compila solo si hubo cambios, y abre el dashboard a pantalla completa en una ventana propia de Chrome o Edge.

| Comando | Qué hace |
| --- | --- |
| `scripts\monitor.bat start` | Arranca todo y abre el dashboard |
| `scripts\monitor.bat stop` | Cierra el dashboard, la preview, go2rtc y LibreHardwareMonitor |
| `scripts\monitor.bat restart` | Reinicia (sin cerrar LHM) y reabre con el bundle nuevo |
| `scripts\monitor.bat status` | Muestra qué está corriendo y si el build está al día |
| `scripts\monitor.bat build` | Fuerza un build y reinicia |

Sin argumento muestra un menú. Detalles en [docs/setup/monitor-bat.md](docs/setup/monitor-bat.md).

Otros scripts: `npm run build` (tipos + build), `npm run lint`, `npm run preview` / `npm run serve` y `npm run camera`.

## 🎹 Atajos de teclado

Todos para la mano izquierda. `Alt+K` abre la vista **Keys** con la lista completa.

| Atajo | Acción |
| --- | --- |
| `Alt+1` / `Alt+2` | Vista anterior / siguiente |
| `Alt+K` | Mostrar u ocultar la leyenda de atajos (vista Keys) |
| `Alt+S` | Iniciar o pausar el Pomodoro |
| `Alt+F` / `F11` | Pantalla completa |
| `Esc` | Cerrar el panel o popover abierto |
| `Alt+A` | Nueva nota |
| `Ctrl+S` | Guardar y cerrar la nota, o guardar / crear la tarea |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+U` | Negrita / cursiva / subrayado en el editor de notas |
| `Tab` / `Shift+Tab` | Nivel de lista en el editor de notas |
| `↑` `↓` `←` `→` · `H` · `+` `-` | Cámara en vivo: mover · centrar · zoom |

Con un panel abierto, los atajos de navegación no hacen nada para no perder el borrador.

## 🔐 Seguridad y privacidad

- **Rutas solo localhost:** Calendar, Tasks, Notes, el lanzamiento de programas y su estado solo responden a un navegador abierto en la misma PC con `http://localhost`.
- **POST same-origin:** toda acción con efectos (sign out, tareas, notas, lanzar un programa, mover la cámara) exige que la petición venga del propio dashboard. Otra web abierta en tu navegador no puede usarlas.
- **Sin control de acceso a la cámara en la LAN:** cualquier dispositivo de tu red que abra el dashboard puede ver el video y mover la cámara.
- **No expongas el puerto fuera de tu red:** `vite dev` y `vite preview` escuchan en la LAN (`host: true`). No los publiques en Internet ni abras los puertos 4173, 5173 u 8555 en el router.
- **Secretos solo en el servidor:** las variables sin `VITE_` nunca entran en el bundle del navegador.
- **Archivos locales con secretos** (todos en `.gitignore`, nunca los subas):
  - `.env`: tokens de Google y Notion, código de la cámara.
  - `.calendar-token`: acceso a tu cuenta de Google, cifrado con `CALENDAR_TOKEN_SECRET`.
  - `launcher.config.json`: rutas de programas de tu PC.

## 📁 Estructura del repo

```text
.claude/skills/   skills /spec y /spec-impl para Claude Code
docs/
  architecture/   guías técnicas por área (las lee el agente bajo demanda)
  setup/          guías de configuración de cada integración
  images/         capturas del README
public/           sonidos del Pomodoro e íconos del App dock
resources/        mockups HTML de diseño y un data.json de ejemplo de LHM
scripts/          monitor.bat / monitor.ps1 y el lanzador de go2rtc
server/           plugins de Vite: Google, Notion, launcher, PTZ ONVIF
specs/            especificaciones numeradas del desarrollo
src/              app React: componentes, hooks, servicios, tipos
CLAUDE.md         guía para Claude Code (núcleo)
go2rtc.yaml       config de go2rtc, sin credenciales
launcher.config.example.json   ejemplo del App dock
```

## 🧪 Desarrollo con specs

El proyecto se construyó con un método **spec-driven**: cada cambio empieza como una especificación numerada en [`specs/`](specs/) (objetivo, alcance, plan, criterios de aceptación), se aprueba y luego se implementa paso a paso en su propia rama. El índice y los estados están en [`specs/README.md`](specs/README.md).

- `/spec` (en Claude Code) redacta o retoma un spec a partir de una idea.
- `/spec-impl NN` implementa un spec aprobado, paso a paso, en la rama `spec-NN-slug`.
- Los dos skills viven en [`.claude/skills/`](.claude/skills/) y vienen de [Klerith/fernando-skills](https://github.com/Klerith/fernando-skills) (`skills-lock.json`).
- [`CLAUDE.md`](CLAUDE.md) es la guía del agente: un núcleo corto que enlaza las guías de [`docs/architecture/`](docs/architecture/).

Antes de abrir un PR:

```bash
npm run build   # chequeo de tipos + build
npm run lint    # ESLint
```

No hay tests automatizados.

## 📄 Licencia

Código bajo licencia [MIT](LICENSE) © 2026 Edwin Cajan.

Recursos de terceros incluidos, con licencia propia:

- Los sonidos de `public/sounds/` vienen de un proyecto anterior del autor (`pomodoro-timer-app`); su origen y licencia originales no están documentados.
- Los logos de `public/app-icons/` (ChatGPT, Claude) son marcas de sus dueños; ver [public/app-icons/README.md](public/app-icons/README.md).
- Los íconos son de [Phosphor Icons](https://phosphoricons.com/) (MIT).
