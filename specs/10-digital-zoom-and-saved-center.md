# 10 — Zoom digital y Auto Center al preset "default"

**Estado:** Implementado
**Depende de:** SPEC 09
**Fecha:** 2026-10-11

**Objetivo:** Agregar a `CameraCard` un zoom digital (1x–4x, CSS) con botones y teclado, y hacer que "Auto Center" lleve la cámara al preset `default` que el usuario configuró desde la app de EZVIZ. El dashboard no guarda posiciones: solo lee el preset de la cámara.

## Por qué existe este spec

- En el SPEC 09, "Auto Center" llama a `GotoHomePosition`. La cámara responde OK pero no se mueve, porque nunca se guardó una Home position. El usuario ya definió su centro desde la app de EZVIZ como un preset llamado `default`.
- Por ONVIF (`GetPresets`), la cámara expone ese preset **sin nombre y con el token `1`**: la app guarda el nombre en la nube de EZVIZ, no en la cámara. Verificado con la cámara real.
- El SPEC 09 quitó el zoom porque el CS-H8C tiene lente fijo. Ahora se quiere zoom **digital** en el navegador, sin tocar la cámara.

## Alcance

**Incluido:**
- **Cliente ONVIF (`server/onvifClient.ts`):**
  - Nueva: `gotoPreset(token)` → `GotoPreset`.
  - Se elimina `gotoHome()` (`GotoHomePosition`), que queda sin uso.
- **Plugin PTZ (`server/ptzPlugin.ts`):**
  - La ruta existente `POST /api/ptz/home` (ir al centro) cambia:
    1. Cancela el watchdog y, si había un movimiento activo, manda `Stop`.
    2. `GotoPreset` con el token `1` (constante `PTZ_CENTER_PRESET_TOKEN`) → `204`.
    3. Si la cámara responde un Fault (por ejemplo, el token no existe) → `502 { error }` con el mensaje de la cámara, como el resto de las rutas. **No** hay respaldo a `GotoHomePosition`.
  - No hay rutas nuevas. El dashboard nunca llama a `SetPreset` ni a `SetHomePosition`.
- **Hook `useCameraPtz`:** sin cambios respecto al SPEC 09 (`goHome()` sigue llamando a `POST /api/ptz/home`; los errores salen en el OSD de error existente).
- **Hook nuevo `useCameraZoom(enabled)` (`src/hooks/useCameraZoom.ts`):**
  - Estado `zoom: number`, inicial `1`.
  - `zoomIn()` / `zoomOut()` suman o restan `0.5`, limitado a `[1, 4]`.
  - `resetZoom()` vuelve a `1`.
  - `canZoomIn` / `canZoomOut` para deshabilitar los botones en los límites.
  - Cuando `enabled` pasa a `false`, el zoom vuelve a `1`. No se persiste: al abrir la vista siempre arranca en 1x.
- **Zoom digital en el visor:**
  - `<video>` con `style={{ transform: \`scale(${zoom})\` }}` y `transform-origin: center`. El contenedor ya tiene `overflow: hidden`.
  - Siempre zoom al centro. No hay pan digital ni arrastre.
  - Transición CSS corta (`transform 150ms ease-out`).
  - Con `zoom > 1`, se muestra un OSD `.cam-osd-top-right` con el nivel (`"2.5x"`). Con `1x` no se muestra.
- **Grupo "Zoom" en el sidebar (`CameraCard`):**
  - Debajo del d-pad, con título `Zoom`.
  - Botones `MagnifyingGlassMinus` (Zoom out) y `MagnifyingGlassPlus` (Zoom in), con el markup y el CSS `.zoom-controls` que el SPEC 09 había quitado.
  - Entre los dos botones, el nivel actual (`1x`, `1.5x`, …).
  - `disabled` cuando `status !== 'live'` o cuando se llega al límite (`!canZoomIn` / `!canZoomOut`).
- **Botón "Auto Center":**
  - Un clic (o Enter/Space con foco) → "ir al centro": `resetZoom()` + `goHome()`.
  - Mismo `title`/`aria-label` que en el SPEC 09 (`"Auto Center"`).
- **Teclado (mientras la vista está montada y `status === 'live'`, mismas reglas de foco y modificadores del SPEC 09):**
  - `h` / `H` → "ir al centro" (`resetZoom()` + `goHome()`).
  - `+`, `=` o `NumpadAdd` → `zoomIn()`. `-` o `NumpadSubtract` → `zoomOut()`. Se ignora `e.repeat` y se hace `preventDefault`.
  - Ctrl/Meta/Alt siguen ignorados (Ctrl+`+` sigue siendo el zoom del navegador).
- **README:** actualizar la subsección "PTZ (ONVIF)":
  - Auto Center va al preset `default` creado desde la app de EZVIZ; el dashboard no lo modifica.
  - Nuevos atajos: `+`/`-` para el zoom.
  - El zoom es digital (recorte del video) y no mueve la cámara.

**No incluido (fuera de este spec):**
- Zoom óptico o por ONVIF.
- Pan digital (arrastrar el video con zoom), zoom hacia el cursor, rueda del mouse o pinch en touch.
- Persistir el nivel de zoom (localStorage).
- Guardar, sobrescribir o borrar presets o la Home position desde el dashboard (se hace en la app de EZVIZ).
- Elegir otro preset distinto de `default`, lista de presets o patrullas.
- AbsoluteMove o "centro mecánico" (pan 0 / tilt 0).
- Cambios en el stream de video, go2rtc o los scripts `.bat`/`.vbs`.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

```ts
// src/constants/camera.ts — se agrega
export const CAMERA_ZOOM_MIN = 1;
export const CAMERA_ZOOM_MAX = 4;
export const CAMERA_ZOOM_STEP = 0.5;
```

```ts
// server/onvifClient.ts — interfaz del cliente
gotoPreset(token: string): Promise<void>; // NUEVO
// gotoHome() se elimina
```

```ts
// server/ptzPlugin.ts — se agrega
export const PTZ_CENTER_PRESET_TOKEN = '1'; // el "default" de la app de EZVIZ
// Rutas: POST /api/ptz/move | stop | home (sin cambios)
```

```ts
// src/hooks/useCameraZoom.ts — NUEVO
export function useCameraZoom(enabled: boolean): {
  zoom: number;              // 1..4, pasos de 0.5
  zoomIn(): void;
  zoomOut(): void;
  resetZoom(): void;
  canZoomIn: boolean;
  canZoomOut: boolean;
};
```

**Persistencia:**
- El centro vive **en la cámara** como el preset `default`, administrado desde la app de EZVIZ. El dashboard solo hace `GotoPreset` al token `1`.
- El zoom no se persiste.

## Plan de implementación

1. **Cliente ONVIF.** Agregar `gotoPreset` en `server/onvifClient.ts`; quitar `gotoHome`. Prueba: `npm run build` compila.
2. **Plugin PTZ.**
   - Nueva lógica de `/api/ptz/home`: `Stop` si había movimiento y `GotoPreset` al token `1`.
   - Prueba manual con curl: mover la cámara, `POST /api/ptz/home` → 204 y vuelve al preset `default`.
3. **Hook de zoom.** Crear `src/hooks/useCameraZoom.ts` y las constantes `CAMERA_ZOOM_*`.
4. **Zoom en `CameraCard`.**
   - `transform: scale()` en el `<video>`.
   - Grupo "Zoom" en el sidebar con el nivel.
   - OSD `.cam-osd-top-right`.
   - Teclas `+`/`=`/`NumpadAdd` y `-`/`NumpadSubtract`.
5. **Auto Center en `CameraCard`.**
   - "Ir al centro" = `resetZoom()` + `goHome()`, desde el botón y la tecla `h`.
   - Actualizar el comentario de cabecera del componente.
6. **CSS en `App.css`.**
   - Restaurar `.zoom-controls` y agregar `.zoom-level`.
   - `.video-feed` con `transform-origin: center` y la transición.
   - `.cam-osd-top-right`.
7. **README:** actualizar la subsección "PTZ (ONVIF)".

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] Con la vista en LIVE, `+` en el sidebar acerca el video en pasos de 0.5x hasta 4x. En 4x el botón se deshabilita.
- [ ] `−` aleja hasta 1x. En 1x el botón se deshabilita.
- [ ] El zoom se aplica al centro de la imagen. El video no se sale del contenedor ni aparecen barras de scroll.
- [ ] Con zoom > 1x aparece el nivel (ej. `2.5x`) arriba a la derecha del visor. En 1x no aparece.
- [ ] `+`, `=` y `NumpadAdd` acercan. `-` y `NumpadSubtract` alejan. Ctrl+`+` sigue haciendo el zoom del navegador.
- [ ] El zoom digital no genera ningún request a `/api/ptz` (se verifica en la pestaña Network).
- [ ] Mover la cámara y hacer clic en Auto Center: la cámara va a la posición del preset `default` y el zoom vuelve a 1x.
- [ ] `h` hace lo mismo que el botón. Enter o Space sobre Auto Center con foco también.
- [ ] Cambiar el preset `default` desde la app de EZVIZ (sin reiniciar Vite) y hacer clic en Auto Center: la cámara va a la nueva posición.
- [ ] El dashboard nunca llama a `SetPreset` ni `SetHomePosition`: no crea ni modifica presets en la cámara.
- [ ] Si `GotoPreset` falla, aparece "PTZ error: …" en el OSD y la cámara no se mueve.
- [ ] En CONNECTING y OFFLINE, los botones de zoom y Auto Center se ven deshabilitados, y ni clic ni teclado tienen efecto.
- [ ] Si el stream sale de LIVE con zoom > 1x, al volver a LIVE el zoom está en 1x.
- [ ] Al volver al dashboard y abrir la cámara de nuevo, el zoom arranca en 1x.
- [ ] El d-pad, el heartbeat, el watchdog y el mute del SPEC 09 se comportan igual que antes.
- [ ] Mover la cámara con el d-pad y, sin soltar, presionar `h`: el movimiento se detiene y la cámara va al preset.
- [ ] En 1920×720, ~1000px y ~375px, el sidebar con d-pad + zoom no desborda y no hay scroll horizontal.

## Decisiones tomadas y descartadas

- **Sí: zoom digital con `transform: scale()` en el `<video>`.** Decisión explícita del usuario. El CS-H8C tiene lente fijo, así que es la única opción real. No toca la cámara ni la red.
- **No: zoom por ONVIF.** La cámara no tiene zoom óptico. Lo más probable es que lo ignore o devuelva un Fault.
- **Sí: solo zoom al centro, sin pan digital.** Decisión explícita del usuario. Para encuadrar se mueve la cámara física con el d-pad. Evita estado extra y conflictos con los gestos del puntero.
- **Sí: rango 1x–4x en pasos de 0.5x.** Decisión explícita del usuario. Con el main stream todavía se ve aceptable a 4x.
- **Sí: controles con botones en el sidebar + teclado.** Decisión explícita del usuario. **No:** rueda del mouse ni pinch (fuera de alcance).
- **Sí: zoom sin persistir y solo en LIVE.** Decisión explícita del usuario. Vuelve a 1x al salir de LIVE o de la vista.
- **Sí: el centro lo define el usuario desde la app de EZVIZ, como el preset `default`.** Decisión explícita del usuario. Evita tener dos lugares donde se define el centro y la confusión entre ellos.
- **No: guardar el centro desde el dashboard (long-press en Auto Center, `Shift+H`, ruta `home/set`).** Se implementó en una versión anterior de este spec y se eliminó por decisión del usuario: el centro se administra solo desde la app de EZVIZ.
- **No: respaldo a `GotoHomePosition` si falta el preset.** La cámara acepta `GotoHomePosition` sin moverse (fallo silencioso). Es más claro mostrar el error en el OSD.
- **Sí: identificar el preset por token (`1`), no por nombre.** Decisión explícita del usuario. La cámara no expone el nombre `default` por ONVIF (se probó buscar por nombre y daba "not found"). El token es el slot del preset: cambiar la posición desde la app no lo cambia.
- **No: `GetPresets` / búsqueda por nombre.** Con el token fijo no hace falta: un solo request por clic.
- **Limpieza:** el preset `dashboard-center` (token `2`) que creó la versión anterior se borró una vez con `RemovePreset` desde un script aparte. El dashboard no tiene esa operación.
- **No: centro mecánico (AbsoluteMove a 0,0).** Muchas EZVIZ no soportan AbsoluteMove, y el "0,0" del motor no tiene por qué ser un encuadre útil.
- **Sí: Auto Center también resetea el zoom a 1x.** Decisión explícita del usuario. "Centrar" deja la vista completa.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| El `default` de la app deja de ser el token `1` (por ejemplo, si se borra y se crean otros presets). | Se revisa con `GetPresets` (ONVIF Device Manager) qué token tiene y se ajusta `PTZ_CENTER_PRESET_TOKEN`. |
| La cámara devuelve el preset pero ignora `GotoPreset` (fallo silencioso). | El criterio de aceptación con la cámara real lo detecta. Si pasa, se evalúa otro mecanismo en un spec aparte. |
| El zoom 4x se ve pixelado con el substream. | La app usa el main stream (SPEC 08). El rango es el elegido por el usuario. |
| El OSD de nivel de zoom arriba a la derecha tapa algo del video. | Solo se muestra con zoom > 1x, con el mismo estilo semitransparente que el resto del OSD. |

## Lo que **no** está en este spec

- Zoom óptico o por ONVIF.
- Pan digital, zoom hacia el cursor, rueda del mouse o pinch.
- Persistencia del zoom.
- Guardar, sobrescribir o borrar presets o la Home position desde el dashboard.
- Elegir otro preset, patrullas o gestión de presets.
- Centro mecánico (AbsoluteMove).
- Cambios en go2rtc o en el stream de video.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
