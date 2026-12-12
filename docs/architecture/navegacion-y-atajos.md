# Navegación y atajos de teclado

Guía de la navegación (side dock, vistas, paneles) y de los atajos globales (specs 12, 21 y 22).

## Side dock

- `src/components/SideDock.tsx` es la única navegación en pantalla. Tiene los botones Home, Tasks, Notes, System, Focus (Pomodoro) y Camera, más un botón Full (pantalla completa, con `src/hooks/useFullscreen.ts`).
- No hay botón Keys: esa vista solo se abre con `Alt+K`, y mientras está abierta ningún botón del dock está activo.
- **Desde 640px:** vertical a la izquierda. `body` reserva `padding-left: 130px`. Su alto se limita al del viewport, con `overflow-y: auto` cuando los botones no caben.
- **Por debajo de 640px:** una barra de ancho completo abajo. `body` reserva `padding-bottom`. La barra usa `overflow-x: auto` y los botones miden al menos 56px de ancho.
- Las cards no tienen botones de navegación.
- Con una sesión activa, el botón Focus muestra `mm:ss` y un punto rojo (focus) o verde (rest).

## Vista activa (`AppView`)

- `AppView` en `App.tsx`: `'home' | 'tasks' | 'notes' | 'system' | 'pomodoro' | 'camera' | 'shortcuts'`.
- La vista activa no se persiste. La app abre en Focus si se restauró una sesión de Pomodoro en marcha o en pausa; si no, en Home.
- Excepción: `?view=tasks` abre Tasks. Lo deja el inicio de sesión lanzado desde la card de Tasks, y `App.tsx` lo quita con `history.replaceState` al cargar.

## Bloqueo con un panel abierto

- Un panel abierto es un `.task-edit-panel` en el DOM (`isPanelOpen` en `src/hooks/usePanelDismiss.ts`).
- Mientras haya uno, `selectView` ignora los clics del dock en vistas y `usePanelDismiss` ignora los clics sobre `.dock`. Así un borrador nunca se desmonta por clicar el dock. `Full` sigue activo.

## Atajos globales (specs 21 y 22, todos para la mano izquierda)

- `src/hooks/useGlobalShortcuts.ts`, usado por `App.tsx`, es un único listener `keydown` sobre `window`.
- Las teclas se comparan con `event.code` (códigos en `src/constants/shortcuts.ts`), y la combinación debe ser exacta: `Alt` solo, sin `Ctrl` / `Shift` / `Meta`. AltGr se reporta como `Ctrl+Alt`, así que `AltGr+1` / `AltGr+2` nunca navegan.
- Los atajos funcionan con el foco en un campo de texto o en el editor de notas.
- Todo atajo reconocido llama a `preventDefault()`, también con `event.repeat` (que no ejecuta nada) y cuando un panel abierto lo bloquea. Las teclas no reconocidas no se tocan, así que `Ctrl+1…9` siguen cambiando de pestaña en Chrome.

| Atajo | Acción |
| --- | --- |
| `Alt+1` / `Alt+2` | Vista anterior / siguiente según `SHORTCUT_CYCLE_VIEWS`: las 6 vistas del dock en orden del dock, circular, nunca Keys. `DOCK_ITEMS` de `SideDock` mantiene el mismo orden. No hay un atajo por vista. |
| `Alt+K` | Alterna la vista Keys. Desde una vista del dock la guarda en `viewBeforeShortcuts` (`App.tsx`, nunca `'shortcuts'`) y abre Keys; desde Keys vuelve a ella. Estando en Keys, `Alt+1` / `Alt+2` cuentan desde `viewBeforeShortcuts` (el hook recibe `cycleView`). |
| `Alt+A` | Va a Notes y abre una nota nueva. `App` guarda `newNoteRequested`, que se limpia al cambiar a otra vista (`selectView`, usado también por el dock). `NotesCard` abre el panel (Archived apagado, etiqueta activa preseleccionada) en cuanto está listo y sin mutación en curso, o descarta el pedido si la carga termina de otra forma o ya hay un panel abierto. |
| `Ctrl+S` | Se captura en todas partes para que nunca se abra el "Guardar página" del navegador. `NoteEditPanel.tsx`, `TaskCreatePanel.tsx` y `TaskEditPanel.tsx` actúan con sus propios listeners: `NoteEditPanel` llama a `requestClose`; los paneles de tareas ejecutan `create` / `save`. |
| `Alt+S` | Ejecuta `handlePlayPause` sin cambiar de vista. |
| `Alt+F` y `F11` | Ejecutan el toggle de `useFullscreen`. Ninguno se captura si no existe la Fullscreen API. |

- **Con un panel abierto** (`.task-edit-panel` en el DOM), `Alt+1`, `Alt+2`, `Alt+K` y `Alt+A` no hacen nada, para que nunca se pierda un borrador. `Ctrl+S`, `Alt+S`, `Alt+F` y `F11` siguen activos. Los popovers del calendario y las carpetas del dock no bloquean.
- Las teclas de la cámara siguen en `CameraCard.tsx` (ver [camara.md](camara.md)).

## Vista Keys

- Solo con `Alt+K`. `ShortcutsCard.tsx`, `.card.module-shortcuts`, con el Clock al lado.
- Leyenda estática a partir de `SHORTCUT_GROUPS`: grupos en columnas de al menos 260px, cada tecla en un `<kbd>`, y scroll dentro de la card.
- **Todo atajo nuevo se añade a `SHORTCUT_GROUPS`.**
