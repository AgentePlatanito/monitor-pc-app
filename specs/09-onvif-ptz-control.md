# 09 — Control PTZ de la cámara EZVIZ por ONVIF

**Estado:** Implementado
**Depende de:** SPEC 08
**Fecha:** 2026-10-11

**Objetivo:** Hacer funcionales el d-pad y el botón "Auto Center" de `CameraCard` mediante un middleware de Vite que habla ONVIF (SOAP + WS-Security) con la cámara EZVIZ CS-H8C. Se quita el grupo de zoom, porque la cámara tiene lente fijo.

## Alcance

**Incluido:**
- **Middleware PTZ como plugin de Vite (`server/ptzPlugin.ts`):**
  - Se registra en `vite.config.ts` con `configureServer` y `configurePreviewServer`, así funciona igual con `npm run dev` y con `npm run serve` (lo que usa `start-all.bat`).
  - Lee `CAMERA_IP`, `CAMERA_VERIFICATION_CODE` y `CAMERA_ONVIF_PORT` con `loadEnv(mode, process.cwd(), '')`. Corren solo en Node y nunca llegan al bundle.
  - Si falta `CAMERA_IP` o `CAMERA_VERIFICATION_CODE`, las rutas responden `503 { error: "PTZ not configured" }` y Vite arranca igual.
  - Rutas (todas `POST`, same-origin, sin CORS):
    - `/api/ptz/move` con body `{ "direction": "up" | "down" | "left" | "right" }` → `ContinuousMove`.
    - `/api/ptz/stop` → `Stop` (pan/tilt).
    - `/api/ptz/home` → `GotoHomePosition`.
  - Respuestas: `204` si todo sale bien. `400` si la dirección no es válida. `502 { error: string }` si la cámara falla o no responde. `503` si no está configurado.
  - Timeout de 5s por request SOAP (`AbortSignal.timeout`).
  - **Watchdog en el servidor:** cada `move` reinicia un timer de 3s. Si no llega otro `move` ni un `stop` en ese tiempo, el plugin manda `Stop` por su cuenta. Así la cámara no queda girando si se pierde el `pointerup` o se corta la red.
- **Cliente ONVIF mínimo propio (`server/onvifClient.ts`), sin dependencias npm:**
  - `fetch` + sobres SOAP 1.2 armados a mano. El XML de respuesta se parsea con regex o búsqueda de tags (solo hacen falta tokens y XAddrs).
  - WS-Security UsernameToken con `PasswordDigest`: `Base64(SHA1(nonce + created + password))`, con `node:crypto`. Usuario fijo `admin`, contraseña `CAMERA_VERIFICATION_CODE` sin encodear.
  - Inicialización perezosa (en el primer comando) y cacheada en memoria del proceso:
    1. `GetSystemDateAndTime` (sin autenticación) para calcular el desfase de reloj de la cámara. `created` se genera con ese desfase.
    2. `GetCapabilities` en `http://{CAMERA_IP}:{CAMERA_ONVIF_PORT}/onvif/device_service` para obtener los XAddr de Media y PTZ.
    3. `GetProfiles` (Media) y elegir el primer perfil que tenga `PTZConfiguration`. Su `token` es el `ProfileToken`.
  - Operaciones expuestas: `continuousMove(pan, tilt)`, `stop()`, `gotoHome()`.
  - Si una operación falla, se invalida la caché y se reinicializa en el siguiente comando (por ejemplo, si la cámara se reinició).
  - Los SOAP Faults se convierten en un mensaje corto, por ejemplo `"Home position not supported"` o `"Authentication failed"`. Se loguean en la terminal con prefijo `[ptz]`, sin la contraseña.
- **Hook `useCameraPtz` (`src/hooks/useCameraPtz.ts`):**
  - Expone `startMove(direction)`, `stopMove()`, `goHome()` y `error: string | null`.
  - Mientras hay un movimiento activo, reenvía `POST /api/ptz/move` cada 1s (heartbeat del watchdog de 3s).
  - `stopMove` cancela el heartbeat y hace `POST /api/ptz/stop`. Si no hay movimiento activo, no hace nada.
  - Un nuevo `startMove` con otra dirección reemplaza al anterior, sin `stop` intermedio.
  - Hace `stopMove` en `window` `blur`, en `visibilitychange` a hidden y al desmontar.
  - Si un request falla, `error` toma el mensaje del servidor (o `"Camera not responding"` si falla la red) durante 4s y después vuelve a `null`. El heartbeat se detiene.
- **Cambios en `CameraCard`:**
  - D-pad: `onPointerDown` → `setPointerCapture` + `startMove(dir)`. `onPointerUp`, `onPointerCancel` y `onLostPointerCapture` → `stopMove()`. Funciona con mouse y touch.
  - "Auto Center": `onClick` → `goHome()`.
  - Los 5 botones están `disabled` mientras `status !== 'live'`. Si el stream sale de `live` con un movimiento activo, se llama `stopMove()`.
  - Se elimina el grupo "Zoom / Lens" (markup, imports de `MagnifyingGlassMinus`/`MagnifyingGlassPlus` y CSS de `.zoom-controls`).
  - **Teclado:** mientras la vista de cámara está montada y `status === 'live'`:
    - `keydown` de `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight` → `startMove` (se ignora `e.repeat` y se hace `preventDefault`).
    - `keyup` de la misma flecha → `stopMove`.
    - `h`/`H` → `goHome`.
    - Se ignora si el foco está en un `input`, `textarea` o `select`.
  - El botón activo por teclado muestra el mismo estilo que `:active` (clase `.is-pressed`).
- **OSD de error PTZ:** `.cam-osd-bottom-right` en rojo (`#ff4d6d`) con el texto `PTZ error: {error}`. Se muestra solo mientras `error !== null`. El badge y el video no cambian.
- **Variables de entorno (`.env.example`):** `CAMERA_ONVIF_PORT=80` (solo servidor), con un comentario: "puerto ONVIF de la cámara (ver ONVIF Device Manager)".
- **`tsconfig.node.json`:** `include` agrega `server/**/*.ts`.
- **README:** subsección "PTZ (ONVIF)" dentro de "Security camera (go2rtc)":
  - Activar ONVIF en la app EZVIZ.
  - Verificar con ONVIF Device Manager.
  - `CAMERA_ONVIF_PORT`.
  - Atajos de teclado.
  - Aviso de que cualquiera en la LAN puede mover la cámara.

**No incluido (fuera de este spec):**
- Zoom óptico o digital.
- Presets (guardar/ir a posiciones), patrullas o tracking automático.
- Slider o selector de velocidad (la velocidad es fija en código).
- Configurar o guardar la Home position desde la app (se usa la que tenga la cámara).
- Autenticación o control de acceso para mover la cámara.
- WS-Discovery (la IP y el puerto vienen de `.env`).
- Varias cámaras.
- Cambios en el stream de video, go2rtc, `go2rtc.yaml` o los scripts `.bat`/`.vbs`.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

```ts
// src/types/camera.ts — se agrega
export type PtzDirection = 'up' | 'down' | 'left' | 'right';
```

```ts
// src/constants/camera.ts — se agrega
export const PTZ_API_BASE = '/api/ptz';
export const PTZ_HEARTBEAT_MS = 1000;   // reenvío de move mientras se mantiene presionado
export const PTZ_ERROR_DISPLAY_MS = 4000;
```

```ts
// server/onvifClient.ts — NUEVO
export interface OnvifConfig { host: string; port: number; username: string; password: string; }
export function createOnvifClient(config: OnvifConfig): {
  continuousMove(pan: number, tilt: number): Promise<void>; // -1..1 cada eje
  stop(): Promise<void>;
  gotoHome(): Promise<void>;
};
```

```ts
// server/ptzPlugin.ts — NUEVO
export const PTZ_SPEED = 0.5;            // velocidad fija ONVIF (0..1)
export const PTZ_WATCHDOG_MS = 3000;     // Stop automático sin heartbeat
export const ONVIF_REQUEST_TIMEOUT_MS = 5000;
export function ptzPlugin(env: Record<string, string>): Plugin;
// Mapeo dirección → (pan, tilt): up (0, +S), down (0, -S), left (-S, 0), right (+S, 0)
```

```ts
// src/hooks/useCameraPtz.ts — NUEVO
export function useCameraPtz(): {
  startMove(direction: PtzDirection): void;
  stopMove(): void;
  goHome(): void;
  error: string | null;
  activeDirection: PtzDirection | null; // para .is-pressed
};
```

```ts
// vite.config.ts — pasa a la forma con mode
export default defineConfig(({ mode }) => ({
  plugins: [react(), ptzPlugin(loadEnv(mode, process.cwd(), ''))],
  // server/preview sin cambios (proxy go2rtc del spec 08)
}));
```

No hay persistencia. La caché de la sesión ONVIF (desfase de reloj, XAddrs, `ProfileToken`) vive en memoria del proceso de Vite y se pierde al reiniciarlo.

## Plan de implementación

1. **Cliente ONVIF.**
   - Crear `server/onvifClient.ts` (WS-Security, `GetSystemDateAndTime`, `GetCapabilities`, `GetProfiles`, `ContinuousMove`, `Stop`, `GotoHomePosition`).
   - Agregar `server/**/*.ts` al `include` de `tsconfig.node.json`.
   - Todavía no se usa. Prueba: `npm run build` compila.
2. **Plugin PTZ.**
   - Crear `server/ptzPlugin.ts`: rutas, validación, watchdog y mapeo de dirección.
   - Registrarlo en `vite.config.ts` con `loadEnv`.
   - Agregar `CAMERA_ONVIF_PORT=80` a `.env.example`.
   - Prueba manual: con `npm run dev`, `curl -X POST localhost:5173/api/ptz/move -H "Content-Type: application/json" -d '{"direction":"left"}'` mueve la cámara, que se detiene sola a los ~3s. `/api/ptz/home` la centra.
3. **Tipos, constantes y hook.** Agregar `PtzDirection` y las constantes, y crear `src/hooks/useCameraPtz.ts`. Todavía no se usa.
4. **`CameraCard` con PTZ.**
   - Handlers de puntero en el d-pad y `onClick` en "Auto Center".
   - `disabled` fuera de `live`.
   - Quitar el grupo de zoom.
   - OSD de error.
   - Actualizar el comentario "PTZ visual only".
5. **Teclado.** Listeners `keydown`/`keyup` en `CameraCard` (o dentro del hook, con un flag `enabled`) y clase `.is-pressed`.
6. **CSS en `App.css`.**
   - `.cam-osd-bottom-right` y `.cam-osd-error`.
   - `.btn-ptz:disabled` (opacidad 0.35, `cursor: not-allowed`, sin feedback `:active`).
   - `.btn-ptz.is-pressed` igual a `:active`.
   - `touch-action: none` en `.btn-ptz`.
   - Eliminar `.zoom-controls`.
7. **README:** subsección "PTZ (ONVIF)".

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] Buscar el código de verificación en `dist/` no da resultados.
- [ ] Con la vista en LIVE, mantener presionada cada flecha del d-pad mueve la cámara en esa dirección, y al soltar se detiene en menos de 1s.
- [ ] Lo mismo funciona por touch desde un celular en la LAN (`http://<ip-pc>:4173`).
- [ ] Mantener presionado más de 5s mueve la cámara sin cortes (el heartbeat mantiene el movimiento).
- [ ] Arrastrar el puntero fuera del botón antes de soltar detiene el movimiento.
- [ ] Cambiar de pestaña o de ventana con un movimiento activo lo detiene.
- [ ] Un `POST /api/ptz/move` aislado (curl, sin heartbeat) hace que la cámara se detenga sola en unos 3s.
- [ ] Clic en "Auto Center" lleva la cámara a su Home position.
- [ ] Con la vista abierta y en LIVE, mantener `←`/`→`/`↑`/`↓` mueve la cámara y soltar la detiene. `H` la centra. El botón correspondiente se ve presionado.
- [ ] Mantener una flecha del teclado no genera más de un `POST /api/ptz/move` por segundo en la pestaña Network.
- [ ] En CONNECTING y OFFLINE los 5 botones se ven deshabilitados, y ni el clic ni el teclado generan requests a `/api/ptz`.
- [ ] El grupo "Zoom / Lens" no aparece y el sidebar queda solo con el d-pad.
- [ ] Con un `CAMERA_ONVIF_PORT` incorrecto, al presionar una flecha aparece "PTZ error: …" abajo a la derecha del visor durante unos 4s y luego desaparece. El video sigue en vivo.
- [ ] Con `CAMERA_IP` vacío, Vite arranca, `/api/ptz/move` responde 503 y la app muestra el error en el OSD.
- [ ] `POST /api/ptz/move` con `{"direction":"diagonal"}` responde 400.
- [ ] La terminal de Vite loguea los errores con el prefijo `[ptz]` y no imprime la contraseña.
- [ ] Al volver al dashboard con un movimiento activo, la cámara se detiene.
- [ ] El video, el mute, el badge y los reintentos del spec 08 se comportan igual que antes.
- [ ] En 1920×720, ~1000px y ~375px, el sidebar PTZ no desborda y no hay scroll horizontal.

## Decisiones tomadas y descartadas

- **Sí: middleware como plugin de Vite.** Decisión explícita del usuario. La app ya se sirve con Vite (`dev` y `preview`), así que no suma procesos, puertos ni cambios en los `.bat`. Es same-origin y las credenciales quedan en Node.
- **No: script Node aparte ni meterlo en `npm run camera`.** Sería un proceso más que arrancar y matar, o acoplaría el PTZ al arranque de go2rtc.
- **No: go2rtc para PTZ.** go2rtc no expone control PTZ.
- **Sí: SOAP propio mínimo, sin el paquete `onvif`.** Decisión explícita del usuario. Solo hacen falta 6 operaciones, y sigue la línea del spec 08 (WebRTC sin librerías). El paquete `onvif` es viejo, basado en callbacks y con más dependencias.
- **Sí: `GetSystemDateAndTime` para corregir el desfase de reloj.** El digest de WS-Security incluye `Created`, y las cámaras rechazan tokens con desfase grande. Es barato y evita un fallo de autenticación difícil de diagnosticar.
- **Sí: mantener presionado (ContinuousMove + Stop).** Decisión explícita del usuario. Es lo que soporta la EZVIZ (no se asume `RelativeMove`).
- **Sí: heartbeat de 1s en el cliente + watchdog de 3s en el servidor.** Si se pierde el `pointerup` o la red, la cámara no queda girando. No se depende del parámetro `Timeout` de `ContinuousMove`, que muchas EZVIZ ignoran.
- **Sí: "Auto Center" = `GotoHomePosition`.** Decisión explícita del usuario. Si no está soportado, se muestra el error en el OSD.
- **No: zoom.** El CS-H8C tiene lente fijo de 4 mm, sin zoom óptico, y el usuario no quiere zoom digital. Se quita el grupo del sidebar para no dejar botones muertos.
- **Sí: usuario `admin` + `CAMERA_VERIFICATION_CODE` + `CAMERA_ONVIF_PORT` (default 80).** Decisión explícita del usuario. Ya se verificó con ONVIF Device Manager usando esas credenciales.
- **Sí: error en un OSD temporal (4s), abajo a la derecha.** Decisión explícita del usuario. No tapa el mute (abajo a la izquierda) ni cambia el badge, que refleja el video.
- **Sí: botones habilitados solo en LIVE.** Decisión explícita del usuario. Mover a ciegas no tiene sentido.
- **Sí: velocidad fija `PTZ_SPEED = 0.5` en el plugin.** Decisión explícita del usuario. Se cambia editando el código.
- **Sí: flechas del teclado y `H`.** Decisión explícita del usuario. Solo actúan con la vista de cámara montada y en LIVE.
- **Sí: sin control de acceso.** Decisión explícita del usuario. Es el mismo nivel de acceso que el video del spec 08, y queda documentado en el README.
- **Sí: código del servidor en `server/`, incluido en `tsconfig.node.json`.** Separa el código Node del bundle del navegador (`src/`) y `tsc -b` lo type-checkea.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| La cámara queda girando si se pierde el `stop` (pestaña cerrada, red caída). | Watchdog de 3s en el servidor, más `stop` en `blur`, en `visibilitychange` y al desmontar. |
| El puerto ONVIF del H8C no es 80. | Es configurable con `CAMERA_ONVIF_PORT`. El README indica leerlo en ONVIF Device Manager. El error se ve en el OSD. |
| El H8C no tiene Home position configurada o no soporta `GotoHomePosition`. | El SOAP Fault se muestra como "PTZ error: Home position not supported". El resto del PTZ sigue funcionando. |
| El reloj de la cámara está desfasado y rechaza el digest. | Se calcula el desfase con `GetSystemDateAndTime` antes de autenticar. |
| Las respuestas SOAP varían de forma (namespaces y prefijos distintos). | El parseo busca por nombre local del tag, ignorando el prefijo. Solo se extraen XAddrs y el token. |
| Los requests concurrentes de heartbeat se acumulan si la cámara responde lento. | El cliente no envía otro `move` si el anterior sigue pendiente. El timeout es de 5s por SOAP. |
| La app se sirve sin Vite: las rutas `/api/ptz` no existen. | Es el mismo riesgo que el proxy del spec 08: `start-all.bat` usa `vite preview`. El error se ve en el OSD. |
| Cualquiera en la LAN puede mover la cámara. | Aceptado por el usuario. Queda documentado en el README. Si hace falta login, va en otro spec. |

## Lo que **no** está en este spec

- Zoom (óptico o digital).
- Presets, patrullas o tracking.
- Velocidad configurable.
- Configurar la Home position desde la app.
- Autenticación o control de acceso.
- WS-Discovery.
- Varias cámaras.
- Cambios en go2rtc o en el stream de video.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
