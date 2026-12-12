# 12 — Dock lateral, vista Inicio con calendario y layouts por modo

**Estado:** Implementado
**Depende de:** SPEC 03, SPEC 05, SPEC 06, SPEC 07, SPEC 11
**Fecha:** 2026-10-14

**Objetivo:** Reemplazar la barra superior y los botones de navegación de las cards por un dock lateral con cuatro modos (Home, System, Focus, Camera). Se suma una vista Home con reloj + calendario maquetado con datos mock. Se reubican reloj, clima e intervalo de refresco según `resources/liquid_glass_calendar.html`.

## Por qué existe este spec

- El mockup `resources/liquid_glass_calendar.html` cambia la navegación: un dock fijo a la izquierda reemplaza a la barra superior y a los botones dentro de las cards.
- Aparece un modo nuevo, **Home**, con el reloj grande y un calendario (vista Día / Semana) que luego se va a alimentar desde Google Calendar.
- El clima deja de ser una card propia y se integra dentro de la card del reloj, en todos los modos.
- Para el calendario este spec es **solo maquetación**. La integración con Google va en otro spec. El resto es **cambio de disposición**: el contenido de las cards de sensores, Pomodoro y Cámara no cambia.

## Alcance

**Incluido:**

- **Modos de la app.**
  - `AppView` pasa de `'dashboard' | 'pomodoro' | 'camera'` a `'home' | 'system' | 'pomodoro' | 'camera'`.
  - `'dashboard'` se renombra a `'system'`.
  - Vista inicial: `'pomodoro'` si se restauró una sesión activa (fase `focus` o `rest`), como hoy. En cualquier otro caso, `'home'`.
  - La vista no se persiste.
  - El polling de sensores solo corre en `'system'` (antes, en `'dashboard'`).
- **Dock lateral (`src/components/SideDock.tsx`):**
  - Botones Home (`House`), System (`Cpu`), Focus (`Timer`) y Camera (`VideoCamera`). Después va un divisor y el botón Full (`CornersOut` / `CornersIn`, con label "Full" / "Exit").
  - El botón del modo activo usa `.dock-btn.active`. Los estilos de `.dock`, `.dock-btn` y `.dock-divider` se copian del mockup.
  - **Indicador de sesión Pomodoro en el botón Focus.** Con fase `focus` o `rest`, el label "Focus" se reemplaza por `mm:ss` (`formatTime` de `usePomodoroTimer`). Además aparece un punto de color: `--focus` rojo `#fda4af` o `--rest` verde `#6ee7b7`. En pausa, el punto queda atenuado (`.is-paused`).
  - El botón Full se oculta si no hay Fullscreen API. Es el mismo criterio que el `FullscreenToggle` actual.
  - **≥640px:** dock vertical fijo a la izquierda, centrado en vertical. El `body` reserva `padding-left: 130px`.
  - **<640px:** dock horizontal fijo abajo, a todo el ancho y sin divisor. El `body` reserva `padding-bottom` para que el dock no tape la última card.
- **Se elimina la barra superior** (`.app-header`, `.app-header-right`) y toda la navegación dentro de las cards:
  - Botón "🍅 Pomodoro Timer" de `ClockCard` (`.pomodoro-btn`, `pomodoroButtonLabel`).
  - Botones "Back" de `PomodoroCard` y `CameraCard` (`.back-btn`, prop `onBack`).
  - Botón "View Camera" de `NetworkCard` (`.toggle-btn`, `.btn-camera`, prop `onCameraClick`).
- **Fullscreen:**
  - La lógica de `FullscreenToggle.tsx` se mueve a un hook `src/hooks/useFullscreen.ts` que devuelve `{ isSupported, isFullscreen, toggle }`.
  - Se borra `FullscreenToggle.tsx` y su CSS (`.fullscreen-toggle`).
- **Card del reloj (`ClockCard.tsx`), sin header "Date & Time":**
  - Nuevo markup: `.clock-wrapper` contiene `.time-date-container` (hora + fecha), `.weather-integrated` y `.weather-mini-stats`.
  - Nuevas props: `view: AppView`, `weather: WeatherState` y `systemControls?: ReactNode`.
  - **Clima integrado (`src/components/WeatherInline.tsx`):**
    - Ícono de `describeWeather`, temperatura redondeada en °C y la línea "`{label}` - `{VITE_WEATHER_LOCATION_NAME}`".
    - Solo se renderiza si `weather.data` existe. Mientras carga o si nunca hubo datos, el bloque no aparece.
  - **Mini-stats (solo en Home):** los 4 datos actuales en una fila: humedad `N%`, viento `N km/h`, lluvia `N%` y sensación `N°C`, con los íconos y colores de hoy. En los otros modos se ocultan.
  - **Tamaños por modo (≥1400px), según el mockup:**
    - **Home:** columna centrada, `gap: 24px`. Hora en `clamp(5rem, 7.8vw, 9.5rem)` y fecha en `1.8rem`. Clima con `margin-top: 20px` y `padding: 16px 32px`.
    - **System:** fila con `justify-content: space-evenly`. Hora y fecha alineadas a la izquierda. Hora en `clamp(4rem, 4.6vw, 5.5rem)`, fecha en `1.3rem`. Clima a la derecha. Abajo, centrado y absoluto, va el slot `systemControls`.
    - **Focus y Camera:** columna, `gap: 24px`. Hora en `4.5rem` y fecha en `1.2rem`. Clima en columna centrada.
    - En todos los modos la hora lleva el glow `drop-shadow(0 0 15px rgba(255,255,255,0.25))`.
  - **<1400px:** columna compacta en todos los modos, con la hora en `3.5rem` como hoy.
- **Se elimina la card Weather** (`WeatherCard.tsx`, `.module-weather` y el CSS `.weather-content`, `.weather-main`, `.weather-extra-grid`, etc.). `useWeather` no cambia.
- **Selector de intervalo (`RefreshRateControl.tsx`):**
  - Se mueve dentro del reloj, en modo System, vía `systemControls`, con el estilo del mockup: `.sys-interval-control`, `.segmented-control` y `.seg-btn`.
  - Label "Refresh:" con ícono `ClockClockwise`.
  - **Se mantienen las opciones actuales** (`REFRESH_RATE_OPTIONS`: 0.5s, 1s, 2s, 3s, 4s y Manual) y el botón de refresco manual cuando el valor es Manual.
  - Se elimina el CSS `.refresh-rate-*`, menos el del botón manual, que se adapta.
- **Badge "Disconnected":** se mueve al slot `systemControls`, a la izquierda del selector de intervalo. Solo aparece en System, con el mismo estilo (`.disconnected-badge`).
- **Card Calendario (`src/components/CalendarCard.tsx`), solo maquetación:**
  - Header con ícono `CalendarBlank`. El título es el mes y año de hoy (`toLocaleDateString('en-US', { month: 'long', year: 'numeric' })`, p. ej. "October 2026").
  - Toggle "Day" / "Week" (`.cal-toggle`). El estado es local, arranca siempre en "Day" y no se persiste.
  - **Vista Day:**
    - 24 franjas de 60px (`00:00`–`23:00`) con label a la izquierda.
    - Solo muestra los eventos de hoy, posicionados en absoluto (`top` y `height` calculados desde `start` y `end`, a 60px por hora).
    - Al montar, hace scroll hasta `(horaActual − 1) × 60px`, con mínimo 0.
  - **Vista Week:**
    - Semana actual de lunes a domingo.
    - Header con día abreviado ("Mon"…"Sun") y número. Hoy se marca con `.day-number.today`.
    - Debajo, 7 columnas con los eventos de cada día ordenados por hora, con el formato "`HH:MM` `title`" (`.week-event`).
  - Colores de evento con las 5 clases del mockup (`bg-flamingo`, `bg-peacock`, `bg-tomato`, `bg-grape`, `bg-sage`) y sus variables `--cal-*` en `:root`.
  - Los eventos vienen de `getMockCalendarEvents(weekStart)` (`src/services/calendarMock.ts`). La función genera eventos de ejemplo relativos a la semana actual, con títulos genéricos en inglés.
  - Scroll interno en `.cal-body`, con la scrollbar fina del mockup. La card nunca crece por su contenido.
- **Grid por modo (`src/App.css`):**
  - `.dashboard` recibe `data-mode="home|system|pomodoro|camera"`.
  - Las clases `.pomodoro-mode` y `.camera-mode` se reemplazan por selectores `[data-mode="…"]`.
  - App renderiza solo los módulos del modo activo, como hoy. Las reglas de ocultamiento del mockup no hacen falta.
  - **≥1400px (20 columnas × 2 filas):**
    - Home: `.module-clock` → `1 / span 8`, filas `1 / span 2`. `.module-calendar` → `9 / span 12`, filas `1 / span 2`.
    - System, fila 1: `.module-clock` → `1 / span 10`. `.module-cpu` → `11 / span 5`. `.module-gpu` → `16 / span 5`.
    - System, fila 2: `.module-ram` → `1 / span 5`. `.module-storage` → `6 / span 5`. `.module-power` → `11 / span 5`. `.module-network` → `16 / span 5`.
    - Focus: `.module-pomodoro` → `1 / span 14`, filas `1 / span 2`. `.module-clock` → `15 / span 6`, filas `1 / span 2`.
    - Camera: `.module-camera` → `1 / span 14`, filas `1 / span 2`. `.module-clock` → `15 / span 6`, filas `1 / span 2`.
    - `.dashboard` con `max-width: 1800px` y `max-height: 720px`, como el mockup. Ya no hay header que restar.
    - Se mantiene el bloqueo de scroll del viewport a ≥1400px.
  - **640–1399px (2 columnas):**
    - Home: reloj y calendario a `span 2`. El calendario con `min-height: 480px`.
    - System: reloj a `span 2`, CPU y GPU a `span 2` como hoy, y RAM, Storage, Power y Network de a 2 por fila.
    - Focus y Camera: módulo principal a `span 2` con `min-height: 520px` como hoy, y debajo el reloj a `span 2`.
  - **<640px:** 1 columna en todos los modos. El calendario con `min-height: 480px`.
  - El skeleton de carga de System (`SKELETON_MODULES`) usa las mismas clases y toma las posiciones nuevas.
- **Headers de Pomodoro y Cámara sin botón Back:**
  - `.pomodoro-header` centra el badge de fase.
  - `.camera-header` alinea el badge "LIVE" a la derecha, como el mockup.
- **Todos los textos nuevos van en inglés**: dock, calendario ("Day", "Week") y "Refresh:".
- **Documentación:**
  - `CLAUDE.md` (sección Styling y Dashboard modules) y `README.md`: describir el dock, los 4 modos con sus grids y la card de calendario. Apuntar a `resources/liquid_glass_calendar.html` como referencia vigente.
  - Se agrega al repo `resources/liquid_glass_calendar.html`, que hoy está sin trackear.

**No incluido (fuera de este spec):**

- Integración con Google Calendar: OAuth, API, sincronización y calendarios múltiples.
- Línea de "hora actual" en la vista Day.
- Eventos de todo el día, eventos que cruzan medianoche y eventos superpuestos en columnas lado a lado. El mock no los genera.
- Navegar a otros días o semanas, y crear o editar eventos.
- Persistir la vista activa o el toggle Day/Week.
- Animaciones de transición entre modos (morph del grid o del reloj).
- Cambios de contenido en las cards CPU, GPU, RAM, Storage, Power y Network (p. ej. los MHz de RAM o los textos en español del mockup), y en Pomodoro y Cámara (timer, stream, PTZ, zoom).
- Cambiar las opciones del intervalo a 1s/5s/10s/30s.
- Traducir la app al español.
- Cambios en `useSensorData`, `sensorApi.ts`, `useWeather`, `weatherApi.ts` o `usePomodoroTimer`.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

**`src/types/calendar.ts`** (nuevo). Los nombres de color son los de Google Calendar, para mapear directo en la integración:

```ts
export type CalendarColor = 'flamingo' | 'peacock' | 'tomato' | 'grape' | 'sage';

export interface CalendarEvent {
  id: string;
  title: string;
  start: Date; // hora local
  end: Date;   // hora local, > start, mismo día
  color: CalendarColor;
}

export type CalendarViewMode = 'day' | 'week';
```

**`src/services/calendarMock.ts`** (nuevo):

```ts
export function getMockCalendarEvents(weekStart: Date): CalendarEvent[];
```

- `weekStart` es el lunes 00:00 de la semana actual.
- Genera entre 8 y 12 eventos repartidos en la semana. Hoy siempre tiene al menos 3, para que la vista Day no quede vacía.
- La integración con Google la reemplazará por una función con la misma firma de salida.

**`AppView` (en `App.tsx`):**

```ts
type AppView = 'home' | 'system' | 'pomodoro' | 'camera';
```

**`useFullscreen` (`src/hooks/useFullscreen.ts`, nuevo):**

```ts
function useFullscreen(): { isSupported: boolean; isFullscreen: boolean; toggle: () => void };
```

Convenciones:

- Calendario: `HOUR_HEIGHT_PX = 60`. `top = (h + m/60) × 60` y `height = duración en min`.
- Semana de lunes a domingo.

Clases CSS que aparecen o se eliminan en `src/App.css`:

```css
/* Nuevas */
.dock, .dock-btn, .dock-divider, .dock-session-dot { }
.time-date-container, .weather-integrated, .weather-mini-stats { }
.sys-interval-control, .segmented-control, .seg-btn { }
.module-calendar, .calendar-container, .cal-*, .view-day, .view-week,
.time-slot, .time-label, .event, .week-*, .day-*, .bg-flamingo … .bg-sage { }

/* Se eliminan */
.app-header, .app-header-right, .fullscreen-toggle, .refresh-rate-control,
.refresh-rate-label, .refresh-rate-options, .refresh-rate-option,
.pomodoro-btn, .back-btn, .toggle-btn, .btn-camera, .clock-left, .clock-right,
.module-weather, .weather-content, .weather-main, .weather-extra-grid,
.weather-stat* , .weather-icon, .weather-temp, .weather-desc, .weather-location
```

## Plan de implementación

1. **Modos y dock.**
   - Crear `useFullscreen.ts` con la lógica de `FullscreenToggle`, y `SideDock.tsx` con los 5 botones.
   - En `App.tsx`: `AppView` con `'home'` y `'system'`, la vista inicial nueva, el `data-mode` en `.dashboard` y el polling con `view === 'system'`.
   - Quitar `.app-header`. Mientras tanto, Home renderiza solo el reloj.
   - Borrar `FullscreenToggle.tsx`.
   - Prueba: el dock cambia entre los 4 modos, Full entra y sale de pantalla completa, y no hay barra superior.
2. **Quitar navegación de las cards.**
   - Eliminar el botón Pomodoro del reloj, los Back de Pomodoro y Cámara, y "View Camera" de Network, junto con sus props y su CSS.
   - Agregar el indicador `mm:ss` + punto en el botón Focus del dock.
   - Prueba: con una sesión corriendo, el botón Focus muestra el tiempo desde cualquier modo.
3. **Grid por modo.**
   - Reescribir los bloques de posiciones en `App.css` con `[data-mode]` para ≥1400, 640–1399 y <640.
   - `body` con `padding-left: 130px` (≥640) y `padding-bottom` para el dock inferior (<640).
   - `.dashboard` con `max-width: 1800px` y `max-height: 720px`.
   - Prueba: a 1920×720, cada modo muestra la distribución del mockup.
4. **Clima integrado en el reloj.**
   - Crear `WeatherInline.tsx`.
   - Pasar `weather` y `view` a `ClockCard`, con el nuevo markup y los tamaños por modo.
   - Borrar `WeatherCard.tsx` y su CSS.
   - Prueba: el clima aparece dentro del reloj en los 4 modos, y las 4 mini-stats solo en Home.
5. **Intervalo y desconexión en el reloj.**
   - Restilizar `RefreshRateControl` con segmented control y label "Refresh:".
   - Pasarlo junto con el badge "Disconnected" como `systemControls` en System.
   - Prueba: cambiar el intervalo y usar Manual siguen funcionando. Con LHM apagado aparece "Disconnected" junto al selector.
6. **Calendario: tipos, mock y vista Day.**
   - Crear `types/calendar.ts`, `services/calendarMock.ts` y `CalendarCard.tsx` con header, toggle y vista Day.
   - Agregar las variables `--cal-*` a `:root` en `src/index.css`.
   - Montarlo en Home.
   - Prueba: la vista Day muestra 24 franjas, los eventos de hoy en su posición y el scroll inicial en la hora actual − 1.
7. **Calendario: vista Week.**
   - Header lunes–domingo con "today" y columnas con eventos ordenados.
   - Prueba: el toggle alterna Day/Week y el día de hoy está resaltado.
8. **Headers de Pomodoro y Cámara.** Centrar el badge de fase y alinear "LIVE" a la derecha sin el botón Back.
9. **Ajuste fino a 1920×720 y 1400×720.**
   - Revisar en los 4 modos que nada recorte, sobre todo la hora de Home y el reloj de System con el clima y el selector.
   - Si algo desborda, ajustar solo `clamp()`, gaps y paddings dentro de los bloques por modo.
10. **Documentación.** Actualizar `CLAUDE.md` y `README.md`, y agregar `resources/liquid_glass_calendar.html` al repo.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] No existe la barra superior ni `FullscreenToggle.tsx` ni `WeatherCard.tsx`.
- [ ] El dock muestra Home, System, Focus, Camera y Full, y el botón del modo activo queda resaltado.
- [ ] Sin sesión Pomodoro activa, la app abre en Home. Con una sesión `focus` o `rest` restaurada, abre en Focus.
- [ ] A 1920×720, Home muestra el reloj (8 columnas) y el calendario (12 columnas), ambos a doble alto.
- [ ] A 1920×720, System muestra Reloj, CPU y GPU en proporción 10:5:5 arriba, y RAM, Storage, Power y Network iguales abajo (verificable con DevTools → Grid overlay).
- [ ] A 1920×720, Focus y Camera muestran el módulo principal (14 columnas) y el reloj (6 columnas) a doble alto.
- [ ] A 1920×720 y 1400×720, en los 4 modos, no hay scroll de página y ninguna card recorta su contenido. La hora del reloj entra en una sola línea.
- [ ] Los sensores solo se consultan en System (verificable en la pestaña Network de DevTools).
- [ ] Ninguna card tiene botones de navegación: ni "Pomodoro Timer", ni "Back", ni "View Camera".
- [ ] Con una sesión Pomodoro corriendo, el botón Focus del dock muestra `mm:ss`, que baja cada segundo, y un punto rojo (focus) o verde (rest). En pausa, el punto queda atenuado.
- [ ] El reloj muestra el clima integrado (ícono, °C, descripción y ubicación) en los 4 modos. Humedad, viento, lluvia y sensación solo aparecen en Home.
- [ ] En System, el reloj muestra abajo el selector "Refresh:" con 0.5s, 1s, 2s, 3s, 4s y Manual. Elegir Manual muestra el botón de refresco, y ese botón dispara una consulta.
- [ ] Con LHM detenido, en System aparece "Disconnected" junto al selector.
- [ ] El calendario muestra el mes y año actuales en inglés y arranca en Day.
- [ ] La vista Day tiene franjas de 00:00 a 23:00 y abre con scroll en la hora actual − 1. Cada evento de hoy ocupa 60px por hora de duración, alineado con su hora de inicio.
- [ ] La vista Week muestra de lunes a domingo la semana actual, con hoy resaltado en cian, y los eventos de cada día ordenados por hora como "HH:MM title".
- [ ] Los eventos usan los 5 colores del mockup (flamingo, peacock, tomato, grape, sage).
- [ ] Entre 640 y 1399px, el dock es lateral y los módulos de cada modo se apilan en 2 columnas sin scroll horizontal.
- [ ] Por debajo de 640px, el dock es una barra horizontal abajo que no tapa la última card, y el grid tiene 1 columna.
- [ ] Las vistas Pomodoro y Cámara funcionan igual que antes (timer, sonidos, notificaciones, stream, PTZ, zoom), solo sin botón Back.
- [ ] `CLAUDE.md` y `README.md` describen el dock, los 4 modos y el calendario.
- [ ] `resources/liquid_glass_calendar.html` está trackeado en git.

## Decisiones tomadas y descartadas

- **Sí: el dock es la única navegación.** Decisión explícita del usuario. Evita navegación duplicada, como en el mockup.
- **Sí: indicador `mm:ss` en el botón Focus del dock.** Decisión explícita del usuario. Reemplaza el indicador del botón Pomodoro del reloj (SPEC 06), que se elimina.
- **No: mantener los botones de las cards junto al dock.** Habría navegación duplicada.
- **Sí: selector de intervalo dentro del reloj, con las opciones actuales.** Decisión explícita del usuario. Es cambio de disposición, no de comportamiento.
- **No: opciones 1s/5s/10s/30s del mockup.** Cambiarían el comportamiento del polling y quitarían Manual.
- **Sí: todo en inglés.** Decisión explícita del usuario. Es consistente con la app actual. Los textos en español del mockup no se copian.
- **Sí: dock lateral desde 640px y barra inferior en móvil.** Decisión explícita del usuario. En móvil un dock lateral de ~110px le come demasiado ancho al contenido.
- **Sí: calendario con eventos mock tipados y layout calculado.** Decisión explícita del usuario. La integración con Google solo reemplaza `getMockCalendarEvents` y no reescribe la card.
- **No: copiar el markup estático del mockup con px y fechas fijas.** Habría que reescribirlo entero al integrar Google.
- **Sí: vista Day de 00:00 a 23:00 con auto-scroll a la hora actual.** Decisión explícita del usuario. Un evento real fuera de 08–21 no queda invisible.
- **No: persistir el toggle Day/Week ni la vista activa.** Decisión explícita del usuario. Mantiene el criterio de los SPEC 05 y 07.
- **No: línea de "hora actual".** Decisión explícita del usuario. No está en el mockup y puede ir en el spec de Google.
- **Sí: las 4 mini-stats del clima en Home.** Decisión explícita del usuario. El mockup muestra 2, pero así no se pierden lluvia y sensación al eliminar la card Weather.
- **Sí: vista inicial Home, salvo que haya una sesión Pomodoro activa.** Decisión explícita del usuario. Home es la vista principal del mockup, y se mantiene la regla del SPEC 06 de reabrir la sesión activa.
- **Sí: "Disconnected" junto al selector de intervalo.** Decisión explícita del usuario. Solo es relevante en System, donde corre el polling.
- **Sí: `data-mode` en `.dashboard` en lugar de `.pomodoro-mode` / `.camera-mode`.** Un solo mecanismo para 4 modos, igual que el mockup.
- **No: renderizar todos los módulos y ocultarlos con CSS como el mockup.** Montaría las cards de sensores, el stream de cámara y el polling fuera de su modo. App sigue montando solo los módulos del modo activo.
- **Sí: `useFullscreen` como hook.** El dock necesita la lógica pero no el botón redondo actual. Así se reusa sin duplicar el manejo de prefijos `webkit`.
- **Sí: la hora de Home con `clamp(5rem, 7.8vw, 9.5rem)`.** A 1920px da los 9.5rem del mockup. A 1400px baja para entrar en las 8 columnas.
- **No: animar las transiciones entre modos.** Mismo criterio que el SPEC 11. Va en otro spec si se quiere.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| La hora a 9.5rem no entra en las 8 columnas de Home a 1400px. | `clamp()` con tope por `vw`. El paso 9 y el criterio de 1400×720 lo verifican. |
| En System, el reloj (hora + clima en fila + selector abajo) no entra en la fila de ~330px, o el selector de 6 opciones + Manual + "Disconnected" no entra en 10 columnas a 1400px. | Selector absoluto abajo como el mockup. Si no entra, el paso 9 achica `.seg-btn` y oculta el label "Refresh:" a <1600px. |
| Al quitar la barra superior, el `max-height: 720px` deja la grilla más alta que antes (672px). Las cards de System pueden cambiar de proporción. | El mockup usa 720px con `padding: 24px` en el `body`. El paso 9 revisa la GPU (gauge, 2 barras y fan) como en el SPEC 11. |
| El dock fijo tapa contenido en tablet o móvil. | `padding-left` / `padding-bottom` en el `body` reservan su espacio. Hay criterios de aceptación en ambos rangos. |
| Eventos superpuestos de Google se dibujan uno encima del otro en la vista Day. | Fuera de alcance. El mock no genera superposiciones, y el spec de integración debe definir el layout en columnas. |
| El título del mes y el "hoy" de la semana no cambian si la app queda abierta pasada la medianoche. | Aceptado en este spec. Se recalcula al cambiar de modo, porque la card se vuelve a montar. El spec de Google puede agregar un tick diario. |

## Lo que **no** está en este spec

- Integración con Google Calendar.
- Línea de hora actual, eventos de todo el día, superpuestos o que cruzan medianoche.
- Navegación entre días o semanas y edición de eventos.
- Persistencia de la vista o del toggle Day/Week.
- Animaciones entre modos.
- Cambios de contenido en las cards de sensores, Pomodoro y Cámara.
- Traducción al español y nuevas opciones de intervalo.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
