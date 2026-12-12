# Focus (Pomodoro)

Guía del temporizador Pomodoro: el estado, la restauración de sesión, los sonidos y las notificaciones (specs 05 y 06).

## Dónde vive

- `usePomodoroTimer` y `useDesktopNotifications` se usan en `App.tsx`, no en `PomodoroCard`, para que el temporizador, los sonidos y las notificaciones sigan corriendo mientras se ve otra vista.
- `PomodoroCard.tsx` es solo presentación: recibe `settings`, `state` y los callbacks.
- El side dock muestra `mm:ss` y un punto rojo (focus) o verde (rest) en el botón Focus mientras hay una sesión activa (ver [navegacion-y-atajos.md](navegacion-y-atajos.md)).
- `Alt+S` ejecuta `handlePlayPause` desde cualquier vista.

## Estado (`src/types/pomodoro.ts`)

- `PomodoroPhase`: `'idle' | 'focus' | 'rest' | 'done'`.
- `PomodoroState`: `phase`, `currentRep`, `timeRemainingSeconds` e `isRunning`.
- `PomodoroSettings`: `focusMinutes`, `restMinutes` y `totalReps`.
  - Por defecto 20 / 5 / 4 (`DEFAULT_POMODORO_SETTINGS`).
  - Límites `POMODORO_SETTING_LIMITS`: focus 1–120, rest 1–60, reps 1–20.
- Transiciones (`nextPhaseState` en `src/hooks/usePomodoroTimer.ts`):
  - `idle` → `focus`.
  - `focus` → `rest`, o → `done` si era la última rep.
  - `rest` → `focus` con `currentRep + 1`.

## Temporizador (`src/hooks/usePomodoroTimer.ts`)

- **Tiempo de pared, no un contador:** al arrancar se guarda `phaseEndTimestamp` (epoch ms) y cada tick de 1 s recalcula el tiempo restante contra él (`reconcileWithClock`). Así sigue siendo correcto aunque el navegador frene `setInterval` en segundo plano.
- Al volver a la pestaña (`visibilitychange` → `visible`) se reconcilia al instante.
- Si se pasó el fin de una fase, `advancePhases` recorre todas las transiciones completas que caben en el excedente.
  - Emite un evento por cada fase saltada.
  - Solo suena el sonido de la última.
- Los efectos (sonido, callback de transición) corren fuera del updater de `setState`, para que el doble llamado de StrictMode no los duplique.
- **Acciones:**
  - `start`: desde `idle` / `done` suena `sessionStart`. Desde `done` arranca una sesión nueva en la rep 1.
  - `pause`: congela `timeRemainingSeconds`.
  - `reset`: vuelve a `idle` y borra el progreso guardado.
  - `skip`: pasa a la fase siguiente con su sonido y su evento. No hace nada en `idle` / `done`.
  - `updateSettings`: valores sujetos a los límites; en `idle` actualiza el tiempo mostrado.
- **Ajustes en la card:**
  - Se editan solo en `idle`; en otra fase quedan bloqueados (`.is-disabled`).
  - Cada input guarda el texto localmente y confirma en `blur` / Enter.
  - Vacío o no numérico vuelve al valor por defecto, y el resto se ajusta a los límites.

## Persistencia y restauración

- localStorage `pomodoro-timer-state` (`POMODORO_STORAGE_KEY`), versión 1 (`PersistedTimerStateV1`), en `src/services/timerPersistence.ts`.
- Se escribe en cada cambio de estado o de ajustes, sin debounce. `phaseEndTimestamp` solo se guarda mientras corre; en pausa manda el `timeRemainingSeconds` congelado.
- Una sesión terminada (`done`) se guarda como un registro `idle` limpio que conserva los ajustes.
- `loadPersistedState` valida toda la forma (JSON, versión, tipos, fase). Ante cualquier cosa inesperada devuelve `null` y la app arranca como si no hubiera nada guardado.
- Guardar y leer son best-effort: un localStorage no disponible nunca rompe el temporizador.
- **Al montar** (`createInitialSnapshot`):
  - Una sesión en pausa se restaura tal cual.
  - Una en marcha se reconcilia con el reloj, igual que `reconcileWithClock`.
  - Los sonidos y eventos de las transiciones ocurridas con la pestaña cerrada **se descartan**: el estado simplemente aparece al día.
- `App.tsx` abre en la vista Focus si la fase restaurada es `focus` o `rest`; si no, en Home.

## Sonidos

- `SOUND_URLS` en `src/constants/pomodoro.ts`, archivos en `public/sounds/`:

  | Evento | Archivo |
  | --- | --- |
  | Fin de focus | `ui_liquid_rest.mp3` |
  | Fin de rest | `ui_liquid_focus.mp3` |
  | Sesión completa | `ui_liquid_session_complete.mp3` |
  | Inicio de sesión | `ui_liquid_focus.mp3` |

- `new Audio(url).play()`. El rechazo por la política de autoplay (p. ej. tras recargar sin gesto del usuario) se ignora.

## Notificaciones de escritorio (`src/hooks/useDesktopNotifications.ts`)

- El permiso **nunca** se pide al montar, para que el dashboard no muestre un aviso al cargar: `handlePlayPause` llama a `requestPermissionIfNeeded()` en el primer Play.
- `notify` solo actúa con el permiso `granted`. Al hacer clic en la notificación se enfoca la ventana.
- Textos (título "Pomodoro Timer"):
  - "Focus finished, starting Rest".
  - "Rest finished, starting Focus (Rep n)".
  - "Session complete!".
- Ícono: un círculo SVG con degradado según la fase, en data URI (`src/services/notificationIcon.ts`).
- Con el permiso `denied` o sin soporte, la card muestra "Desktop notifications are unavailable."

## Card (`PomodoroCard.tsx`)

- Orbes animados por tema (`theme-idle` / `theme-focus` / `theme-rest`).
- Badge de fase (Standby / Focus / Rest / Done), `REP n / total`, `mm:ss` y el texto de la fase.
- Controles: Reset, Play/Pause y Skip (deshabilitado en `idle` / `done`).
