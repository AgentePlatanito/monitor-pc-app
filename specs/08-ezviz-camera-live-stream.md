# 08 — Video en vivo de la cámara EZVIZ vía go2rtc (WebRTC)

**Estado:** Implementado
**Depende de:** SPEC 07
**Fecha:** 2026-10-11

**Objetivo:** Reemplazar el placeholder del visor de `CameraCard` (spec 07) por el video en vivo de la cámara EZVIZ. go2rtc corre local y convierte el RTSP a WebRTC, la IP y el código de verificación viven solo en `.env` del lado servidor, y el audio arranca en mute.

## Alcance

**Incluido:**
- **go2rtc como puente RTSP → WebRTC:**
  - Binario externo `bin/go2rtc.exe`, descargado a mano. La carpeta `bin/` va en `.gitignore`.
  - Corre en la misma PC que LHM y la app.
  - Config commiteada en `go2rtc.yaml` (raíz del repo), sin credenciales: usa `${CAMERA_IP}` y `${CAMERA_VERIFICATION_CODE}`, que go2rtc expande desde el entorno.
  - Stream `ezviz` con 2 fuentes:
    - `rtsp://admin:${CAMERA_VERIFICATION_CODE}@${CAMERA_IP}:554/h264` (main stream, sin transcodificar video).
    - `ffmpeg:ezviz#audio=opus` (transcodifica solo el audio a Opus para WebRTC).
  - Ruta de ffmpeg tomada de `${GO2RTC_FFMPEG_BIN}`, que define el script de arranque (`bin/ffmpeg.exe`).
  - API **solo en loopback** (`127.0.0.1:1984`): la configuración, la lista de streams y la URL RTSP expandida no son accesibles desde la LAN.
  - WebRTC en `:8555` (abierto a la LAN: es el único puerto de go2rtc que el navegador remoto necesita, y por él solo viaja media).
  - Restream RTSP de go2rtc **solo en loopback** (`rtsp: listen: "127.0.0.1:8554"`): la fuente `ffmpeg:ezviz` lee el stream de ahí, y la cámara no queda expuesta sin credenciales en la LAN.
- **Script de arranque `npm run camera` → `scripts/start-go2rtc.mjs`:**
  - Carga `.env` con `process.loadEnvFile()` (Node ≥ 20.12, el entorno actual es v24).
  - Si `CAMERA_IP` o `CAMERA_VERIFICATION_CODE` faltan o están vacíos, imprime qué falta y sale con código 1.
  - Si no existe `bin/go2rtc.exe`, imprime cómo obtenerlo y sale con código 1.
  - Si no existe `bin/ffmpeg.exe`, imprime un aviso ("sin audio") y sigue: el video funciona igual.
  - Define `GO2RTC_FFMPEG_BIN` con la ruta absoluta a `bin/ffmpeg.exe` y lanza `bin/go2rtc.exe -config go2rtc.yaml` con `stdio: 'inherit'`.
- **Proxy de Vite hacia go2rtc (`vite.config.ts`):**
  - Una sola ruta: `/go2rtc/api/webrtc` → `http://127.0.0.1:1984/api/webrtc` (con `rewrite` que quita el prefijo `/go2rtc`).
  - Se define en `server.proxy` y en `preview.proxy`, así funciona igual con `npm run dev` y con `npm run serve` (lo que usa `start-all.bat`).
  - Ninguna otra ruta de la API de go2rtc se reenvía.
  - El `fetch` del navegador es same-origin: no hace falta CORS ni `origin: "*"` en go2rtc.
- **Integración con los scripts de Windows existentes:**
  - `scripts/run-hidden.vbs` acepta un segundo argumento opcional con el script npm a ejecutar. Default `serve`, así que el uso actual no cambia.
  - `scripts/start-all.bat` lanza también `npm run camera` oculto, después del build.
  - `scripts/stop-all.bat` mata además el proceso que escucha en el puerto 1984, con el mismo patrón `netstat`/`taskkill` del 4173.
- **Variables de entorno (`.env.example`):**
  - Solo servidor (sin prefijo `VITE_`, nunca llegan al bundle), **vacías** para que el usuario las complete:
    - `CAMERA_IP=`
    - `CAMERA_VERIFICATION_CODE=`
  - Cliente (sin secretos):
    - `VITE_CAMERA_NAME=CAM-01 [ENTRANCE]`
  - Se tipa `VITE_CAMERA_NAME` en `src/vite-env.d.ts`.
  - No hay variable con la URL de go2rtc: la app usa la ruta relativa del proxy.
- **Reproducción WebRTC en la app (hook propio, sin librerías):**
  - `RTCPeerConnection` con 2 transceivers `recvonly` (video y audio).
  - Negociación sin trickle: se espera a que termine `iceGatheringState` y se hace `POST /go2rtc/api/webrtc?src=ezviz` (vía el proxy de Vite) con el offer SDP. La respuesta SDP se aplica como `remoteDescription`.
  - El `MediaStream` recibido se asigna a `video.srcObject`.
  - `<video autoPlay muted playsInline>`.
  - Se conecta al montar `CameraCard` (al abrir la vista de cámara). Al desmontarla se aborta el `fetch`, se limpian los timers, se cierra el `RTCPeerConnection` y se hace `video.srcObject = null`.
- **Estados del stream (`CameraStreamStatus`):**

  | Estado | Cuándo | Badge | Visor |
  | --- | --- | --- | --- |
  | `connecting` | Al montar y en cada reintento, hasta que el `<video>` dispara `playing`. | Punto ámbar fijo + "CONNECTING" | `CameraSlash` + "Connecting…" |
  | `live` | El `<video>` disparó `playing`. | Punto rojo pulsante + "LIVE" (como spec 07) | Video, sin ícono ni scanlines encima del texto |
  | `offline` | Falla el `fetch` o la respuesta no es 2xx, `connectionState` pasa a `failed`/`disconnected`/`closed`, o pasan 10s en `connecting` sin `playing`. | Punto gris fijo + "OFFLINE" | `CameraSlash` + "Camera offline — retrying…" |

  - En `offline` se reintenta cada 5s mientras la vista está abierta. Cada reintento cierra el peer anterior y crea uno nuevo, y vuelve a `connecting`.
  - Las scanlines (`::before`) se mantienen encima del video, como en el mockup.
- **OSD superior izquierdo:**
  - `"{VITE_CAMERA_NAME} / {resolución}"`, con la resolución como `${videoHeight}p` (por ejemplo "1080p"), leída del `<video>` en `loadedmetadata` y `resize`.
  - Sin resolución (antes de `live`), se muestra solo el nombre.
  - Sin fps.
- **Botón de mute:**
  - Botón glass redondo en la esquina inferior izquierda del visor (`.cam-mute-btn`), con `SpeakerSlash` (mute) o `SpeakerHigh` (con sonido).
  - Arranca siempre en mute al abrir la vista. No se persiste.
  - Solo se renderiza en `live` y si el stream trae al menos una pista de audio (`stream.getAudioTracks().length > 0`).
  - El clic alterna `video.muted`. Es un gesto del usuario, así que el navegador permite el audio.
- **Documentación en `README.md`:** sección "Security camera (go2rtc)" con:
  - Descarga de `go2rtc.exe` (release de Windows amd64) y `ffmpeg.exe` a `bin/`.
  - Las 2 variables a completar en `.env`.
  - `npm run camera` y la verificación en `http://localhost:1984` (solo desde la misma PC).
  - Requisitos de la cámara: RTSP habilitado, cifrado de imagen desactivado y códec H.264.
  - Regla de firewall de Windows para 8555/TCP+UDP, solo en el perfil privado. El 1984 no necesita regla.
- Lo que no cambia del spec 07: layout, responsive, navegación, polling de LHM pausado en la vista de cámara, Pomodoro corriendo en segundo plano y PTZ solo visual.

**No incluido (fuera de este spec):**
- Control PTZ por ONVIF (mover, centrar, zoom). Va en su propio spec. Los botones siguen sin `onClick`.
- Varias cámaras o selector de cámara.
- Grabación, snapshots o detección de movimiento.
- Fallback a MSE/HLS si WebRTC falla.
- Autenticación en la API de go2rtc.
- Persistir el estado de mute.
- Mostrar fps o bitrate.
- Timestamp en el OSD (decisión ya tomada en spec 07).
- Cambios en layout, responsive o navegación entre vistas.
- go2rtc como servicio de Windows o en otra máquina.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

```ts
// src/types/camera.ts — NUEVO
export type CameraStreamStatus = 'connecting' | 'live' | 'offline';
```

```ts
// src/constants/camera.ts — NUEVO
export const GO2RTC_STREAM_NAME = 'ezviz';
export const CAMERA_RETRY_DELAY_MS = 5000;
export const CAMERA_CONNECT_TIMEOUT_MS = 10000;
export const GO2RTC_WEBRTC_PATH = '/go2rtc/api/webrtc'; // ruta del proxy de Vite
```

Firmas nuevas y cambiadas:

```ts
// src/services/go2rtcWebRtc.ts — NUEVO
// Espera el fin del ICE gathering, hace POST del offer a GO2RTC_WEBRTC_PATH?src=<stream>
// y aplica el answer. Lanza error si la respuesta no es 2xx.
export function negotiateWebRtc(
  pc: RTCPeerConnection,
  streamName: string,
  signal: AbortSignal,
): Promise<void>;

// src/hooks/useCameraStream.ts — NUEVO
export function useCameraStream(): {
  videoRef: RefObject<HTMLVideoElement | null>;
  status: CameraStreamStatus;
  hasAudio: boolean;
  resolutionLabel: string | null; // "1080p" o null antes de tener metadata
};

// src/components/CameraCard.tsx — sin cambio de props
interface CameraCardProps {
  onBack: () => void;
}
```

```ts
// src/vite-env.d.ts — se agrega
readonly VITE_CAMERA_NAME: string;
```

```ts
// vite.config.ts — mismo bloque en server.proxy y preview.proxy
const go2rtcProxy = {
  '/go2rtc/api/webrtc': {
    target: 'http://127.0.0.1:1984',
    rewrite: (path: string) => path.replace(/^\/go2rtc/, ''),
  },
};
```

```yaml
# go2rtc.yaml — NUEVO (forma, sin credenciales)
api:    { listen: "127.0.0.1:1984" }
rtsp:   { listen: "127.0.0.1:8554" }
webrtc: { listen: ":8555" }
ffmpeg: { bin: "${GO2RTC_FFMPEG_BIN}" }
streams:
  ezviz:
    - rtsp://admin:${CAMERA_VERIFICATION_CODE}@${CAMERA_IP}:554/h264
    - ffmpeg:ezviz#audio=opus
```

El estado de mute (`isMuted`) es local de `CameraCard` (`useState(true)`) y se reinicia en cada montaje.

## Plan de implementación

1. **Infra de go2rtc.**
   - Agregar `bin/` a `.gitignore`.
   - Crear `go2rtc.yaml` y `scripts/start-go2rtc.mjs`.
   - Agregar `"camera": "node scripts/start-go2rtc.mjs"` a `package.json`.
   - Agregar las 3 variables a `.env.example`.
   - Prueba manual: con `.env` completo y los binarios en `bin/`, `npm run camera` arranca y el stream `ezviz` se ve (con audio) en `http://localhost:1984`. La app no cambia.
2. **Scripts de Windows.**
   - Segundo argumento opcional en `run-hidden.vbs`.
   - `start-all.bat` lanza `camera` oculto y `stop-all.bat` mata el puerto 1984.
   - Prueba: `start-all.bat` deja arriba 4173 y 1984, y `stop-all.bat` baja los 2.
3. **Proxy de Vite, tipos, constantes y env.**
   - Agregar `go2rtcProxy` a `server.proxy` y `preview.proxy` en `vite.config.ts`.
   - Crear `src/types/camera.ts` y `src/constants/camera.ts`.
   - Tipar `VITE_CAMERA_NAME` en `src/vite-env.d.ts`.
   - Todavía no los usa nadie. Prueba: con go2rtc corriendo, un `POST` a `http://<ip-pc>:5173/go2rtc/api/webrtc?src=ezviz` llega a go2rtc (responde, aunque sea con error por SDP vacío).
4. **Servicio `negotiateWebRtc`** en `src/services/go2rtcWebRtc.ts`. Todavía no se usa.
5. **Hook `useCameraStream`.**
   - Ciclo de conexión: crear el peer, agregar los transceivers, negociar y asignar `srcObject`.
   - Transiciones de estado según la tabla, timeout de 10s y reintento cada 5s.
   - `hasAudio` y `resolutionLabel`.
   - Limpieza completa al desmontar. Bajo `StrictMode`, el primer montaje cierra su peer y no queda una conexión huérfana.
6. **`CameraCard` con video real.**
   - `<video ref={videoRef}>` dentro de `.video-feed-container`.
   - Placeholder (`CameraSlash` + texto) solo fuera de `live`.
   - Badge según el estado.
   - OSD con nombre y resolución.
   - Botón de mute condicional.
   - Quitar el comentario "Static mockup" y actualizarlo: los PTZ siguen siendo solo visuales.
7. **CSS en `App.css`.**
   - `.video-feed` (`width/height: 100%`, `object-fit: contain`, `border-radius` heredado).
   - `.video-feed-status` (texto bajo el ícono).
   - Variantes del badge: `.badge-live.is-connecting` (punto ámbar, sin animación) y `.badge-live.is-offline` (punto gris, sin animación).
   - `.cam-mute-btn` (glass, abajo a la izquierda, encima de las scanlines con `z-index`).
8. **README:** sección "Security camera (go2rtc)" con lo descrito en el alcance.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] `git status` no muestra `bin/` ni `.env`, y `go2rtc.yaml` no contiene la IP ni el código de verificación.
- [ ] Buscar el código de verificación en `dist/` (después de `npm run build`) no da resultados.
- [ ] Con `CAMERA_VERIFICATION_CODE` vacío, `npm run camera` imprime qué variable falta y termina con código distinto de 0.
- [ ] Sin `bin/go2rtc.exe`, `npm run camera` imprime cómo obtenerlo y termina con código distinto de 0.
- [ ] Sin `bin/ffmpeg.exe`, `npm run camera` imprime el aviso de "sin audio" y go2rtc arranca igual.
- [ ] Con `.env` completo, `http://localhost:1984` lista el stream `ezviz` y se reproduce.
- [ ] El puerto 8554 (restream RTSP de go2rtc) escucha solo en `127.0.0.1`.
- [ ] `netstat -ano | findstr :1984` muestra el puerto escuchando solo en `127.0.0.1`, y desde otro dispositivo de la LAN `http://<ip-pc>:1984` no responde.
- [ ] Desde otro dispositivo de la LAN, `http://<ip-pc>:4173/go2rtc/api/streams` no devuelve la lista de streams (solo se reenvía `/go2rtc/api/webrtc`).
- [ ] Abriendo el dashboard desde otro dispositivo de la LAN (`http://<ip-pc>:4173`), la vista de cámara muestra el video en vivo.
- [ ] La pestaña Network muestra el `POST` a `/go2rtc/api/webrtc` en el mismo origen de la app, sin errores de CORS.
- [ ] `start-all.bat` deja escuchando los puertos 4173 y 1984 sin consolas visibles, y `stop-all.bat` libera los 2.
- [ ] Al abrir la vista de cámara con go2rtc corriendo, el badge muestra "CONNECTING" y luego "LIVE" con el punto rojo pulsante, y el video en vivo llena el visor.
- [ ] El video arranca sin sonido y sin errores de autoplay en consola.
- [ ] El OSD muestra "CAM-01 [ENTRANCE] / 1080p" (o el nombre definido en `VITE_CAMERA_NAME`).
- [ ] Con ffmpeg disponible, aparece el botón de mute abajo a la izquierda con `SpeakerSlash`. Al hacer clic se escucha el audio y el ícono cambia a `SpeakerHigh`. Otro clic vuelve a silenciar.
- [ ] Sin ffmpeg, el video se ve y el botón de mute no aparece.
- [ ] Al salir y volver a entrar en la vista de cámara, arranca de nuevo en mute.
- [ ] La latencia percibida (mover la mano frente a la cámara) es menor a 1s.
- [ ] Con go2rtc detenido, en 10s o menos el visor muestra `CameraSlash` + "Camera offline — retrying…" y el badge muestra "OFFLINE" con el punto gris.
- [ ] Con la vista en offline, al arrancar go2rtc el video vuelve solo en unos 5s más el tiempo de conexión, sin recargar la página.
- [ ] Al desenchufar la cámara con el video en vivo, la vista pasa a offline y se recupera sola al reconectarla.
- [ ] Al volver al dashboard, `chrome://webrtc-internals` no muestra ningún `RTCPeerConnection` activo, y la pestaña Network no muestra más requests a `/api/webrtc`.
- [ ] En dev (`StrictMode`), al abrir la vista queda un solo peer activo en `chrome://webrtc-internals`.
- [ ] Mientras la vista de cámara está abierta, sigue sin haber requests a LHM (spec 07).
- [ ] Con una sesión Pomodoro corriendo, ver la cámara no la detiene.
- [ ] Los botones PTZ siguen sin hacer nada más que su feedback visual, sin errores en consola.
- [ ] En 1920×720, ~1000px y ~375px, el layout de la vista de cámara es el mismo del spec 07, con el video dentro del visor sin desbordarlo y sin scroll horizontal.

## Decisiones tomadas y descartadas

- **Sí: go2rtc externo como puente.** Decisión explícita del usuario. El navegador no reproduce RTSP. go2rtc pasa el H.264 a WebRTC sin transcodificar, con latencia menor a 1s, en un solo binario para Windows y sin dependencias npm.
- **No: servidor Node + ffmpeg (HLS/MJPEG).** Más código propio, más CPU, y HLS agrega 3–10s de latencia.
- **No: MediaMTX.** Cubre lo mismo con más configuración.
- **Sí: hook WebRTC propio contra `/api/webrtc`.** Decisión explícita del usuario. La app controla los estados (connecting/live/offline), y eso permite que el badge y el placeholder los reflejen.
- **No: web component `video-stream.js` de go2rtc ni iframe `stream.html`.** Sus estados son opacos para React. El iframe además impide controlar el estilo.
- **Sí: credenciales solo en `.env` del lado servidor (sin `VITE_`).** Decisión explícita del usuario. Las `VITE_*` se embeben en el bundle que se sirve a toda la LAN.
- **Sí: `.env` como única fuente, cargado por `scripts/start-go2rtc.mjs`.** El usuario pidió las credenciales en los environments. `go2rtc.yaml` se commitea solo con placeholders `${...}`.
- **Sí: usuario RTSP fijo `admin` y ruta `/h264`.** Es la ruta que el usuario probó (`rtsp://admin:<código>@<ip>:554/h264`). No se hace configurable.
- **Sí: main stream 1080p.** Decisión explícita del usuario. Sin transcodificar video, la carga es mínima y la card es grande.
- **Sí: audio en mute por defecto, con ffmpeg para transcodificar a Opus.** Decisión explícita del usuario. El mute permite autoplay sin gesto del usuario.
- **Sí: el video funciona aunque falte ffmpeg.** El audio es opcional. Si falla la fuente ffmpeg, go2rtc sirve solo el video de la fuente RTSP.
- **Sí: botón de mute abajo a la izquierda, sin persistir.** Decisión explícita del usuario. Persistir el unmute haría que el navegador bloquee el autoplay con audio al reabrir.
- **No: PTZ por ONVIF en este spec.** Decisión explícita del usuario. Necesita su propio backend (SOAP + digest) y tiene sus propios estados de error. Va en su propio spec.
- **Sí: reintento automático cada 5s, sin botón Retry.** Decisión explícita del usuario. En un monitor dedicado nadie está para hacer clic.
- **Sí: estado `connecting` con badge "CONNECTING" y timeout de 10s.** Extiende la regla de offline elegida por el usuario: sin un estado intermedio, el badge mostraría "LIVE" o "OFFLINE" antes de saber.
- **Sí: OSD con `VITE_CAMERA_NAME` + resolución real, sin fps.** Decisión explícita del usuario. WebRTC no expone los fps de forma fiable en el `<video>`.
- **Sí: go2rtc en la misma PC que LHM y la app.** Decisión explícita del usuario. Es lo que permite que el proxy de Vite llegue a go2rtc por loopback.
- **Sí: API de go2rtc solo en `127.0.0.1` + proxy de Vite de una sola ruta (`/go2rtc/api/webrtc`).** Decisión explícita del usuario, después de revisar el spec. Cierra la exposición de la configuración y de la URL RTSP expandida en la LAN sin escribir un backend propio. Además, el `fetch` pasa a ser same-origin y no hace falta CORS.
- **No: `VITE_GO2RTC_URL` ni `origin: "*"`.** Con el proxy, la app usa una ruta relativa y no necesita conocer el host ni el puerto de go2rtc.
- **No: escribir un backend propio (Node) para el video.** Algún proceso servidor es obligatorio porque el navegador no habla RTSP, pero go2rtc ya es ese backend. Uno propio reimplementaría peor lo mismo. El backend propio se reserva para PTZ/ONVIF (spec futuro), que go2rtc no cubre.
- **Sí: binarios en `bin/` ignorado por git.** Decisión explícita del usuario. Rutas predecibles para el script y nada pesado en el repo.
- **Sí: integrar go2rtc en `start-all.bat` / `stop-all.bat`.** Decisión explícita del usuario. Con un doble clic queda todo arriba.
- **Sí: restream RTSP de go2rtc solo en loopback.** Abierto a la LAN, cualquiera vería la cámara por `:8554` sin el código de verificación. Desactivarlo del todo rompe el audio: `ffmpeg:ezviz` hace que ffmpeg lea el stream desde `rtsp://127.0.0.1:8554/ezviz`, y sin ese listener la fuente de audio nunca arranca.
- **No: autenticación en la API de go2rtc.** Con la API solo en loopback y el proxy de una sola ruta, no hace falta. Además, para que el navegador se autentique habría que meter credenciales en el bundle.
- **Sí: conectar al montar `CameraCard` y cerrar al desmontar.** Sigue el patrón del spec 07: la vista de cámara desmonta todo lo que no usa. No hay stream mientras se ve el dashboard.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Cualquiera en la LAN que abra el dashboard puede ver la cámara (`/go2rtc/api/webrtc` no tiene autenticación). | Es el mismo nivel de acceso que el resto del dashboard. La configuración, la lista de streams y la URL RTSP no se exponen (API en loopback, proxy de una sola ruta, restream RTSP solo en loopback). Si se necesita login, va en otro spec. |
| La app se sirve con algo que no es Vite (por ejemplo, otro servidor estático para `dist/`): el proxy no existe y la cámara queda siempre `offline`. | `start-all.bat` usa `npm run serve` (`vite preview`), que sí tiene el proxy. Queda documentado en el README. |
| `vite preview` no aplica `server.proxy` si no se define `preview.proxy`. | El spec define el mismo bloque en los dos. Hay un criterio de aceptación con la app servida en 4173. |
| La cámara está en H.265, o tiene activado el "cifrado de imagen" de EZVIZ: WebRTC no decodifica o el RTSP no entrega video. | El README lo documenta como requisito. El usuario ya probó el RTSP. En ese caso la vista queda en `offline` y no rompe la app. |
| El firewall de Windows bloquea 8555 (UDP/TCP): la negociación responde 2xx pero no llega media. | Timeout de 10s → `offline` con reintento. El README incluye la regla de firewall. |
| Las EZVIZ admiten pocas conexiones RTSP simultáneas. | go2rtc comparte una sola conexión RTSP entre todos los consumidores. La app solo abre un peer, y solo con la vista abierta. |
| Sin trickle ICE, la negociación espera a que termine el ICE gathering. En algunas redes eso tarda segundos. | Sin servidores STUN (solo LAN), el gathering de candidatos host es casi inmediato. El timeout de 10s cubre el peor caso. |
| `StrictMode` monta dos veces y puede dejar 2 peers abiertos. | Limpieza en el cleanup del efecto (abort + close). Hay un criterio de aceptación específico. |
| `process.loadEnvFile` falla si no existe `.env`. | El script captura el error e imprime que hay que crear `.env` a partir de `.env.example`. |
| `run-hidden.vbs` con el nuevo argumento rompe el uso actual. | El argumento es opcional, con default `serve`. Se verifica `start-all.bat` completo. |

## Lo que **no** está en este spec

- PTZ por ONVIF.
- Varias cámaras o selector.
- Grabación, snapshots o detección de movimiento.
- Fallback MSE/HLS.
- Autenticación en go2rtc.
- Persistencia del mute.
- fps, bitrate o timestamp en el OSD.
- go2rtc como servicio de Windows o en otra máquina.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
