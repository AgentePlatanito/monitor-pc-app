# 🖥️ Liquid Glass System Monitor

Un dashboard de monitorización de sistema elegante y minimalista, construido con **React** y **Vite**. Este proyecto destaca por su estética "Liquid Glass" (Glassmorphism) inspirada en el diseño de Apple, optimizado específicamente para pantallas en formato horizontal (mobile-first apaisado).

## ✨ Características Principales

*   **Diseño Liquid Glass:** Tarjetas translúcidas con desenfoque de fondo avanzado (`backdrop-filter`), biseles 3D sutiles y sombras de alto contraste adaptadas para un entorno Dark Mode.
*   **Dock lateral y 5 modos:** Un dock fijo a la izquierda es la única navegación: **Home**, **Tasks**, **System**, **Focus** (Pomodoro) y **Camera**, más un botón **Full** para pantalla completa. En pantallas de menos de 640px el dock pasa a ser una barra horizontal abajo. Con una sesión Pomodoro activa, el botón Focus muestra el tiempo restante (`mm:ss`) y un punto rojo (focus) o verde (rest). La app abre en Home, o en Focus si había una sesión activa.
*   **CSS Grid Avanzado por modo:** En pantallas ultrawide (≥1400px) los módulos se distribuyen en una cuadrícula de 20 columnas × 2 filas:
    *   **Home:** Reloj (8 columnas) y Calendario (12), ambos a doble alto.
    *   **System:** Reloj, CPU y GPU arriba (10/5/5), y RAM, Almacenamiento, Energía y Red abajo (5 cada uno).
    *   **Tasks / Focus / Camera:** Tareas, Pomodoro o Cámara (14 columnas) y Reloj (6), ambos a doble alto.

    Entre 640 y 1399px la cuadrícula tiene 2 columnas, y por debajo de 640px, 1. La referencia de diseño vigente es `resources/liquid_glass_calendar.html`.
*   **Reloj con clima integrado:** El reloj aparece en todos los modos con el clima actual (ícono, °C, descripción y ubicación). En Home suma humedad, viento, lluvia y sensación térmica. En System incluye abajo el selector de intervalo de refresco ("Refresh:") y el aviso "Disconnected" si LibreHardwareMonitor no responde.
*   **Google Calendar:** Card en Home con vista **Day** (franjas de 00:00 a 23:00, eventos de todo el día arriba, superposiciones lado a lado y línea de hora actual) y **Week** (lunes a domingo, hoy resaltado). Muestra los eventos de los calendarios visibles de tu cuenta de Google, solo desde la PC (`localhost`). Ver [Google (Calendar + Tasks)](#-google-calendar--tasks).
*   **Google Tasks:** Modo **Tasks** con tus listas "Debo 🔴", "Debería 🟡" y "Podría 🟢" de Google Tasks como 3 columnas: crear, editar (título, notas, fecha), completar, borrar, subtareas y mover arrastrando entre listas o dentro de una. Cada cambio espera la respuesta de Google. Solo desde la PC (`localhost`). Ver [Google (Calendar + Tasks)](#-google-calendar--tasks).
*   **Gráficos SVG Nativos:** Velocímetros (Gauges) y gráficos de anillo (Donut charts) construidos puramente con SVG para máxima resolución y rendimiento sin librerías pesadas.
*   **Iconografía Minimalista:** Integración con [Phosphor Icons](https://phosphoricons.com/) para una apariencia limpia y profesional.
*   **Animaciones Fluidas:** Barras de progreso dinámicas y animaciones de rotación infinita para los ventiladores del sistema.

## 🚀 Tecnologías Utilizadas

*   [React](https://reactjs.org/) - Librería principal para la interfaz de usuario.
*   [Vite](https://vitejs.dev/) - Entorno de desarrollo ultrarrápido y empaquetador (bundler).
*   CSS3 (Variables, Grid, Flexbox, Animations).

## 🛠️ Instalación y Uso

Sigue estos pasos para clonar y ejecutar el proyecto en tu entorno local:

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/tu-usuario/liquid-glass-dashboard.git
   cd liquid-glass-dashboard
   ```

2. **Instalar las dependencias:**
   Puedes usar `npm`, `yarn` o `pnpm`.
   ```bash
   npm install
   ```

3. **Ejecutar el servidor de desarrollo:**
   ```bash
   npm run dev
   ```

4. **Abrir en el navegador:**
   El terminal te mostrará una URL local (generalmente `http://localhost:5173`). Abre esa URL en tu navegador.

## 📦 Scripts Disponibles

En el directorio del proyecto, puedes ejecutar:

*   `npm run dev`: Inicia el servidor de desarrollo de Vite.
*   `npm run build`: Construye la aplicación para producción en la carpeta `dist`.
*   `npm run preview`: Previsualiza la construcción de producción localmente.
*   `npm run lint`: Ejecuta ESLint para buscar problemas en el código.
*   `npm run camera`: Arranca go2rtc para la cámara de seguridad (ver más abajo).

## 📹 Security camera (go2rtc)

La vista de cámara reproduce en vivo una cámara EZVIZ por WebRTC. El navegador no habla RTSP, así que [go2rtc](https://github.com/AlexxIT/go2rtc) corre en la **misma PC** que la app y LibreHardwareMonitor, y convierte el RTSP de la cámara a WebRTC sin transcodificar el video.

### 1. Binarios en `bin/`

La carpeta `bin/` está en `.gitignore`: los binarios se descargan a mano.

*   **go2rtc:** descarga `go2rtc_win64.zip` (Windows amd64) desde las [releases de go2rtc](https://github.com/AlexxIT/go2rtc/releases) y copia `go2rtc.exe` a `bin/go2rtc.exe`.
*   **ffmpeg** (opcional, para el audio): descarga un build de Windows (por ejemplo, de [gyan.dev](https://www.gyan.dev/ffmpeg/builds/)) y copia `ffmpeg.exe` a `bin/ffmpeg.exe`. Sin ffmpeg el video funciona igual, pero sin sonido y sin botón de mute.

### 2. Variables en `.env`

Completa en `.env` (a partir de `.env.example`) las 2 variables de la cámara. Son solo del lado servidor: no llevan prefijo `VITE_` y nunca llegan al bundle.

```env
CAMERA_IP=192.168.x.x
CAMERA_VERIFICATION_CODE=ABCDEF
```

`CAMERA_VERIFICATION_CODE` es el código de verificación de 6 letras de la etiqueta de la cámara (también es la contraseña RTSP del usuario `admin`).

`VITE_CAMERA_NAME` (opcional) es el nombre que muestra el OSD del visor.

`go2rtc.yaml` se commitea sin credenciales: usa `${CAMERA_IP}` y `${CAMERA_VERIFICATION_CODE}`, que go2rtc toma del entorno.

### 3. Arrancar y verificar

```bash
npm run camera
```

El script valida `.env` y los binarios, y lanza go2rtc. Para verificar, abre `http://localhost:1984` **desde la misma PC** (la API de go2rtc solo escucha en `127.0.0.1`): el stream `ezviz` debe aparecer en la lista y reproducirse.

`scripts/start-all.bat` arranca go2rtc oculto junto con el dashboard, y `scripts/stop-all.bat` lo detiene (puerto 1984).

La app llega a go2rtc a través del proxy de Vite (`/go2rtc/api/webrtc`), que existe en `npm run dev` y en `npm run serve`. Si `dist/` se sirve con otro servidor estático, la cámara queda siempre en `offline`.

### Requisitos de la cámara

*   **RTSP habilitado** (en la app EZVIZ: Configuración → LAN Live View / RTSP).
*   **Cifrado de imagen desactivado** ("Image Encryption" / "Video Encryption"). Con el cifrado activo, el RTSP no entrega video.
*   **Códec H.264.** WebRTC no decodifica H.265 en la mayoría de los navegadores.

### Firewall de Windows

Para que otros dispositivos de la LAN reciban el video, abre el puerto WebRTC **8555 (TCP y UDP), solo en el perfil privado**. Desde PowerShell como administrador:

```powershell
New-NetFirewallRule -DisplayName "go2rtc WebRTC (TCP)" -Direction Inbound -Protocol TCP -LocalPort 8555 -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "go2rtc WebRTC (UDP)" -Direction Inbound -Protocol UDP -LocalPort 8555 -Action Allow -Profile Private
```

El puerto 1984 **no** necesita regla: solo escucha en loopback. El restream RTSP de go2rtc (8554) también escucha solo en loopback (lo usa ffmpeg para el audio).

### PTZ (ONVIF)

El d-pad del visor mueve la cámara por ONVIF: se mantiene presionada una flecha para girar y se suelta para detener. Los botones solo se habilitan con el stream en LIVE.

**Auto Center.** El botón central del d-pad (o `H`) lleva la cámara al preset **`default`** de la app de EZVIZ y deja el zoom digital en 1x. El preset se crea y se actualiza solo desde la app; el dashboard no guarda ni modifica posiciones. Como la app guarda el nombre en la nube de EZVIZ, por ONVIF la cámara expone ese preset **sin nombre, con el token `1`**, así que el dashboard hace `GotoPreset` al token `1` (`PTZ_CENTER_PRESET_TOKEN` en `server/ptzPlugin.ts`). Si cambias la posición del `default` en la app, Auto Center usa la nueva sin reiniciar nada. Si el token `1` no existe, aparece el error de la cámara en el visor ("PTZ error: …").

**Zoom digital.** El grupo "Zoom" del sidebar (y las teclas `+`/`-`) amplía el video de 1x a 4x en pasos de 0.5x, siempre hacia el centro de la imagen. Es un recorte del video en el navegador: **no mueve la cámara ni envía nada por ONVIF**. Con zoom mayor a 1x el nivel se muestra arriba a la derecha del visor. No se guarda: vuelve a 1x al salir de la vista o si el stream deja de estar en LIVE.

El control lo hace un middleware de Vite (`server/ptzPlugin.ts`) que habla SOAP con la cámara desde Node, así que existe en `npm run dev` y en `npm run serve`, igual que el proxy de go2rtc. Usa el usuario `admin` y `CAMERA_VERIFICATION_CODE` como contraseña; no hace falta otra credencial.

1.  **Activar ONVIF** en la app EZVIZ (Configuración → LAN Live View / ONVIF). Algunos modelos piden definir ahí la contraseña ONVIF: usa el mismo código de verificación.
2.  **Verificar con [ONVIF Device Manager](https://sourceforge.net/projects/onvifdm/)** desde la PC: la cámara debe aparecer, aceptar `admin` + código de verificación y responder al control PTZ. Ahí también se ve el puerto ONVIF de la cámara.
3.  **Configurar el puerto** en `.env` si no es el 80 (también es solo del lado servidor):

    ```env
    CAMERA_ONVIF_PORT=80
    ```

Si falta `CAMERA_IP` o `CAMERA_VERIFICATION_CODE`, las rutas `/api/ptz/*` responden 503 y Vite arranca igual. Los errores (puerto incorrecto, autenticación, Home position no soportada) se muestran unos segundos abajo a la derecha del visor como `PTZ error: …` y se loguean en la terminal de Vite con el prefijo `[ptz]`. Como red de seguridad, si la cámara deja de recibir comandos de movimiento durante 3 s (pestaña cerrada, red caída), el servidor la detiene solo.

**Atajos de teclado** (con la vista de cámara abierta y en LIVE):

| Tecla | Acción |
| --- | --- |
| `←` `→` `↑` `↓` (mantener) | Mover la cámara en esa dirección; al soltar se detiene |
| `H` | Ir al preset `default` (y volver el zoom a 1x) |
| `+` / `=` / `+` del teclado numérico | Zoom digital: acercar |
| `-` / `-` del teclado numérico | Zoom digital: alejar |

Con Ctrl, Alt o Cmd presionados los atajos se ignoran (Ctrl+`+` sigue siendo el zoom del navegador).

> ⚠️ **Sin control de acceso:** cualquier dispositivo de la LAN que pueda abrir el dashboard puede mover la cámara, igual que puede ver el video. No expongas el puerto de Vite fuera de la red local.

## 📅 Google (Calendar + Tasks)

La card de calendario de Home lee los eventos de la semana de los calendarios **visibles** en tu Google Calendar (incluidos los suscritos). El modo **Tasks** lee y escribe tus listas de Google Tasks. Las dos usan el mismo login: el servidor de Vite (`server/calendarPlugin.ts`) guarda el acceso; el navegador nunca ve las credenciales.

**Solo funciona en la PC.** El login, los eventos y las tareas solo están disponibles abriendo `http://localhost:4173` (o `:5173` con `npm run dev`). Desde otro dispositivo de la LAN, o desde `http://127.0.0.1`, las cards muestran *"Google Calendar is only available on the PC"* / *"Google Tasks is only available on the PC"*.

### 1. Google Cloud

1. Crea un proyecto en [Google Cloud Console](https://console.cloud.google.com/) y habilita la **Google Calendar API** y la **Google Tasks API**.
2. Configura la pantalla de consentimiento como **External**, agrega los scopes `.../auth/calendar.readonly` y `.../auth/tasks`, y publícala en **In production**. Con "Testing", Google vence el acceso a los 7 días. Para uso personal no hace falta verificarla: al iniciar sesión aparece el aviso "Google hasn't verified this app", que puedes saltar.
3. Crea un cliente OAuth de tipo **Web application** con estos redirect URIs:
   - `http://localhost:5173/api/calendar/auth/callback`
   - `http://localhost:4173/api/calendar/auth/callback`

### 2. Variables en `.env`

```env
GOOGLE_WEB_CLIENT_ID=...
GOOGLE_WEB_CLIENT_SECRET=...
GOOGLE_ALLOWED_EMAIL=tu-cuenta@gmail.com
CALENDAR_TOKEN_SECRET=...
```

`CALENDAR_TOKEN_SECRET` debe tener al menos 32 caracteres. Genera uno con:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Si falta alguna, la card del calendario muestra "Google Calendar is not configured", la de Tasks "Google is not configured", y el resto de la app funciona igual. Tasks no necesita variables nuevas.

### 3. Uso

- En la PC, abre `http://localhost:4173` y pulsa **Sign in with Google** con la cuenta de `GOOGLE_ALLOWED_EMAIL`. Otra cuenta se rechaza.
- El acceso queda guardado en `.calendar-token`, en la raíz del proyecto (cifrado con `CALENDAR_TOKEN_SECRET` e ignorado por git). **Sobrevive reinicios:** después de `stop-all.bat` + `start-all.bat` no hay que volver a iniciar sesión.
- Para desconectar: botón **Sign out** en la card, o borrar `.calendar-token`. Si cambias `CALENDAR_TOKEN_SECRET` o revocas el acceso desde tu cuenta de Google, la card vuelve a pedir login.
- Los eventos se recargan al entrar a Home, cada hora y con el botón de refresco.

### 4. Google Tasks

- En Google Tasks, las 3 listas se deben llamar **"Debo 🔴"**, **"Debería 🟡"** y **"Podría 🟢"** (sin importar mayúsculas, tildes, emojis ni espacios: "deberia" también vale). Una lista que no existe muestra *"List 'Podría 🟢' not found in Google Tasks"* en su columna; la app no la crea.
- El permiso de Tasks es opcional en el login: si ya habías conectado el calendario antes de agregar Tasks, o destildas el permiso en la pantalla de Google, el calendario sigue funcionando y la card de Tasks muestra **Reconnect Google**. Pulsarlo e iniciar sesión **una vez** más da acceso a los dos, y al volver la app abre en Tasks.
- **Sign out** (en cualquiera de las dos cards) desconecta el calendario y Tasks, porque comparten el token.
- Las tareas se recargan al entrar a Tasks, cada 5 minutos, con el botón de refresco y después de cada cambio. No hay UI optimista: mientras Google responde, los controles quedan deshabilitados; si falla, aparece un aviso unos segundos.

## 🎨 Estructura del Diseño (Módulos)

El modo **System** muestra el reloj y estos módulos de sensores:

1.  **CPU & GPU:** Ocupan la fila superior junto al reloj. Muestran el uso mediante un gráfico de velocímetro, acompañado de barras de progreso para temperatura y frecuencia/VRAM.
2.  **RAM:** Muestra el consumo de memoria mediante un gráfico de anillo centralizado.
3.  **Storage & Net:** Visualización tipográfica minimalista para la temperatura de almacenamiento y velocidad de red.
4.  **Power & Cool:** Indicadores de consumo energético en Watts y un ventilador animado con las RPM del sistema.

Los otros modos: **Home** (reloj grande + calendario), **Focus** (temporizador Pomodoro + reloj) y **Camera** (cámara en vivo con PTZ + reloj).