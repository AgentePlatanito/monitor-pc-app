# 07 — Vista de cámara (maqueta visual) y botón en la card de red

**Estado:** Implementado
**Depende de:** SPEC 04, SPEC 05
**Fecha:** 2026-10-11

**Objetivo:** Maquetar la vista de cámara de `resources/liquid_glass_system_camera.html`. Se abre con un nuevo botón en la card de red y se cierra con "System Dashboard". El video es un placeholder estático, los controles PTZ son solo visuales y el polling de LHM se pausa mientras la vista está abierta.

## Alcance

**Incluido:**
- **Cambios en la card de red (`NetworkCard`)**, igual al mockup:
  - Se quita la fila "Data Transferred (Total)". Quedan solo "Download Rate" y "Upload Rate".
  - Debajo de las 2 filas se agrega el botón `toggle-btn btn-camera` con ícono `VideoCamera` y el texto "View Security Camera".
  - Estilo del botón como el mockup: gradiente cyan (`rgba(0, 229, 255, 0.25)` → `rgba(0, 102, 255, 0.15)`), borde `rgba(0, 229, 255, 0.4)`, `width: 100%`, `margin-top: 8px`, hover con `translateY(-2px)` y gradiente más intenso.
  - El botón solo existe cuando hay datos de sensores. Durante el skeleton (`loading`) la card de red no se renderiza, así que no hay botón.
  - El campo `totalTransferredGB` se queda en `NetworkMetrics` y en el parser. Solo deja de mostrarse.
- **Navegación entre vistas:**
  - `AppView` pasa a `'dashboard' | 'pomodoro' | 'camera'`.
  - El botón "View Security Camera" abre la vista de cámara.
  - El botón "System Dashboard" de la card de cámara vuelve al dashboard.
  - Desde la vista de cámara, el botón "🍅" de `ClockCard` cambia directo a la vista Pomodoro, como en el mockup.
  - La vista de cámara no se persiste. Al recargar se aplica la regla de spec 06: Pomodoro si hay una sesión activa, dashboard en otro caso.
- **Layout en modo cámara (≥1400px)**, igual al modo Pomodoro de spec 05:
  - El grid pasa a `grid-template-columns: 1fr 320px` con 2 filas.
  - La card de cámara ocupa la columna 1, filas 1-2.
  - Date & Time pasa a la columna 2, fila 1, y Local Weather a la columna 2, fila 2.
  - Las 6 cards de sensores y sus skeletons **no se renderizan** (se desmontan).
  - Se mantienen las restricciones de spec 03: sin scroll en 1920×720 y `max-height: 672px` del grid.
- **Responsive en modo cámara**, igual que Pomodoro:
  - Entre 640px y 1399px: la card de cámara ocupa el ancho completo (`grid-column: span 2`) arriba, y Clock y Weather van en 2 columnas debajo.
  - Por debajo de 640px: las 3 cards en 1 columna, en el orden Cámara → Clock → Weather.
  - Por debajo de 640px, el sidebar PTZ pasa debajo del visor de video (`.camera-layout` en `flex-direction: column`, sidebar a ancho completo).
  - Por debajo de 1400px, la card de cámara tiene un `min-height` suficiente para que el visor y el sidebar no se recorten.
- **Card de cámara (`CameraCard`)**, con el markup y estilos del mockup:
  - Animación de entrada `fadeIn` (reutiliza el keyframe de spec 05), `padding: 0`.
  - Header (`.camera-header`, posición absoluta arriba, `padding: 0 32px`):
    - Izquierda: botón `back-btn` con `ArrowLeft` y "System Dashboard" (reutiliza `.back-btn` de spec 05).
    - Derecha: badge `badge-live` con el punto `.recording-dot` pulsante (animación `pulseLive` de 1.5s) y el texto "LIVE".
  - Cuerpo (`.camera-layout`, `padding: 80px 32px 32px`, `gap: 32px`):
    - **Visor (`.video-feed-container`):** fondo negro, `border-radius: 20px`, sombra interior, scanlines con `::before` (`repeating-linear-gradient`), ícono `CameraSlash` de `5rem` en blanco al 20% centrado.
    - **OSD superior izquierdo (`.cam-osd .cam-osd-top-left`):** "CAM-01 [ENTRANCE] / 1080p 30fps", en `'Courier New', monospace`.
    - **Sidebar PTZ (`.ptz-sidebar`, 240px):**
      - Título "Direction" (`.ptz-title`) y D-pad 3×3 de 56px (`.d-pad`) con 5 botones `glass-btn btn-ptz`: arriba (`CaretUp`), izquierda (`CaretLeft`), centro (`ArrowsIn`, `title="Auto Center"`, fondo cyan tenue), derecha (`CaretRight`), abajo (`CaretDown`).
      - Título "Zoom / Lens" y 2 botones `glass-btn btn-ptz` de 56×56: `MagnifyingGlassMinus` (`title="Zoom Out"`) y `MagnifyingGlassPlus` (`title="Zoom In"`).
      - `:active` de `.btn-ptz` en cyan con `scale(0.92)`, como el mockup.
  - Los botones PTZ no tienen `onClick`. Solo tienen el feedback CSS de hover y active.
  - Todos los textos en inglés.
- **Polling de sensores pausado en modo cámara:**
  - `App` pasa `view === 'dashboard'` a `useSensorData` (ya lo hace desde spec 05), así que el modo cámara pausa el polling sin cambios en el hook.
  - Al volver al dashboard se ven los skeletons hasta que llega el primer fetch, como en spec 05.
  - El clima no se pausa.
  - El timer Pomodoro (spec 06) sigue corriendo en segundo plano mientras se ve la cámara.
- **Header de la app en modo cámara:** solo se muestra `FullscreenToggle`, igual que en modo Pomodoro.

**No incluido (fuera de este spec):**
- Video real: webcam local (`getUserMedia`), cámara IP, MJPEG, HLS o RTSP.
- Lógica PTZ: mover, centrar o hacer zoom (real o simulado).
- Timestamp en el OSD (`.cam-osd-bottom-right`): decisión explícita del usuario, no se muestra.
- Lógica del badge LIVE (siempre se muestra, no refleja ningún estado).
- Varias cámaras o selector de cámara.
- Configuración de la cámara (nombre, URL, resolución).
- Persistencia de la vista de cámara.
- Atajos de teclado.
- Cambios en `useSensorData`, en el parser de red o en `NetworkMetrics`.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

No se introducen estructuras de datos de dominio. Los textos del OSD y los títulos PTZ son literales fijos en el JSX de `CameraCard`.

Cambios de tipos y firmas:

```ts
// src/App.tsx — estado local
type AppView = 'dashboard' | 'pomodoro' | 'camera';

// src/components/NetworkCard.tsx
interface NetworkCardProps {
  metrics: NetworkMetrics;
  onCameraClick: () => void; // NUEVO
}

// src/components/CameraCard.tsx — NUEVO
interface CameraCardProps {
  onBack: () => void;
}
```

Clase de modo en el grid: `<div className="dashboard camera-mode">` cuando `view === 'camera'`.

## Plan de implementación

1. **Card de red.**
   - Quitar el `NetStatBox` de "Data Transferred (Total)" y el import de `ArrowsLeftRight`.
   - Agregar la prop `onCameraClick` y el botón `btn-camera` con `VideoCamera` y "View Security Camera".
   - Portar a `App.css` los estilos `.btn-camera` y `.btn-camera:hover` (incluyendo la base `toggle-btn` que haga falta, sin romper `.pomodoro-btn`).
   - `App` pasa por ahora un handler que hace `setView('camera')`. Sin la vista, el modo cámara no renderiza nada útil todavía, así que este paso y el 3 van en el mismo commit si hace falta.
2. **`CameraCard` y su CSS.**
   - Crear `src/components/CameraCard.tsx` con el markup del alcance (header, visor, OSD, sidebar PTZ) y la prop `onBack`.
   - Portar a `App.css`: `.module-camera`, `.camera-header`, `.badge-live`, `.recording-dot`, `pulseLive`, `.camera-layout`, `.video-feed-container` (+ `::before`), `.cam-osd`, `.cam-osd-top-left`, `.ptz-sidebar`, `.ptz-title`, `.d-pad` (+ posiciones `.up/.left/.center/.right/.down`), `.btn-ptz` (+ `:active`), `.zoom-controls`.
3. **Render del modo cámara en `App`.**
   - Agregar `'camera'` a `AppView`.
   - Con `view === 'camera'`, `App` renderiza `GaugeDefs`, un header solo con `FullscreenToggle` y `<div className="dashboard camera-mode">` con `CameraCard`, `ClockCard` y `WeatherCard`, en ese orden.
   - `onBack` vuelve a `'dashboard'`. El `onPomodoroClick` de `ClockCard` sigue haciendo `setView('pomodoro')`, así que funciona también desde la cámara.
4. **Layout del modo cámara.**
   - En `@media (min-width: 1400px)`: `.dashboard.camera-mode` con `grid-template-columns: 1fr 320px`, `.module-camera` en columna 1, filas 1-2, y Clock y Weather en la columna 2. Se puede agrupar con los selectores de `pomodoro-mode`.
   - Entre 640px y 1399px: `.module-camera` con `grid-column: span 2` y `min-height`.
   - Por debajo de 640px: `.camera-layout` en columna y `.ptz-sidebar` a ancho completo.
5. **Verificación visual** en 1920×720, ~1000px y ~375px de ancho, y revisión en la pestaña Network de DevTools de que no hay requests a LHM mientras la vista de cámara está abierta.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] La card de red muestra solo "Download Rate" y "Upload Rate", y debajo el botón cyan "View Security Camera" a ancho completo.
- [ ] En 1920×720, la card de red no recorta el botón ni las 2 filas.
- [ ] Durante el skeleton de carga no hay botón de cámara.
- [ ] Al hacer clic en "View Security Camera", el grid muestra la card de cámara a la izquierda, ocupando las 2 filas, y Date & Time y Local Weather apilados en una columna de 320px a la derecha (en 1920×720).
- [ ] La card de cámara aparece con la animación de fade/escala.
- [ ] En modo cámara no existen en el DOM las cards ni los skeletons de CPU, GPU, RAM, Storage, Power y Network.
- [ ] La card de cámara muestra el botón "System Dashboard", el badge "LIVE" con el punto rojo pulsando, el visor negro con scanlines e ícono de cámara tachada, y el OSD "CAM-01 [ENTRANCE] / 1080p 30fps" arriba a la izquierda.
- [ ] No hay timestamp en la esquina inferior derecha del visor.
- [ ] El sidebar PTZ muestra "Direction" con el D-pad de 5 botones y "Zoom / Lens" con 2 botones, con el estilo del mockup.
- [ ] Al mantener presionado un botón PTZ, se pone cyan y se encoge. Al soltarlo no cambia nada más en pantalla y no hay errores en consola.
- [ ] Al hacer clic en "System Dashboard", se vuelve al layout 4×2 de spec 03.
- [ ] Desde la vista de cámara, el botón "🍅" de Date & Time abre la vista Pomodoro.
- [ ] Mientras la vista de cámara está abierta, la pestaña Network de DevTools no muestra requests a la API de LHM.
- [ ] Al volver al dashboard, se ven los skeletons de las 6 cards hasta que llega la respuesta de LHM, y el refresh rate elegido sigue activo.
- [ ] En modo cámara, el header muestra solo el botón de pantalla completa.
- [ ] Con una sesión Pomodoro corriendo, entrar y salir de la vista de cámara no la detiene, y el indicador del botón "🍅" sigue contando.
- [ ] En 1920×720, en modo cámara, no hay scroll vertical ni horizontal y no hay contenido recortado en ninguna de las 3 cards.
- [ ] Con ~1000px de ancho, la card de cámara ocupa todo el ancho arriba y Clock y Weather quedan en 2 columnas debajo, sin contenido recortado.
- [ ] Con ~375px de ancho, las 3 cards quedan en 1 columna (Cámara, Clock, Weather), el sidebar PTZ queda debajo del visor y no hay scroll horizontal.
- [ ] Al recargar la página estando en modo cámara (sin sesión Pomodoro activa), se abre el dashboard.

## Decisiones tomadas y descartadas

- **Sí: quitar "Data Transferred (Total)" de la card de red.** Decisión explícita del usuario: igual al mockup y deja espacio al botón en 1920×720.
- **Sí: mantener `totalTransferredGB` en el tipo y el parser.** Quitarlo es tocar la capa de datos sin necesidad; un spec futuro puede volver a mostrarlo.
- **No: mantener las 3 filas y agregar el botón.** Riesgo de recorte en la altura de la card.
- **Sí: visor como placeholder estático.** Decisión explícita del usuario. El stream real (webcam o IP) es un dominio propio, con permisos, protocolos y estados de error.
- **No: webcam con `getUserMedia` ni cámara IP en este spec.** Van en su propio spec.
- **Sí: PTZ solo visual.** Decisión explícita del usuario. Una simulación de movimiento sería lógica falsa que el spec real tendría que rehacer.
- **Sí: sin timestamp en el OSD.** Decisión explícita del usuario. Evita además un intervalo de 1s solo para decoración.
- **Sí: textos en inglés.** Decisión explícita del usuario, por consistencia con el resto del dashboard, aunque el mockup los tenga en español.
- **Sí: desmontar las cards de sensores y pausar el polling.** Decisión explícita del usuario, con el mismo criterio que spec 05. No requiere cambios en el hook.
- **No: ocultar con `display: none` como el mockup.** Igual que en spec 05: las cards seguirían montadas y re-renderizando.
- **Sí: el botón "🍅" cambia directo a Pomodoro desde la cámara.** Decisión explícita del usuario, igual al mockup.
- **Sí: `AppView` como unión de 3 strings en `useState`, sin router ni persistencia.** Sigue la decisión de spec 05.
- **Sí: responsive igual que Pomodoro.** Decisión explícita del usuario. Reutiliza el mismo patrón de grid.
- **Sí: header propio `.camera-header` en vez del `.internal-header` del mockup.** El proyecto ya usa `.pomodoro-header` para el Pomodoro; se reutiliza `.back-btn` y se evita portar una clase genérica que no se usa en otro lado.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| La base `.toggle-btn` del mockup choca con el `.pomodoro-btn` existente (spec 04/06), que ya tiene sus propios estilos. | `.btn-camera` se porta como clase autocontenida o con una base compartida que no cambie el aspecto de `.pomodoro-btn`. Se verifica visualmente el botón Pomodoro. |
| El botón en la card de red puede quedar recortado en 1920×720, porque `.net-content` centra verticalmente con `flex: 1`. | Con 2 filas en vez de 3 hay espacio. Se verifica en el criterio de aceptación específico. |
| Con ~375px, el D-pad (3×56px + gaps) y el visor pueden no entrar lado a lado. | Por debajo de 640px el sidebar pasa debajo del visor (paso 4). |
| El `::before` de scanlines tapa los clics si el visor recibe interacción en el futuro. | Tiene `pointer-events: none`, como el mockup. |

## Lo que **no** está en este spec

- Video real (webcam, cámara IP, cualquier protocolo).
- Lógica PTZ.
- Timestamp en el OSD.
- Varias cámaras o configuración de cámara.
- Persistencia de la vista.
- Router o navegación por URL.
- Atajos de teclado.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
