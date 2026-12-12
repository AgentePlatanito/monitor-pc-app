# 21 — Atajos de teclado en toda la app y vista de leyenda

**Estado:** Implementado
**Depende de:** SPEC 06, SPEC 10, SPEC 12, SPEC 17, SPEC 20
**Fecha:** 2026-11-06

**Objetivo:** Controlar la navegación, la creación y el guardado de notas, el Pomodoro y la pantalla completa con atajos globales de teclado, y listarlos todos en una vista nueva del dock.

## Alcance

**Incluido:**

- **Listener global (`src/hooks/useGlobalShortcuts.ts`, usado por `App.tsx`):**
  - Un solo listener de `keydown` en `window`.
  - Se ignora `event.repeat`.
  - Las teclas se comparan con `event.code` (`Digit1`, `KeyN`, `KeyP`, `KeyS`, `F11`), así no dependen de la distribución del teclado.
  - La combinación debe ser exacta. `Ctrl+Alt` (AltGr en teclados en español), `Shift` y `Meta` extra no disparan nada.
  - Los atajos con modificador funcionan aunque el foco esté en un campo de texto o en el editor de notas.
  - Cada atajo reconocido llama a `preventDefault()`, aunque quede ignorado por un panel abierto.
- **Navegación:**

  | Atajo | Vista |
  | --- | --- |
  | `Ctrl+1` | Vista anterior |
  | `Ctrl+2` | Vista siguiente |
  | `Ctrl+3` | Home |
  | `Ctrl+4` | Tasks |
  | `Ctrl+5` | Notes |
  | `Ctrl+6` | System |
  | `Ctrl+7` | Focus |
  | `Ctrl+8` | Camera |
  | `Ctrl+9` | Keys (vista nueva) |

  - Anterior y siguiente siguen el orden del dock y son circulares: desde Home, `Ctrl+1` va a Keys, y desde Keys, `Ctrl+2` va a Home.
  - Mantener pulsada la tecla no avanza varias vistas, porque se ignora `event.repeat`.
  - Solo los dígitos de la fila superior, no los del teclado numérico.
- **Nota nueva, `Alt+N`, desde cualquier vista:**
  - Va a Notes y abre el panel de nota nueva, con el foco en el título.
  - Si estaba activo el filtro Archived, lo apaga antes de abrir el panel.
  - La etiqueta activa del filtro se preselecciona, como con `+`.
  - Si Notes todavía carga, el panel se abre al quedar `ready`. Si hay una mutación en curso, espera a que termine.
  - Si la carga termina sin `ready` (sin configurar, LAN, esquema incompleto o fallo), la petición se descarta y se ve el estado que ya existe.
  - Cambiar de vista antes de que se abra también descarta la petición.
- **Guardar nota, `Ctrl+S`:**
  - Con el panel de nota abierto ejecuta `requestClose`, el mismo flujo que Esc: guarda si hay cambios y cierra.
  - Funciona al crear y al editar.
  - Sin cambios cierra sin llamar a Notion. Una nota nueva vacía se descarta.
  - Si Notion falla, el panel queda abierto con "Couldn't save", Retry y Discard. Volver a pulsar `Ctrl+S` reintenta.
  - Sin panel de nota abierto no hace nada, pero se captura en toda la app para que no aparezca "Guardar página" del navegador.
  - No se aplica a los paneles de tarea, que siguen con su botón Save.
- **Paneles abiertos:**
  - Con un panel de nota o de tarea abierto (`.task-edit-panel` en el DOM), `Ctrl+1…9` y `Alt+N` se ignoran. Así un borrador nunca se pierde.
  - `Ctrl+S`, `Alt+P` y `F11` siguen activos, porque no desmontan el panel.
  - Popovers del calendario y carpetas del dock no bloquean: no tienen borrador.
- **Pomodoro, `Alt+P`, desde cualquier vista:**
  - Hace lo mismo que el botón Play/Pause (`handlePlayPause` de `App.tsx`): inicia, pausa o reanuda, y pide permiso de notificaciones al iniciar.
  - No cambia de vista. El botón Focus del dock muestra la cuenta atrás.
- **Pantalla completa, `F11`:**
  - Usa el mismo `toggle` de `useFullscreen` que el botón Full, y el dock refleja el estado.
  - Sin soporte de la API (`isSupported` falso) no se captura.
- **Cámara:**
  - Sin cambios de código. Flechas, `H` y `+` / `-` siguen en `CameraCard.tsx`, solo en Camera y con el stream en vivo.
  - Se listan en la leyenda.
- **Vista nueva "Keys":**
  - `AppView` suma `'shortcuts'`. El modo no se persiste, como los demás.
  - Séptimo botón del dock: etiqueta "Keys", ícono `Keyboard`, después de Camera y antes del divisor de Full.
  - `src/components/ShortcutsCard.tsx`, `.card.module-shortcuts`, con el reloj al lado.
  - Desde 1400px: 14 + 6 columnas a doble alto, sumando `shortcuts` a los selectores de Tasks / Notes / Camera. De 640 a 1399px y por debajo de 640px sigue la grilla de esos modos.
  - Grupos con encabezado, en columnas según el ancho. Cada fila tiene las teclas en `<kbd>` y la acción en inglés, como el resto de la interfaz. Hace scroll dentro de la tarjeta si no entra.
  - Contenido estático, sin estados de carga ni de error.
- **Leyenda completa (`src/constants/shortcuts.ts`):**
  - **Navigation:** `Ctrl+1` (previous view), `Ctrl+2` (next view) y `Ctrl+3…9`, una fila por vista.
  - **General:** `Alt+P` (start or pause Pomodoro), `F11` (toggle full screen), `Esc` (close the open panel or popover).
  - **Notes:** `Alt+N` (new note), `Ctrl+S` (save and close).
  - **Note editor:** `Ctrl+B`, `Ctrl+I`, `Ctrl+U`, `Ctrl+Z`, `Tab` / `Shift+Tab` (list level).
  - **Tasks:** `Enter` en el título del panel de crear (create task). Al implementar se confirma cada `Enter` existente de `TaskCreatePanel.tsx` y `TaskEditPanel.tsx`, y se listan todos.
  - **Camera (when live):** flechas (move), `H` (center), `+` / `-` (zoom).
- **Documentación:** `CLAUDE.md` (navegación, modos y atajos).

**Fuera de alcance (para specs futuros):**

- Atajos personalizables o persistidos.
- Atajo para crear tareas, y `Ctrl+S` en paneles de tarea.
- Mostrar la tecla en los botones o tooltips del dock.
- Tecla `M` para silenciar la cámara.
- Controlar la cámara desde otra vista.
- Panel flotante de leyenda con `?`.
- Dígitos del teclado numérico.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

No hay datos persistidos ni rutas nuevas. Cambian o aparecen estos tipos y constantes:

```ts
// src/App.tsx
export type AppView = 'home' | 'tasks' | 'notes' | 'system' | 'pomodoro' | 'camera' | 'shortcuts';

// src/constants/shortcuts.ts
export const SHORTCUT_VIEWS: { code: string; view: AppView; label: string }[]; // en orden del dock: Digit3 → home, …, Digit9 → shortcuts
export const SHORTCUT_PREVIOUS_CODE = 'Digit1';
export const SHORTCUT_NEXT_CODE = 'Digit2';
export const SHORTCUT_GROUPS: { title: string; items: { keys: string[]; action: string }[] }[];
```

Nuevas props de `NotesCard`:

```ts
newNoteRequested: boolean;     // Alt+N pendiente, estado de App
onNewNoteHandled: () => void;  // abierto o descartado
```

Convenciones:

- `App` pone `newNoteRequested` en `true` con `Alt+N` y lo limpia al cambiar a otra vista.
- La lista de `SHORTCUT_VIEWS` alimenta el listener, el orden de anterior y siguiente, y el grupo Navigation de la leyenda.

## Archivos

- **Nuevos:**
  - `src/hooks/useGlobalShortcuts.ts`
  - `src/constants/shortcuts.ts`
  - `src/components/ShortcutsCard.tsx`
- **Modificados:**
  - `src/App.tsx`: tipo `AppView`, listener, modo nuevo y `newNoteRequested`.
  - `src/components/SideDock.tsx`: botón Keys.
  - `src/components/NotesCard.tsx`: atiende `newNoteRequested`.
  - `src/components/NoteEditPanel.tsx`: `Ctrl+S` llama a `requestClose`.
  - `src/App.css`: grilla, tamaños del reloj y estilos de la leyenda.
  - `CLAUDE.md`

## Plan de implementación

1. **Vista Keys vacía.** `AppView`, botón del dock, `ShortcutsCard.tsx` con solo el título, y selectores de grilla y reloj en `App.css`. Prueba manual: clic en Keys muestra la tarjeta y el reloj en los tres rangos de ancho.
2. **Navegación.** `SHORTCUT_VIEWS` y `useGlobalShortcuts.ts` con `Ctrl+1…9`. Prueba manual: `Ctrl+1` y `Ctrl+2` recorren las vistas en círculo, y `Ctrl+3…9` van directo, también con el foco en la búsqueda de Notes.
3. **Bloqueo por panel.** El listener consulta `.task-edit-panel` y captura el atajo sin navegar. Prueba manual: con un panel de tarea abierto, `Ctrl+1` no cambia de vista.
4. **`Alt+P` y `F11`.** Usan `handlePlayPause` y `useFullscreen().toggle`. Prueba manual: `Alt+P` desde Home inicia la sesión, y `F11` cambia el botón Full a Exit.
5. **`Ctrl+S`.** Captura global en el hook y un listener propio en `NoteEditPanel.tsx`, que llama a `requestClose`. Prueba manual: editar una nota, `Ctrl+S`, y ver el cambio en Notion.
6. **`Alt+N`.** `newNoteRequested` en `App` y atención en `NotesCard` cuando `isReady` y sin mutación. Prueba manual: desde Home se abre el panel al terminar de cargar Notes.
7. **Leyenda.** `SHORTCUT_GROUPS`, render con `<kbd>` y estilos. Se confirman los `Enter` de los paneles de tarea.
8. **Documentación.** `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no suma dependencias.
- [ ] `Ctrl+3` a `Ctrl+9` abren Home, Tasks, Notes, System, Focus, Camera y Keys, en ese orden.
- [ ] Desde Tasks, `Ctrl+1` abre Home y `Ctrl+2` abre Notes.
- [ ] Desde Home, `Ctrl+1` abre Keys. Desde Keys, `Ctrl+2` abre Home.
- [ ] Mantener pulsado `Ctrl+2` avanza una sola vista.
- [ ] En una ventana normal de Chrome con varias pestañas, `Ctrl+1…9` cambia de vista sin cambiar de pestaña.
- [ ] `Ctrl+2` y `Ctrl+3` funcionan con el foco en la búsqueda de Notes.
- [ ] `AltGr+1…9` y `Ctrl+Shift+1…9` no cambian de vista.
- [ ] Con un panel de nota, de crear tarea o de editar tarea abierto, `Ctrl+1…9` y `Alt+N` no cambian nada y el borrador sigue intacto.
- [ ] `Alt+N` desde Home abre Notes con el panel de nota nueva y el foco en el título.
- [ ] `Alt+N` con el filtro Archived activo lo apaga y abre el panel.
- [ ] `Alt+N` con un filtro de etiqueta activo preselecciona esa etiqueta.
- [ ] `Alt+N` con Notion sin configurar muestra el mensaje actual y no abre un panel después.
- [ ] Pulsar `Alt+N` en Home y cambiar a Tasks antes de que Notes cargue no abre el panel al volver a Notes.
- [ ] `Ctrl+S` en una nota nueva con texto crea la página en Notion y cierra el panel.
- [ ] `Ctrl+S` con el foco dentro del editor guarda el contenido escrito.
- [ ] `Ctrl+S` en una nota sin cambios cierra el panel sin llamar a `/api/notes/update`.
- [ ] `Ctrl+S` en una nota nueva vacía cierra el panel sin crear ninguna página.
- [ ] Con Notion caído, `Ctrl+S` deja el panel con "Couldn't save", Retry y Discard, y el texto intacto.
- [ ] `Ctrl+S` sin panel de nota abierto no abre el diálogo "Guardar página" del navegador.
- [ ] `Alt+P` desde Home inicia la sesión sin cambiar de vista, y el botón Focus muestra `mm:ss`.
- [ ] Un segundo `Alt+P` pausa la sesión, y un tercero la reanuda.
- [ ] `F11` entra y sale de pantalla completa, y el botón del dock alterna entre Full y Exit.
- [ ] En Camera con el stream en vivo, las flechas, `H` y `+` / `-` siguen funcionando.
- [ ] El dock muestra Keys después de Camera, con `aria-current="page"` cuando está activa.
- [ ] La vista Keys lista cada atajo de este spec, y cada fila indica una acción que el atajo ejecuta.
- [ ] Desde 1400px, Keys ocupa 14 columnas y el reloj 6, sin scroll de página.
- [ ] Por debajo de 640px, la leyenda se ve en una columna y es legible.

## Decisiones tomadas y descartadas

- **Sí: `Ctrl+1` anterior, `Ctrl+2` siguiente y `Ctrl+3…9` directo.** Elección del usuario. Recorrer vistas con dos teclas cercanas es más sencillo que recordar una por vista.
- **No: `Ctrl+1…7`, una tecla directa por vista desde el 1.** Fue la primera versión de este spec, y el usuario la encontró complicada.
- **No: `Alt+1…6`, letras sueltas ni secuencias.** El usuario prefirió `Ctrl`. Las letras sueltas y las secuencias no funcionan mientras se escribe.
- **Sí: anterior y siguiente circulares.** Evita un tope en Home y en Keys. No se preguntó por separado y es fácil de cambiar al revisar.
- **Sí: `Ctrl+9` para la vista Keys.** Sigue el orden del dock. No se preguntó por separado y es fácil de cambiar al revisar.
- **Sí: comparar con `event.code`.** No depende de la distribución del teclado.
- **Sí: exigir la combinación exacta.** AltGr se reporta como `Ctrl+Alt`, y sin esta regla escribir `@` o `#` en un teclado en español podría cambiar de vista.
- **Sí: leyenda como vista del dock.** Elección del usuario.
- **No: panel flotante con `?`.** Sería una segunda forma de mostrar lo mismo.
- **Sí: `Alt+N` y `Ctrl+S` desde cualquier vista.** Elección del usuario.
- **Sí: `Ctrl+S` reutiliza `requestClose`.** Hereda los casos de sin cambios, nota vacía y fallo del SPEC 17.
- **Sí: ignorar navegación y `Alt+N` con un panel abierto.** Elección del usuario. Nunca se pierde un borrador, a cambio de que la tecla no responda hasta cerrar.
- **No: comportarse como clic en el dock.** Un guardado fallido se perdería sin aviso, y un panel de tarea descartaría sus cambios.
- **Sí: detectar el panel con `.task-edit-panel`.** Los tres paneles ya comparten la clase, y evita subir su estado hasta `App`.
- **Sí: `Alt+P` igual que Play.** Elección del usuario.
- **Sí: `F11` con el `toggle` del botón Full.** Elección del usuario.
- **Sí: dejar las teclas de la cámara como están y listarlas.** Elección del usuario. `CameraCard` solo está montada en su vista.
- **Sí: sin librería de atajos.** Son pocos atajos fijos, y un listener basta.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Un navegador no permite capturar `Ctrl+1…9` | Según lo conocido Chrome y Edge no reservan esas teclas, pero está sin probar. Hay un criterio de aceptación con varias pestañas. La ventana `--app` de `monitor.bat` no tiene pestañas. |
| `F11` lo procesa el navegador antes que la página al salir de pantalla completa | El resultado es el mismo: sale de pantalla completa, y `fullscreenchange` actualiza el botón. |
| `monitor.bat` abre la ventana en pantalla completa del navegador, que la API no detecta | Es el mismo comportamiento del botón Full, sin cambios. Se comprueba en el paso 4. |
| `Alt+P` inicia una sesión sin querer | Aceptado por el usuario. El dock muestra la cuenta atrás y se puede pausar con la misma tecla. |
| Un atajo nuevo queda fuera de la leyenda | `SHORTCUT_VIEWS` alimenta el listener y la leyenda. Los demás se revisan con el último criterio sobre Keys. |

## Lo que **no** está en este spec

- Atajos personalizables.
- Atajo para crear tareas, y `Ctrl+S` en paneles de tarea.
- Teclas visibles en el dock.
- `M` para silenciar la cámara, o control de la cámara desde otra vista.
- Panel flotante con `?`.
- Teclado numérico.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
