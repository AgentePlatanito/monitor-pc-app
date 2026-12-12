# Cámara de seguridad (go2rtc + ONVIF)

La vista **Camera** reproduce en vivo una cámara EZVIZ por WebRTC. El navegador no habla RTSP, así que [go2rtc](https://github.com/AlexxIT/go2rtc) corre en la **misma PC** que la app y convierte el RTSP de la cámara a WebRTC sin transcodificar el video. Es opcional: sin cámara, la vista muestra "Camera offline — retrying…" y el resto de la app funciona igual.

Detalle técnico (estados, PTZ, watchdog): [docs/architecture/camara.md](../architecture/camara.md).

## 1. Binarios en `bin/`

La carpeta `bin/` está en `.gitignore`: los binarios se descargan a mano.

- **go2rtc:** descarga `go2rtc_win64.zip` (Windows amd64) desde las [releases de go2rtc](https://github.com/AlexxIT/go2rtc/releases) y copia `go2rtc.exe` a `bin/go2rtc.exe`.
- **ffmpeg** (opcional, para el audio): descarga un build de Windows (por ejemplo, de [gyan.dev](https://www.gyan.dev/ffmpeg/builds/)) y copia `ffmpeg.exe` a `bin/ffmpeg.exe`. Sin ffmpeg el video funciona igual, pero sin sonido y sin botón de mute.

## 2. Variables en `.env`

Completa en `.env` (a partir de `.env.example`) las variables de la cámara. `CAMERA_*` son solo del lado servidor: no llevan prefijo `VITE_` y nunca llegan al bundle.

```env
CAMERA_IP=192.168.1.50
CAMERA_VERIFICATION_CODE=ABCDEF
CAMERA_ONVIF_PORT=80
VITE_CAMERA_NAME=CAM-01 [ENTRADA]
```

- `CAMERA_VERIFICATION_CODE` es el código de verificación de 6 letras de la etiqueta de la cámara (también es la contraseña RTSP del usuario `admin`).
- `CAMERA_ONVIF_PORT` (opcional, 80 por defecto) es el puerto ONVIF para el PTZ.
- `VITE_CAMERA_NAME` (opcional) es el nombre que muestra el OSD del visor.

`go2rtc.yaml` se commitea sin credenciales: usa `${CAMERA_IP}` y `${CAMERA_VERIFICATION_CODE}`, que go2rtc toma del entorno.

## 3. Arrancar y verificar

```bash
npm run camera
```

El script valida `.env` y los binarios, y lanza go2rtc. Para verificar, abre `http://localhost:1984` **desde la misma PC** (la API de go2rtc solo escucha en `127.0.0.1`): el stream `ezviz` debe aparecer en la lista y reproducirse.

En el uso diario, `scripts\monitor.bat start` arranca go2rtc oculto junto con el dashboard, y `scripts\monitor.bat stop` lo detiene (ver [monitor-bat.md](monitor-bat.md)).

La app llega a go2rtc a través del proxy de Vite (`/go2rtc/api/webrtc`), que existe en `npm run dev`, `npm run preview` y `npm run serve`. Si `dist/` se sirve con otro servidor estático, la cámara queda siempre en `offline`.

## Requisitos de la cámara

- **RTSP habilitado** (en la app EZVIZ: Configuración → LAN Live View / RTSP).
- **Cifrado de imagen desactivado** ("Image Encryption" / "Video Encryption"). Con el cifrado activo, el RTSP no entrega video.
- **Códec H.264.** WebRTC no decodifica H.265 en la mayoría de los navegadores.

## Firewall de Windows

Para que otros dispositivos de la LAN reciban el video, abre el puerto WebRTC **8555 (TCP y UDP), solo en el perfil privado**. Desde PowerShell como administrador:

```powershell
New-NetFirewallRule -DisplayName "go2rtc WebRTC (TCP)" -Direction Inbound -Protocol TCP -LocalPort 8555 -Action Allow -Profile Private
New-NetFirewallRule -DisplayName "go2rtc WebRTC (UDP)" -Direction Inbound -Protocol UDP -LocalPort 8555 -Action Allow -Profile Private
```

El puerto 1984 **no** necesita regla: solo escucha en loopback. El restream RTSP de go2rtc (8554) también escucha solo en loopback (lo usa ffmpeg para el audio).

## PTZ (ONVIF)

El d-pad del visor mueve la cámara por ONVIF: se mantiene presionada una flecha para girar y se suelta para detener. Los botones solo se habilitan con el stream en LIVE.

**Auto Center.** El botón central del d-pad (o `H`) lleva la cámara al preset **`default`** de la app de EZVIZ y deja el zoom digital en 1x. El preset se crea y se actualiza solo desde la app; el dashboard no guarda ni modifica posiciones. Como la app guarda el nombre en la nube de EZVIZ, por ONVIF la cámara expone ese preset **sin nombre, con el token `1`**, así que el dashboard hace `GotoPreset` al token `1` (`PTZ_CENTER_PRESET_TOKEN` en `server/ptzPlugin.ts`). Si cambias la posición del `default` en la app, Auto Center usa la nueva sin reiniciar nada. Si el token `1` no existe, aparece el error de la cámara en el visor ("PTZ error: …").

**Zoom digital.** El grupo "Zoom" del sidebar (y las teclas `+`/`-`) amplía el video de 1x a 4x en pasos de 0.5x, siempre hacia el centro de la imagen. Es un recorte del video en el navegador: **no mueve la cámara ni envía nada por ONVIF**. Con zoom mayor a 1x el nivel se muestra arriba a la derecha del visor. No se guarda: vuelve a 1x al salir de la vista o si el stream deja de estar en LIVE.

El control lo hace un middleware de Vite (`server/ptzPlugin.ts`) que habla SOAP con la cámara desde Node, así que existe en `npm run dev` y en `vite preview`, igual que el proxy de go2rtc. Usa el usuario `admin` y `CAMERA_VERIFICATION_CODE` como contraseña; no hace falta otra credencial.

1. **Activar ONVIF** en la app EZVIZ (Configuración → LAN Live View / ONVIF). Algunos modelos piden definir ahí la contraseña ONVIF: usa el mismo código de verificación.
2. **Verificar con [ONVIF Device Manager](https://sourceforge.net/projects/onvifdm/)** desde la PC: la cámara debe aparecer, aceptar `admin` + código de verificación y responder al control PTZ. Ahí también se ve el puerto ONVIF de la cámara.
3. **Configurar el puerto** en `.env` si no es el 80 (`CAMERA_ONVIF_PORT`, también solo del lado servidor).

Si falta `CAMERA_IP` o `CAMERA_VERIFICATION_CODE`, las rutas `/api/ptz/*` responden 503 y Vite arranca igual. Los errores (puerto incorrecto, autenticación, preset inexistente) se muestran unos segundos abajo a la derecha del visor como `PTZ error: …` y se loguean en la terminal de Vite con el prefijo `[ptz]`. Como red de seguridad, si la cámara deja de recibir comandos de movimiento durante 3 s (pestaña cerrada, red caída), el servidor la detiene solo.

## Atajos de teclado

Con la vista de cámara abierta y en LIVE:

| Tecla | Acción |
| --- | --- |
| `←` `→` `↑` `↓` (mantener) | Mover la cámara en esa dirección; al soltar se detiene |
| `H` | Ir al preset `default` (y volver el zoom a 1x) |
| `+` / `=` / `+` del teclado numérico | Zoom digital: acercar |
| `-` / `-` del teclado numérico | Zoom digital: alejar |

Con Ctrl, Alt o Cmd presionados los atajos se ignoran (Ctrl+`+` sigue siendo el zoom del navegador).

> ⚠️ **Sin control de acceso:** cualquier dispositivo de la LAN que pueda abrir el dashboard puede ver el video y mover la cámara. No expongas el puerto de Vite fuera de la red local.
