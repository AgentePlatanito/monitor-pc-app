# 06 — Lógica del Pomodoro: timer, sonidos, notificaciones y persistencia

**Estado:** Implementado
**Depende de:** SPEC 05
**Fecha:** 2026-10-11

**Objetivo:** Dar vida a la card Pomodoro del spec 05 portando la lógica de `../pomodoro-timer-app`: timer, temas Focus/Rest, sonidos, notificaciones de escritorio y persistencia. El timer sigue corriendo en segundo plano mientras se ve el dashboard de sensores.

## Alcance

**Incluido:**
- **Lógica del timer, portada de `pomodoro-timer-app/src/hooks/usePomodoroTimer.ts`:**
  - Fases `idle` → `focus` → `rest` → `focus` … → `done`, con el contador de reps.
  - El tiempo restante se calcula contra un timestamp de fin de fase (`phaseEndTimestamp`), no decrementando un contador. Esto corrige el drift.
  - Tick de 1s, más un recálculo inmediato en `visibilitychange` al volver a la pestaña.
  - Si pasaron varias fases mientras la pestaña estaba congelada, `advancePhases` las recorre todas, emite un evento por cada transición y reproduce solo el sonido de la última.
  - Controles:
    - **Play/Pause:** alterna. Desde `idle` o `done` arranca una sesión nueva en Focus, rep 1.
    - **Reset:** vuelve a `idle` con los settings actuales.
    - **Skip:** avanza de fase manualmente. Deshabilitado (`.disabled` + `disabled`) en `idle` y `done`.
  - Los efectos secundarios (sonido y notificación) se ejecutan fuera de los updaters de `setState`, para que `StrictMode` no los duplique.
- **El hook vive en `App`, no en `PomodoroCard`:**
  - El timer, los sonidos y las notificaciones siguen funcionando al volver al System Dashboard.
  - `PomodoroCard` pasa a ser presentacional: recibe estado y handlers por props.
- **Temas visuales por fase**, portando del mockup `resources/liquid_glass_system_pomodoro.html` lo que spec 05 dejó fuera:

  | Fase | Orbes | Badge | Texto |
  | --- | --- | --- | --- |
  | `idle` | `theme-idle` | `badge-idle` "Standby" | "Ready to start" |
  | `focus` | `theme-focus` | `badge-focus` "Focus" | "Focus time" |
  | `rest` | `theme-rest` | `badge-rest` "Rest" | "Take a breather" |
  | `done` | `theme-idle` | `badge-idle` "Done" | "Session Complete!" |

  - Se portan `.theme-focus .orb-1/2/3`, `.theme-rest .orb-1/2/3`, `.badge-focus` y `.badge-rest`.
  - El ícono del botón grande alterna entre `Play` y `Pause` (ambos `weight="fill"`).
  - "REP {currentRep} / {totalReps}" y el tiempo en formato `MM:SS` salen del estado.
- **Settings (Focus / Rest / Reps):**
  - Inputs controlados, con el valor mostrado guardado en un estado local de texto.
  - El valor se confirma en `blur` o con Enter, igual que el evento `change` del mockup.
  - Al confirmar, se ajusta al rango (Focus 1–120, Rest 1–60, Reps 1–20). Si está vacío o no es un número, vuelve al default (20 / 5 / 4), y el input muestra el valor final.
  - Fuera de `idle`, los inputs se deshabilitan y el panel queda con `opacity: 0.5` y `pointer-events: none`, como el mockup.
  - En `idle`, cambiar Focus actualiza el tiempo mostrado de inmediato.
- **Sonidos:**
  - Se copian a `public/sounds/` los 3 mp3 de `pomodoro-timer-app/public/sounds/`: `ui_liquid_focus.mp3`, `ui_liquid_rest.mp3` y `ui_liquid_session_complete.mp3`.
  - Mapeo igual al original:
    - Inicio de sesión (Play desde `idle`/`done`): `ui_liquid_focus.mp3`.
    - Fin de Focus: `ui_liquid_rest.mp3`.
    - Fin de Rest: `ui_liquid_focus.mp3`.
    - Sesión completa: `ui_liquid_session_complete.mp3`.
  - `audio.play()` rechazado (política de autoplay) se ignora en silencio.
- **Notificaciones de escritorio**, portadas de `useDesktopNotifications.ts` y `notificationIcon.ts`:
  - El permiso se pide **al primer Play**, solo si `Notification.permission === 'default'`. Nunca al cargar la app ni al abrir la vista.
  - Se notifica en cada transición: fin de Focus, fin de Rest y sesión completa. Pasa tanto con la vista Pomodoro como con el dashboard de sensores abierto.
  - Textos en inglés, con título "Pomodoro Timer":
    - `focus-end`: "Focus finished, starting Rest".
    - `rest-end`: "Rest finished, starting Focus (Rep N)".
    - `session-complete`: "Session complete!".
  - El ícono es un círculo con el gradiente de la fase siguiente, generado como data-URI SVG (igual que el original).
  - Al hacer clic en la notificación se llama a `window.focus()` y se cierra la notificación.
  - Si el permiso está `denied` o la API no existe (`unsupported`), se muestra bajo los settings, dentro de la card, el texto "Desktop notifications are unavailable." (11px, blanco al 50%). Los sonidos siguen funcionando.
- **Persistencia en localStorage**, portada de `timerPersistence.ts`:
  - Clave `pomodoro-timer-state`, `version: 1`.
  - Se guarda en cada cambio de estado o settings, sin debounce. Si la fase es `done`, se guarda como un registro `idle` limpio que conserva los settings.
  - La carga valida la forma completa del registro. Si algo no cuadra, se ignora y se arranca con los defaults.
  - Si al recargar había una sesión corriendo, se reconcilia contra el reloj. Las transiciones que pasaron con la pestaña cerrada **no** reproducen sonido ni notifican.
  - Una sesión pausada se restaura pausada, con su tiempo congelado.
  - Errores de localStorage (modo privado, cuota) no rompen el timer.
- **Vista inicial al recargar:**
  - Si el estado restaurado tiene una fase distinta de `idle` (`focus` o `rest`, corriendo o pausada), la app abre directamente la vista Pomodoro, y el polling de LHM arranca pausado (spec 05).
  - En otro caso, abre el dashboard, como hoy.
  - La vista en sí sigue sin guardarse en localStorage: se deriva del estado del timer.
- **Indicador en el botón de `ClockCard`:**
  - Corriendo: "🍅 Focus 12:34" o "🍅 Rest 04:10".
  - Pausada (fase `focus`/`rest`, sin correr): "🍅 Paused 12:34".
  - `idle` y `done`: "🍅 Pomodoro Timer", como hoy.
  - Aplica en todas las vistas donde se renderiza `ClockCard`: dashboard, skeleton y vista Pomodoro.
  - El botón no cambia de tamaño entre estados: el tiempo usa `font-variant-numeric: tabular-nums`.

**No incluido (fuera de este spec):**
- Modo Estricto (ocultar pausa durante Focus).
- Tiempo restante en el título de la pestaña (`document.title`).
- Que el clic en la notificación abra la vista Pomodoro (solo enfoca la ventana).
- Control de volumen, silenciar sonidos o elegir otros sonidos.
- Presets (25/5, 50/10, HIIT) o segundos en los settings.
- Historial o estadísticas de sesiones.
- Cambios en el `manifest.webmanifest`, service worker u offline (PWA).
- Atajos de teclado.
- Cambios en el layout del modo Pomodoro de spec 05 (grid, responsive, orden de cards).
- Cambios en `useSensorData`: la pausa del polling ya existe desde spec 05.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

```ts
// src/types/pomodoro.ts — NUEVO
export type PomodoroPhase = 'idle' | 'focus' | 'rest' | 'done';

export interface PomodoroSettings {
  focusMinutes: number;
  restMinutes: number;
  totalReps: number;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  currentRep: number;
  timeRemainingSeconds: number;
  isRunning: boolean;
}

export type PhaseTransitionEvent = 'focus-end' | 'rest-end' | 'session-complete';

export interface PhaseTransitionContext {
  currentRep: number;
  totalReps: number;
}

export type NotificationPermissionState = 'unsupported' | 'default' | 'granted' | 'denied';

export interface PersistedTimerStateV1 {
  version: 1;
  settings: PomodoroSettings;
  phase: PomodoroPhase;
  currentRep: number;
  timeRemainingSeconds: number;
  isRunning: boolean;
  phaseEndTimestamp: number | null; // epoch ms, solo si isRunning
}
```

```ts
// src/constants/pomodoro.ts — NUEVO
export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = { focusMinutes: 20, restMinutes: 5, totalReps: 4 };
export const POMODORO_SETTING_LIMITS = {
  focusMinutes: { min: 1, max: 120 },
  restMinutes: { min: 1, max: 60 },
  totalReps: { min: 1, max: 20 },
} as const;
export const POMODORO_STORAGE_KEY = 'pomodoro-timer-state';
export const POMODORO_STORAGE_VERSION = 1;
// SOUND_URLS: focusEnd, restEnd, sessionComplete, sessionStart → /sounds/*.mp3
```

Firmas nuevas y cambiadas:

```ts
// src/hooks/usePomodoroTimer.ts — NUEVO
export function usePomodoroTimer(options?: {
  onPhaseTransition?: (event: PhaseTransitionEvent, context: PhaseTransitionContext) => void;
}): {
  settings: PomodoroSettings;
  state: PomodoroState;
  start: () => void;
  pause: () => void;
  reset: () => void;
  skip: () => void;
  updateSettings: (partial: Partial<PomodoroSettings>) => void;
};

// src/hooks/useDesktopNotifications.ts — NUEVO (sin pedir permiso al montar)
export function useDesktopNotifications(): {
  permissionState: NotificationPermissionState;
  notify: (title: string, body: string, phase?: PomodoroPhase) => void;
  requestPermissionIfNeeded: () => void;
};

// src/services/timerPersistence.ts — NUEVO
export function loadPersistedState(): PersistedTimerStateV1 | null;
export function savePersistedState(data: PersistedTimerStateV1): void;
export function clearPersistedState(): void;

// src/services/notificationIcon.ts — NUEVO
export function notificationIconForPhase(phase: PomodoroPhase): string;

// src/components/PomodoroCard.tsx — props nuevas
interface PomodoroCardProps {
  settings: PomodoroSettings;
  state: PomodoroState;
  notificationsAvailable: boolean; // false si denied o unsupported
  onPlayPause: () => void;
  onReset: () => void;
  onSkip: () => void;
  onUpdateSettings: (partial: Partial<PomodoroSettings>) => void;
  onBack: () => void;
}

// src/components/ClockCard.tsx — props nuevas
interface ClockCardProps {
  onPomodoroClick: () => void;
  pomodoro: PomodoroState; // para el indicador del botón
}

// src/App.tsx — vista inicial derivada del timer
const [view, setView] = useState<AppView>(() =>
  pomodoro.state.phase === 'idle' ? 'dashboard' : 'pomodoro',
);
```

`formatTime(seconds)` (`MM:SS`) se define una sola vez y lo usan `PomodoroCard` y `ClockCard`. Se exporta desde `src/hooks/usePomodoroTimer.ts`, o desde un util si el lint de `react-refresh` lo exige.

Convenciones del port: estilo del monitor (punto y coma, comillas simples, Phosphor Icons en lugar de SVG inline), y sin Tailwind (las clases del original se traducen a las clases CSS del mockup ya portadas en spec 05).

## Plan de implementación

1. **Tipos, constantes y sonidos.**
   - Crear `src/types/pomodoro.ts` y `src/constants/pomodoro.ts`.
   - Copiar los 3 mp3 a `public/sounds/`.
   - La app no cambia.
2. **Persistencia e ícono de notificación.**
   - Portar `timerPersistence.ts` y `notificationIcon.ts` a `src/services/`, con los tipos y constantes nuevos.
   - Todavía no los usa nadie.
3. **Hook `usePomodoroTimer`.**
   - Portar el hook completo: `nextPhaseState`, `advancePhases`, `createInitialSnapshot`, reconcile, tick, `visibilitychange`, persistencia y sonidos.
   - Agregar el clamp de settings en `updateSettings`, como defensa además del de la UI.
   - Todavía no se usa.
4. **Hook `useDesktopNotifications`.**
   - Portarlo sin el `useEffect` que pide permiso al montar.
5. **Cablear en `App`.**
   - Instanciar `useDesktopNotifications` y `usePomodoroTimer` en `App`, con el `onPhaseTransition` que notifica (textos en inglés).
   - Derivar la vista inicial del estado restaurado.
   - El handler de Play llama a `requestPermissionIfNeeded()` antes de `start()`.
   - Pasar props a `PomodoroCard` y `ClockCard` en las tres ramas de render.
6. **`PomodoroCard` funcional.**
   - Quitar los literales y el comentario "Static Idle-state mockup".
   - Tema de orbes, badge y texto por fase, según la tabla del alcance.
   - Ícono Play/Pause, Skip deshabilitado en `idle`/`done`.
   - Inputs controlados con estado local de texto y commit en blur/Enter con clamp.
   - Panel de settings deshabilitado fuera de `idle`.
   - Aviso de notificaciones no disponibles.
7. **CSS.**
   - Portar a `App.css` `.theme-focus .orb-1/2/3`, `.theme-rest .orb-1/2/3`, `.badge-focus`, `.badge-rest`, el estado deshabilitado de `.pomodoro-settings` y `.glass-input:disabled`, y el estilo del aviso de notificaciones.
   - Agregar `tabular-nums` en `.time-display` y en el tiempo del `.pomodoro-btn`.
8. **Indicador en `ClockCard`.**
   - Etiqueta del botón según el estado, como define el alcance.
9. **Verificación manual** según los criterios de aceptación, usando settings de 1 min para recorrer las fases rápido, y revisión en 1920×720, ~1000px y ~375px.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] Con Focus=1, Rest=1, Reps=2: Play arranca en Focus "01:00", badge "Focus", orbes rojo/naranja y texto "Focus time", y la cuenta baja cada segundo.
- [ ] Al llegar a 00:00 en Focus pasa a Rest, con badge "Rest", orbes verde/cian, "Take a breather" y suena `ui_liquid_rest.mp3`.
- [ ] Al terminar Rest pasa a Focus, con "REP 2 / 2", y suena `ui_liquid_focus.mp3`.
- [ ] Al terminar el último Focus queda en `done`: "00:00", badge "Done", "Session Complete!", orbes azul/violeta, suena `ui_liquid_session_complete.mp3` y el ícono vuelve a Play.
- [ ] Desde `done`, Play arranca una sesión nueva en Focus, rep 1, y suena `ui_liquid_focus.mp3`.
- [ ] Pause congela el tiempo y Play lo retoma desde ese valor.
- [ ] Reset vuelve a Standby, "REP 1 / N" y el tiempo de Focus configurado, desde cualquier fase.
- [ ] Skip está deshabilitado en Standby y en Done. En Focus/Rest avanza de fase con su sonido y su notificación.
- [ ] En Standby, cambiar Focus a 30 y salir del input muestra "30:00".
- [ ] Escribir 500 en Reps lo deja en 20, 0 en Focus lo deja en 1, y vaciar Rest lo deja en 5 (al salir del input o con Enter).
- [ ] Fuera de Standby, los inputs no se pueden editar y el panel se ve atenuado.
- [ ] El primer Play muestra el prompt de permiso del navegador. Cargar la app o abrir la vista Pomodoro nunca lo muestra.
- [ ] Con el permiso concedido, cada transición (fin de Focus, fin de Rest, sesión completa) muestra una notificación con el texto en inglés y el ícono de gradiente.
- [ ] Con el permiso denegado, la card muestra "Desktop notifications are unavailable.", los sonidos siguen sonando y no hay errores en consola.
- [ ] Con una sesión corriendo, volver al System Dashboard no detiene el timer: los sonidos y las notificaciones siguen llegando, y al reabrir el Pomodoro el tiempo es el correcto.
- [ ] En el dashboard, el botón de `ClockCard` muestra "🍅 Focus MM:SS" / "🍅 Rest MM:SS" mientras corre, "🍅 Paused MM:SS" en pausa y "🍅 Pomodoro Timer" en Standby/Done, sin cambiar de ancho al avanzar los segundos.
- [ ] Con la pestaña en segundo plano varios minutos, al volver el tiempo es correcto (sin drift) y la fase es la que corresponde.
- [ ] Al recargar con una sesión corriendo, la app abre directo la vista Pomodoro, el tiempo es el correcto y no hay requests a LHM en la pestaña Network.
- [ ] Al recargar con una sesión pausada, la app abre la vista Pomodoro en pausa, con el mismo tiempo.
- [ ] Al recargar en Standby o después de Done, la app abre el dashboard y los settings personalizados se conservan.
- [ ] Si se recarga después de que la sesión terminó con la pestaña cerrada, no suena nada ni llegan notificaciones atrasadas.
- [ ] Con un valor corrupto en `localStorage['pomodoro-timer-state']`, la app arranca en Standby con los defaults, sin errores.
- [ ] Con `StrictMode` (dev), cada transición suena y notifica una sola vez.
- [ ] En 1920×720, en modo Pomodoro, sigue sin haber scroll ni contenido recortado, también con el aviso de notificaciones visible.
- [ ] El layout en ~1000px y ~375px sigue igual que en spec 05.

## Decisiones tomadas y descartadas

- **Sí: portar la lógica del `pomodoro-timer-app` en lugar de reescribirla.** Pedido explícito del usuario. Esa lógica ya resolvió drift, transiciones múltiples en segundo plano, StrictMode y persistencia (specs 02–05 de ese proyecto).
- **Sí: el hook vive en `App` y el timer sigue al salir de la vista.** Decisión explícita del usuario. Si viviera en `PomodoroCard`, se desmontaría con la vista y no sonaría ni notificaría mientras se ve el dashboard.
- **No: pausar o reiniciar el timer al salir de la vista.** Haría inútil el Pomodoro en un monitor dedicado a ver sensores.
- **Sí: indicador en el botón de `ClockCard`, incluso en pausa.** Decisión explícita del usuario. Es el único lugar del dashboard que ya habla del Pomodoro, y no agrega una card nueva al grid.
- **No: tiempo en `document.title`.** En pantalla completa (spec 03) la pestaña no se ve. Queda fuera.
- **Sí: portar la persistencia, y abrir la vista Pomodoro si había sesión activa.** Decisión explícita del usuario. Cambia lo que decía spec 05 ("al recargar siempre se abre el dashboard"), pero la vista sigue sin guardarse: se deriva de la fase restaurada.
- **Sí: misma clave `pomodoro-timer-state` y versión 1.** Son orígenes distintos (otro puerto), así que no hay colisión con el `pomodoro-timer-app`. Mantener el formato evita divergencias.
- **Sí: pedir permiso de notificaciones al primer Play.** Decisión explícita del usuario. El dashboard de sensores no debe mostrar un prompt al cargar. Se quita el `useEffect` de montaje del original.
- **Sí: textos en inglés (notificaciones y aviso).** Decisión explícita del usuario, coherente con el resto del dashboard.
- **Sí: clamp a min/max y commit en blur/Enter.** Decisión explícita del usuario sobre el clamp. Hacer commit en cada tecla con clamp impediría borrar el campo para escribir otro número; el blur/Enter replica el evento `change` del mockup.
- **No: `parseInt || default` tal cual el original.** Acepta valores absurdos (Reps 500, Focus negativo).
- **Sí: aviso de texto bajo settings.** Decisión explícita del usuario. Se acepta el riesgo de altura en 1920×720 (ver riesgos).
- **Sí: `done` usa el tema y el badge Idle, con el texto "Done".** Es lo que hace el mockup. No se inventa un tema nuevo.
- **Sí: sonidos en `public/sounds/` con rutas absolutas.** Igual que el original. No requiere imports de assets en Vite.
- **No: portar Tailwind ni los componentes `Controls`/`TimerDisplay`/`SettingsPanel`/`BackgroundOrbs` del original.** El monitor ya tiene el markup y CSS del mockup en `PomodoroCard` (spec 05). Solo se porta la lógica.
- **Sí: el clic en la notificación solo enfoca la ventana.** Mismo comportamiento que el original. Abrir la vista Pomodoro desde la notificación queda fuera.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Al recargar con una sesión corriendo no hubo gesto del usuario, así que el navegador puede bloquear `audio.play()` en la siguiente transición. | El rechazo se ignora en silencio y la notificación sigue llegando. Se acepta como limitación conocida. |
| En pantalla completa (spec 03) o en la PWA `display: fullscreen`, el SO puede no mostrar las notificaciones encima. | Los sonidos y el indicador del botón cubren ese caso. No se mitiga más en este spec. |
| El aviso "Desktop notifications are unavailable." agrega altura y puede recortar la card en 1920×720. | Se verifica explícitamente en los criterios. Si recorta, se reduce el `gap` de `.pomodoro-content` o el margen de `.pomodoro-settings`. |
| Con el timer en `App`, cada tick de 1s re-renderiza `App`, incluidas las 6 cards de sensores. | El tick solo corre con una sesión activa, y las cards ya re-renderizan con el polling de 1s. Si se nota, se memoiza o se aísla el estado del timer en un spec aparte. |
| El navegador congela pestañas en segundo plano por mucho tiempo, y las transiciones llegan tarde. | `advancePhases` y el recálculo en `visibilitychange` corrigen el estado al volver. Las notificaciones atrasadas se emiten en orden. |
| Los orbes con `blur(80px)` cambian de color con `transition`, y en GPUs integradas puede haber jank al cambiar de fase. | Mismo riesgo y mitigación que en spec 05. |

## Lo que **no** está en este spec

- Modo Estricto.
- Tiempo en el título de la pestaña.
- Abrir la vista Pomodoro desde la notificación.
- Volumen, mute o sonidos alternativos.
- Presets o segundos en los settings.
- Historial y estadísticas.
- PWA/offline.
- Atajos de teclado.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
