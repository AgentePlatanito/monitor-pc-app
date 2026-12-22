# Camera (go2rtc, WebRTC y PTZ ONVIF)

Guía de la vista de cámara de seguridad: el stream en vivo, el control PTZ y el zoom digital (specs 07, 08, 09 y 10). Configuración para quien instala: [docs/setup/camara.md](../setup/camara.md).

## Piezas

```text
Navegador ──WebRTC (SDP por POST)──► vite /go2rtc/api/webrtc ──proxy──► go2rtc 127.0.0.1:1984
          ◄────── media UDP/TCP 127.0.0.1:8555 (solo loopback) ─────── go2rtc ◄─RTSP─ cámara :554
Navegador ──POST /api/ptz/{move,stop,home}──► server/ptzPlugin.ts ──SOAP ONVIF──► cámara :80
```

## go2rtc

- `go2rtc.yaml` (versionado, sin credenciales) usa `${…}` que go2rtc expande desde el entorno:
  - `api.listen: "127.0.0.1:1984"`: la config, la lista de streams y la URL RTSP expandida no se alcanzan desde la LAN.
  - `rtsp.listen: "127.0.0.1:8554"`: el restream RTSP queda solo en loopback. La fuente de audio ffmpeg lo vuelve a leer desde ahí.
  - `webrtc.listen: "127.0.0.1:8555"`: el puerto de media WebRTC, también solo en loopback (spec 26). El único navegador que reproduce el stream es el de la propia PC.
  - `webrtc.candidates: ["127.0.0.1:8555"]`: go2rtc sigue ofreciendo como candidatos ICE las IPs de la LAN, donde ya no escucha. Sin este candidato loopback, Camera no conecta.
  - `ffmpeg.bin: '${GO2RTC_FFMPEG_BIN}'`, entre comillas simples: es una ruta de Windows, y las barras invertidas dentro de comillas dobles son escapes YAML (go2rtc descartaría toda la config).
  - Stream `ezviz`: `rtsp://admin:${CAMERA_VERIFICATION_CODE}@${CAMERA_IP}:554/h264` (stream principal, video sin transcodificar) + `ffmpeg:ezviz#audio=opus` (solo audio, a Opus para WebRTC).
- `scripts/start-go2rtc.mjs` (`npm run camera`, y lo que usa `monitor.bat`):
  - Carga `.env` y exige `CAMERA_IP` y `CAMERA_VERIFICATION_CODE`.
  - Exige `bin/go2rtc.exe`. Si falta `bin/ffmpeg.exe`, solo avisa y arranca sin audio.
  - Lanza go2rtc con `go2rtc.yaml`.
  - Pasa `CAMERA_VERIFICATION_CODE` con `encodeURIComponent`: va en el userinfo de la URL, y caracteres como `^` hacen que go2rtc rechace toda la URL RTSP.
- `vite.config.ts` hace proxy **solo** de `/go2rtc/api/webrtc` → `http://127.0.0.1:1984/api/webrtc` (en dev y en preview). El resto de la API de go2rtc queda en loopback.

## Stream (`src/hooks/useCameraStream.ts`)

- Reproduce el stream mientras la card está montada. App solo monta `CameraCard` en la vista Camera, así que fuera de ella no hay conexión.
- `RTCPeerConnection` con transceivers `video` y `audio` en `recvonly`.
- `src/services/go2rtcWebRtc.ts` (`negotiateWebRtc`) no usa trickle ICE:
  1. Espera a que termine la recolección de ICE.
  2. Envía la oferta completa con `POST` a `GO2RTC_WEBRTC_PATH?src=<stream>` (`Content-Type: application/sdp`).
  3. Aplica la respuesta. Un status no 2xx lanza un error.
- **Estados** (`CameraStreamStatus`):
  - `connecting`: estado inicial y en cada reintento.
  - `live`: con el evento `playing` del `<video>`.
  - `offline`:
    - Cuándo: con un fallo de negociación, con `connectionState` en `failed` / `disconnected` / `closed`, o si no hubo `playing` en `CAMERA_CONNECT_TIMEOUT_MS` (10 s).
    - Qué hace: cierra el peer y reintenta a los `CAMERA_RETRY_DELAY_MS` (5 s).
- Devuelve también `hasAudio` (si llegó una pista de audio) y `resolutionLabel` (`<videoHeight>p`, con `loadedmetadata` / `resize`).
- Al desmontar se cierra todo (peer, `AbortController` y timers).
- Constantes en `src/constants/camera.ts` (`GO2RTC_STREAM_NAME = 'ezviz'`).

## Card (`CameraCard.tsx`)

- **Badge:** `LIVE` / `CONNECTING` / `OFFLINE`.
- **`<video>`:** siempre presente, porque el hook se engancha a él al montar. Lleva `autoPlay muted playsInline`.
- **Skeleton en `connecting`:** `.video-feed-container.is-connecting` brilla con un texto `.visually-hidden` "Connecting to camera…" y `aria-busy`. El badge, el OSD y la barra PTZ no cambian.
- **Placeholder `offline`:** `CameraSlash` + "Camera offline — retrying…".
- **OSD:**
  - Arriba a la izquierda: `VITE_CAMERA_NAME / <resolución>`.
  - Arriba a la derecha: el zoom cuando es > 1.
  - Abajo a la derecha: "PTZ error: …".
- **Mute:** solo en `live` con audio. Siempre arranca silenciado (el autoplay no tiene gesto del usuario) y no se persiste.
- **Barra PTZ:** d-pad (arriba / izquierda / Auto Center / derecha / abajo) y zoom (− / nivel / +). Todo está habilitado **solo en `live`**; al salir de `live` se cancela cualquier movimiento.
- **Teclado:**
  - Solo se registra en `live`. Se ignora si el foco está en `INPUT` / `TEXTAREA` / `SELECT` o si hay `Ctrl` / `Meta` / `Alt`.
  - Flechas: mover mientras se mantienen.
  - `H`: Auto Center.
  - `+` / `=` / `NumpadAdd` y `-` / `NumpadSubtract`: zoom.
  - `event.repeat` no repite acciones.
  - Estas teclas viven aquí, no en `useGlobalShortcuts`.

## PTZ

### Cliente (`src/hooks/useCameraPtz.ts`)

- Mantener para mover: el botón captura el puntero (`setPointerCapture`) y para con `pointerup` / `pointercancel` / `lostpointercapture`.
- Mientras se mantiene una dirección, `move` se reenvía cada `PTZ_HEARTBEAT_MS` (1 s) para alimentar el watchdog del servidor. Si la cámara va lenta salta el latido: nunca apila movimientos.
- Una dirección nueva reemplaza a la anterior sin un `stop` intermedio.
- Las peticiones se serializan en una cola, así un `stop` nunca adelanta a un `move` pendiente.
- `stop` va con `keepalive`, para que llegue aunque la pestaña se esté cerrando.
- `blur` de la ventana, la pestaña oculta y el desmontaje paran el movimiento.
- Los errores se muestran `PTZ_ERROR_DISPLAY_MS` (4 s) en el OSD.
- **Auto Center** (`goToCenter` en la card) resetea el zoom digital y llama a `home`.

### Servidor (`server/ptzPlugin.ts`, dev y preview)

- Rutas:
  - `POST /api/ptz/move { direction: 'up' | 'down' | 'left' | 'right' }`.
  - `POST /api/ptz/stop`.
  - `POST /api/ptz/home`.
- **Solo localhost** (`isLocalRequest`, 403 `Camera control is only available on the PC`) y solo POST same-origin (`isSameOriginPost`, 403 si no). Otro sitio abierto en el navegador de la PC no puede mover la cámara.
- El cuerpo se limita a `MAX_BODY_BYTES` (1 KB; uno real ocupa unas decenas de bytes): más allá no se guarda nada y responde 413 `{ error: 'Body too large' }` sin mover la cámara.
- Respuestas: 204, 400 (dirección inválida), 405, 413, 502 `{ error }` (fallo de la cámara) y 503 `{ error: 'PTZ not configured' }` (faltan `CAMERA_IP` o el código).
- Credenciales:
  - `CAMERA_IP`, `CAMERA_VERIFICATION_CODE` y `CAMERA_ONVIF_PORT` (por defecto 80), desde `loadEnv`. Nunca salen del proceso Node.
  - El usuario ONVIF es `admin`.
- Movimiento:
  - Velocidad fija `PTZ_SPEED = 0.5`, como vector pan / tilt.
  - **Watchdog** `PTZ_WATCHDOG_MS` (3 s): cada `move` lo rearma, y si no llega otro `move` ni un `stop` (pointerup perdido, pestaña cerrada, red caída), hace `Stop` solo.
- `home` para antes cualquier movimiento activo y va al preset `PTZ_CENTER_PRESET_TOKEN = '1'`.
  - Ese preset es el "default" configurado en la app de EZVIZ: su nombre queda en la nube de EZVIZ, y por ONVIF solo se ve como un preset sin nombre con ese token.
  - No hay fallback a Home position: la cámara acepta `GotoHomePosition` sin moverse.
- `server/onvifClient.ts` es un cliente ONVIF mínimo:
  - Sobres SOAP 1.2 armados a mano sobre `fetch`.
  - WS-Security UsernameToken (PasswordDigest) con `node:crypto`, con el desfase de reloj de la cámara compensado.
  - Busca tags por nombre local, porque los prefijos cambian entre fabricantes.
  - Sesión perezosa (perfil y XAddr de PTZ) y timeout `ONVIF_REQUEST_TIMEOUT_MS` (5 s).
  - `OnvifError` lleva mensajes cortos para el OSD, nunca la contraseña.
  - Nunca se importa desde `src/`.

## Zoom digital (`src/hooks/useCameraZoom.ts`, spec 10)

- Solo en el cliente: `transform: scale(zoom)` sobre el `<video>`, centrado y recortado por el contenedor. Nunca llega a la cámara.
- De `CAMERA_ZOOM_MIN` (1) a `CAMERA_ZOOM_MAX` (4) en pasos de `CAMERA_ZOOM_STEP` (0.5).
- Vuelve a 1x al salir de `live`, en cada montaje y con Auto Center. No se persiste.

## Seguridad

- Nada escucha en la LAN: Vite (5173 / 4173), go2rtc (1984, 8554, 8555) y el proxy `/go2rtc/api/webrtc` están solo en `127.0.0.1`, detrás del guard global `localhostOnlyPlugin`. Ver el video o mover la cámara exige un proceso en la propia PC.
- Por eso no hay autenticación propia del video ni del PTZ. El acceso desde la LAN, si llega, irá en otro spec y con autenticación.
- Las credenciales y la URL RTSP nunca llegan al navegador.
