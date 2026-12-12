# 05 — Vista Pomodoro (maqueta visual)

**Estado:** Implementado
**Depende de:** SPEC 03, SPEC 04
**Fecha:** 2026-10-06

**Objetivo:** Maquetar la vista Pomodoro de `resources/liquid_glass_system_pomodoro.html`. Se abre con el botón "🍅 Pomodoro Timer" y se cierra con "System Dashboard". El timer queda en estado Idle fijo, sin lógica, y el polling de LHM se pausa mientras la vista está abierta.

## Alcance

**Incluido:**
- **Navegación entre vistas:**
  - El botón "🍅 Pomodoro Timer" de `ClockCard` (hoy solo visual, spec 04) recibe `onClick` y abre la vista Pomodoro.
  - El botón "System Dashboard" de la card Pomodoro vuelve al dashboard.
  - La vista activa vive en un estado de React en `App`. No se persiste: al recargar siempre se abre el dashboard.
  - Se puede entrar al Pomodoro también durante el estado `loading` (skeleton), porque `ClockCard` se renderiza en ambos casos.
- **Layout en modo Pomodoro (≥1400px)**, igual al mockup:
  - El grid pasa a `grid-template-columns: 1fr 320px` con 2 filas.
  - La card Pomodoro ocupa la columna 1, filas 1-2.
  - Date & Time pasa a la columna 2, fila 1, y Local Weather a la columna 2, fila 2.
  - Las 6 cards de sensores (CPU, GPU, RAM, Storage, Power, Network) y sus skeletons **no se renderizan** (se desmontan, no se ocultan con CSS).
  - Se mantienen las restricciones de spec 03: sin scroll en 1920×720 y `max-height: 672px` del grid.
- **Responsive en modo Pomodoro:**
  - Entre 640px y 1399px: la card Pomodoro ocupa el ancho completo (`grid-column: span 2`) arriba, y Clock y Weather van en 2 columnas debajo.
  - Por debajo de 640px: las 3 cards en 1 columna, en el orden Pomodoro → Clock → Weather.
  - Por debajo de 1400px, la card Pomodoro tiene un `min-height` suficiente para que su contenido no se recorte.
  - Por debajo de 640px, `.time-display` se reduce para que "20:00" no genere scroll horizontal.
- **Card Pomodoro (`PomodoroCard`)**, con el markup y estilos del mockup:
  - Animación de entrada `fadeIn` (opacidad 0 → 1, escala 0.98 → 1, 0.5s).
  - Fondo con 3 orbes animados (`.orb-container` + `.orb-1/2/3`, `blur(80px)`, animación `float` de 20s) con el tema **Idle** (`#4f46e5`, `#9333ea`, `#2563eb`).
  - Header: botón `back-btn` con ícono `ArrowLeft` y texto "System Dashboard" a la izquierda, y badge `phase-badge badge-idle` con el texto "Standby" a la derecha.
  - Centro: "REP 1 / 4" (`.rep-display`), "20:00" (`.time-display`, `8rem`, `font-weight: 200`) y "Ready to start" (`.phase-text`).
  - Controles (`.glass-btn`):
    - Reset (`ArrowCounterClockwise`, `btn-small`).
    - Play (`Play` con `weight="fill"`, `btn-large`).
    - Skip (`SkipForward`, `btn-small`), deshabilitado con estilo `.disabled` y atributo `disabled`, como en Idle del mockup.
  - Settings (`.pomodoro-settings`, grilla de 3 columnas): "Focus (min)" = 20, "Rest (min)" = 5, "Reps" = 4, en inputs `type="number"` con estilo `.glass-input` y sin flechas de spin.
  - Reset y Play no tienen `onClick`. Los inputs son editables (`defaultValue`), pero editarlos no tiene ningún efecto.
  - Textos en inglés, como el mockup y el resto del dashboard.
- **Polling de sensores pausado en modo Pomodoro:**
  - `useSensorData` recibe un nuevo parámetro `enabled`.
  - Con `enabled = false`: no hay fetch ni intervalo, y el estado se reinicia a `{ data: null, status: 'loading' }`, descartando el último dato.
  - Al volver (`enabled = true`), se hace un fetch inmediato. Mientras tanto se ven los skeletons de las 6 cards, igual que en la carga inicial.
  - El refresh rate elegido por el usuario se conserva: al volver se reanuda con el mismo intervalo (o en modo manual, con su fetch inicial).
  - El clima (`useWeather`) no se pausa: su card sigue visible en modo Pomodoro.
- **Header de la app en modo Pomodoro:** solo se muestra `FullscreenToggle`. El `RefreshRateControl` y el badge "Disconnected" se ocultan, porque el polling está detenido.

**No incluido (fuera de este spec):**
- Toda la lógica del timer: cuenta regresiva, play/pause, reset, skip, cambio de fase Focus/Rest/Done, contador de reps y lectura de los inputs.
- Temas visuales Focus y Rest: no se portan las clases `theme-focus`, `theme-rest`, `badge-focus` ni `badge-rest`. Van con el spec de lógica.
- Sonido, notificaciones o título de la pestaña con el tiempo restante.
- Persistencia de la vista activa o de la configuración del timer (localStorage u otro).
- Navegación por URL o router: no se agrega dependencia de routing.
- Atajos de teclado (por ejemplo, Esc para volver).
- Cambios en el contenido de `ClockCard` y `WeatherCard` más allá del `onClick` del botón.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

No se introducen estructuras de datos de dominio. Los valores del timer son literales fijos en el JSX de `PomodoroCard`.

Cambios de tipos y firmas:

```ts
// src/App.tsx — estado local
type AppView = 'dashboard' | 'pomodoro';
const [view, setView] = useState<AppView>('dashboard');

// src/hooks/useSensorData.ts — firma nueva
export function useSensorData(intervalMs: number | null, enabled: boolean): SensorDataState;
// App: useSensorData(refreshRate, view === 'dashboard')

// src/components/ClockCard.tsx
interface ClockCardProps {
  onPomodoroClick: () => void;
}

// src/components/PomodoroCard.tsx — NUEVO
interface PomodoroCardProps {
  onBack: () => void;
}
```

Clase de modo en el grid: `<div className="dashboard pomodoro-mode">` cuando `view === 'pomodoro'`.

## Plan de implementación

1. **Pausa del polling en el hook.**
   - Agregar el parámetro `enabled` a `useSensorData`.
   - Con `enabled = false`, el efecto no hace fetch ni crea intervalo, y reinicia `dataRef` y el estado a `{ data: null, status: 'loading' }`.
   - Agregar `enabled` a las dependencias del efecto.
   - `App` pasa `true` por ahora, así que el dashboard no cambia.
2. **Estado de vista y botón de entrada.**
   - Agregar `view` en `App`.
   - `ClockCard` recibe `onPomodoroClick` y lo asigna al `onClick` de `.pomodoro-btn`. Se quita el comentario "Visual only".
   - `App` pasa `view === 'dashboard'` a `useSensorData`.
3. **`PomodoroCard` y su CSS.**
   - Crear `src/components/PomodoroCard.tsx` con el markup del alcance (orbes, header, centro, controles, settings) y la prop `onBack`.
   - Portar a `App.css` los estilos del mockup: `.module-pomodoro`, `fadeIn`, `.pomodoro-content`, `.pomodoro-header`, `.back-btn`, `.phase-badge`, `.badge-idle`, `.pomodoro-center`, `.rep-display`, `.time-display`, `.phase-text`, `.pomodoro-controls`, `.glass-btn` (+ `:hover`, `:active`, `.disabled`), `.btn-small`, `.btn-large`, `.pomodoro-settings`, `.setting-group`, `.setting-label`, `.glass-input` (+ `:focus` y ocultar spin buttons), `.orb-container`, `.orb`, `.theme-idle .orb-1/2/3` y `float`.
4. **Render del modo Pomodoro en `App`.**
   - Con `view === 'pomodoro'`, `App` renderiza `GaugeDefs`, un header solo con `FullscreenToggle` y `<div className="dashboard pomodoro-mode">` con `PomodoroCard`, `ClockCard` y `WeatherCard`, en ese orden.
   - Esto aplica tanto si el estado de sensores es `loading` como si hay datos.
   - `onBack` vuelve a `'dashboard'`.
5. **Layout del modo Pomodoro.**
   - En `@media (min-width: 1400px)`: `.dashboard.pomodoro-mode` con `grid-template-columns: 1fr 320px`, `.module-pomodoro` en columna 1, filas 1-2, y Clock y Weather en la columna 2.
   - Entre 640px y 1399px: `.module-pomodoro` con `grid-column: span 2` y `min-height`.
   - Por debajo de 640px: reducir `.time-display`.
6. **Verificación visual** en 1920×720, ~1000px y ~375px de ancho, y revisión en la pestaña Network de DevTools de que no hay requests a LHM mientras la vista Pomodoro está abierta.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] Al hacer clic en "🍅 Pomodoro Timer", el grid muestra la card Pomodoro a la izquierda, ocupando las 2 filas, y Date & Time y Local Weather apilados en una columna de 320px a la derecha (en 1920×720).
- [ ] La card Pomodoro aparece con la animación de fade/escala.
- [ ] En modo Pomodoro no existen en el DOM las cards ni los skeletons de CPU, GPU, RAM, Storage, Power y Network.
- [ ] La card Pomodoro muestra "Standby", "REP 1 / 4", "20:00", "Ready to start", los 3 botones (Reset, Play, Skip) y los inputs Focus 20, Rest 5 y Reps 4, con el estilo del mockup.
- [ ] Los 3 orbes azul/violeta se ven difuminados y en movimiento detrás del contenido de la card Pomodoro, sin salirse de ella.
- [ ] El botón Skip se ve atenuado y no responde al hover ni al clic.
- [ ] Hacer clic en Reset o Play, o editar los inputs, no cambia nada en pantalla y no genera errores en consola.
- [ ] Al hacer clic en "System Dashboard", se vuelve al layout 4×2 de spec 03.
- [ ] Mientras la vista Pomodoro está abierta, la pestaña Network de DevTools no muestra requests a la API de LHM.
- [ ] Al volver al dashboard, se ven los skeletons de las 6 cards de sensores hasta que llega la respuesta de LHM, y luego los datos nuevos.
- [ ] Al volver, el refresh rate seleccionado antes de entrar sigue activo, y el polling se reanuda con ese intervalo.
- [ ] En modo Pomodoro, el header muestra solo el botón de pantalla completa (sin `RefreshRateControl` ni badge "Disconnected").
- [ ] El clima sigue visible y actualizándose en modo Pomodoro.
- [ ] Se puede entrar al Pomodoro mientras el dashboard está en estado `loading`, y al volver se reintenta el fetch.
- [ ] En 1920×720, en modo Pomodoro, no hay scroll vertical ni horizontal y no hay contenido recortado en ninguna de las 3 cards.
- [ ] Con ~1000px de ancho, la card Pomodoro ocupa todo el ancho arriba y Clock y Weather quedan en 2 columnas debajo, sin contenido recortado.
- [ ] Con ~375px de ancho, las 3 cards quedan en 1 columna (Pomodoro, Clock, Weather), sin scroll horizontal.
- [ ] Al recargar la página estando en modo Pomodoro, se abre el dashboard.

## Decisiones tomadas y descartadas

- **Sí: solo funciona entrar y volver; el resto es estático.** Decisión explícita del usuario ("pura maqueta"). Sin el toggle no habría forma de ver la vista.
- **No: Play que alterna el ícono, ni selector de fase para previsualizar.** Sería lógica parcial que el spec del timer tendría que rehacer.
- **Sí: estado Idle fijo y solo CSS del tema Idle.** Decisión explícita del usuario. Los temas Focus/Rest se portan cuando exista la lógica que los usa.
- **Sí: desmontar las cards de sensores y pausar el polling.** Decisión explícita del usuario: no tiene sentido consultar LHM cada segundo para cards que no se ven.
- **No: ocultar con `display: none` como el mockup.** Las cards seguirían montadas y re-renderizando con cada tick.
- **Sí: skeleton al volver, descartando el último dato.** Decisión explícita del usuario: nunca se muestran datos viejos como si fueran actuales.
- **No: mostrar el último dato mientras llega el refetch.** Evita el parpadeo, pero muestra por un instante datos de hace minutos.
- **Sí: parámetro `enabled` en `useSensorData`.** Separa "pausado" de "modo manual". Si se reusara `intervalMs = null`, se perdería el refresh rate elegido por el usuario y cambiaría la semántica de manual, que hoy hace un fetch inicial.
- **Sí: ocultar `RefreshRateControl` y el badge "Disconnected" en modo Pomodoro.** Con el polling detenido no aplican, y cambiar el refresh rate no tendría efecto visible.
- **Sí: se puede entrar al Pomodoro durante `loading`.** El botón está en `ClockCard`, que ya se renderiza durante el skeleton, y deshabilitarlo no aporta nada.
- **Sí: vista en `useState` de `App`, sin router ni persistencia.** Es un toggle de dos estados; agregar `react-router` o localStorage sería alcance de más.
- **Sí: el clima sigue con su polling de 15 min.** Su card sigue visible en modo Pomodoro.
- **Sí: inputs con `defaultValue` (editables, sin efecto).** Conserva el foco y el estilo `:focus` del mockup sin generar warnings de input controlado sin `onChange`. Leerlos va en el spec de lógica.
- **Sí: Pomodoro arriba y Clock/Weather debajo por debajo de 1400px.** Decisión explícita del usuario. Sigue el orden del DOM del mockup.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Los 3 orbes con `blur(80px)` animados, dentro de una card con `backdrop-filter`, pueden causar jank en GPUs integradas. | El dashboard de sensores no se renderiza en ese modo, así que hay menos `backdrop-filter` activos. Si aparece jank, se evalúa `will-change: transform` o bajar el blur en un spec aparte. |
| La animación `float` sobreescribe el `transform: translate(-50%, -50%)` de `.orb-3`, así que el orbe no queda centrado como sugiere el CSS. | Se porta tal cual del mockup, porque visualmente es el resultado esperado. No se corrige en este spec. |
| Un fetch de LHM en vuelo al entrar al Pomodoro podría resolver después y volver a llenar `data`. | El flag `cancelled` del cleanup del efecto ya lo descarta. Se verifica que el reinicio a `loading` ocurra después del cleanup. |
| Con el `.time-display` de `8rem` a ~375px, "20:00" puede desbordar. | Se reduce el tamaño por debajo de 640px (paso 5) y se verifica que no haya scroll horizontal. |

## Lo que **no** está en este spec

- Lógica del timer (cuenta regresiva, fases, reps, controles, inputs).
- Temas visuales Focus/Rest.
- Sonido y notificaciones.
- Persistencia de la vista o de la configuración.
- Router o navegación por URL.
- Atajos de teclado.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
