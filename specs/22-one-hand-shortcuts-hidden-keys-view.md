# 22 — Atajos para la mano izquierda y vista Keys fuera del dock

**Estado:** Implementado
**Depende de:** SPEC 21
**Fecha:** 2026-11-11

**Objetivo:** Reubicar los atajos globales para que se hagan con la mano izquierda, y sacar la vista Keys del dock para que solo se abra con `Alt+K`.

## Por qué existe este spec

El SPEC 21 dejó atajos repartidos por todo el teclado. `Ctrl+7…9`, `Alt+N`, `Alt+P` y `F11` obligan a soltar el mouse o a estirar la mano. Además, el séptimo botón del dock (Keys) hace que el dock vertical haga scroll en pantallas bajas. Este spec cambia solo las teclas y el acceso a Keys. El resto del comportamiento del SPEC 21 sigue igual.

## Alcance

**Incluido:**

- **Tabla nueva de atajos globales:**

  | Atajo | Acción | Antes (SPEC 21) | Bloqueado con un panel abierto |
  | --- | --- | --- | --- |
  | `Alt+1` | Vista anterior | `Ctrl+1` | Sí |
  | `Alt+2` | Vista siguiente | `Ctrl+2` | Sí |
  | `Alt+K` | Abrir o cerrar Keys | `Ctrl+9` | Sí |
  | `Alt+A` | Nota nueva | `Alt+N` | Sí |
  | `Alt+S` | Play/Pause del Pomodoro | `Alt+P` | No |
  | `Alt+F` | Pantalla completa | (nuevo) | No |
  | `F11` | Pantalla completa | `F11` | No |
  | `Ctrl+S` | Guardar y cerrar la nota | `Ctrl+S` | No |

- **Atajos que se quitan, sin alias:** `Ctrl+1…9`, `Alt+N` y `Alt+P` dejan de hacer algo y no se capturan. En una ventana normal de Chrome, `Ctrl+1…9` vuelve a cambiar de pestaña.
- **Desaparece el salto directo a cada vista.** No hay atajo por vista. Se navega con `Alt+1` / `Alt+2` o con el dock.
- **Reglas que se mantienen del SPEC 21:**
  - Un solo listener en `window` (`useGlobalShortcuts.ts`).
  - Las teclas se comparan con `event.code`.
  - La combinación debe ser exacta: `Alt` solo, sin `Ctrl`, `Shift` ni `Meta`. AltGr se reporta como `Ctrl+Alt`, así que `AltGr+1` (`|`) y `AltGr+2` (`@`) no navegan.
  - Funcionan con el foco en un campo de texto o en el editor de notas.
  - Cada atajo reconocido llama a `preventDefault()`, también con `event.repeat` (que no ejecuta nada) y cuando un panel abierto lo bloquea.
  - Con `.task-edit-panel` en el DOM se ignoran los atajos marcados como bloqueados en la tabla.
- **Ciclo de `Alt+1` / `Alt+2`:**
  - Recorre solo las 6 vistas del dock, en su orden, de forma circular: Home, Tasks, Notes, System, Focus, Camera.
  - Desde Home, `Alt+1` va a Camera. Desde Camera, `Alt+2` va a Home.
  - Desde Keys, cuenta a partir de la vista desde la que se entró. Si se entró desde Notes, `Alt+1` va a Tasks y `Alt+2` va a System.
- **`Alt+K`:**
  - Desde cualquier vista del dock abre Keys y guarda esa vista en `viewBeforeShortcuts`.
  - Desde Keys vuelve a `viewBeforeShortcuts`.
  - Los cambios de vista pasan por `selectView`, así que `newNoteRequested` se limpia igual que en el SPEC 21.
- **`Alt+A`:** mismo comportamiento que `Alt+N` en el SPEC 21: va a Notes, apaga Archived, preselecciona la etiqueta activa y espera a `ready` sin mutación en curso.
- **`Alt+S`:** mismo comportamiento que `Alt+P`: llama a `handlePlayPause` y no cambia de vista.
- **`Alt+F` y `F11`:** los dos usan el `toggle` de `useFullscreen`. Sin la API (`isSupported` falso) ninguno de los dos se captura.
- **Dock (`SideDock.tsx`):**
  - Se quita el botón Keys. Quedan 6 botones y el divisor con Full.
  - En Keys ningún botón del dock está activo (ninguno tiene `aria-current`).
- **Vista Keys:** `ShortcutsCard.tsx`, su grilla y el modo `'shortcuts'` de `AppView` siguen igual. Solo cambia el contenido de la leyenda.
- **Leyenda (`SHORTCUT_GROUPS`):**
  - **Navigation:** `Alt+1` (Previous view), `Alt+2` (Next view), `Alt+K` (Show or hide this legend). Sin las filas "Go to …".
  - **General:** `Alt+S` (Start or pause Pomodoro), `Alt+F` / `F11` (Toggle full screen, una sola fila con dos `<kbd>`), `Esc` (Close the open panel or popover).
  - **Notes:** `Alt+A` (New note), `Ctrl+S` (Save and close).
  - **Note editor**, **Tasks** y **Camera (when live):** sin cambios.
- **Documentación:** `CLAUDE.md` (dock, navegación y atajos).

**Fuera de alcance (para specs futuros):**

- Acceso táctil a Keys. Sin teclado (celular por LAN) la vista queda inaccesible, y está aceptado.
- Atajos personalizables o persistidos.
- Salto directo a cada vista con una tecla.
- Atajos para la mano derecha o distribuciones alternativas.
- Cambios en las teclas de la cámara, del editor de notas o de los paneles de tarea.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

No hay datos persistidos ni rutas nuevas. Cambian estas constantes y este estado:

```ts
// src/constants/shortcuts.ts
export const SHORTCUT_CYCLE_VIEWS: AppView[]; // orden del dock: home, tasks, notes, system, pomodoro, camera (reemplaza a SHORTCUT_VIEWS)
export const SHORTCUT_PREVIOUS_CODE = 'Digit1';   // con Alt
export const SHORTCUT_NEXT_CODE = 'Digit2';       // con Alt
export const SHORTCUT_LEGEND_CODE = 'KeyK';       // con Alt
export const SHORTCUT_NEW_NOTE_CODE = 'KeyA';     // con Alt
export const SHORTCUT_POMODORO_CODE = 'KeyS';     // con Alt
export const SHORTCUT_FULLSCREEN_CODE = 'KeyF';   // con Alt; F11 sin modificadores también
export const SHORTCUT_SAVE_CODE = 'KeyS';         // con Ctrl, sin cambios
export const SHORTCUT_GROUPS: { title: string; items: { keys: string[]; action: string }[] }[];
```

```ts
// src/App.tsx
const [viewBeforeShortcuts, setViewBeforeShortcuts] = useState<AppView>('home'); // vista a la que vuelve Alt+K desde Keys
```

Convenciones:

- `viewBeforeShortcuts` nunca vale `'shortcuts'`. Se actualiza solo cuando `Alt+K` entra a Keys.
- `SHORTCUT_CYCLE_VIEWS` alimenta el ciclo de `Alt+1` / `Alt+2`. `SideDock.tsx` conserva su propia lista `DOCK_ITEMS` con etiqueta e ícono, en el mismo orden.
- El hook recibe la vista base del ciclo: `view`, o `viewBeforeShortcuts` cuando `view === 'shortcuts'`.

## Archivos

- **Modificados:**
  - `src/constants/shortcuts.ts`: constantes nuevas, `SHORTCUT_CYCLE_VIEWS` y leyenda.
  - `src/hooks/useGlobalShortcuts.ts`: `Alt` en vez de `Ctrl` para navegar, `Alt+K`, `Alt+A`, `Alt+S` y `Alt+F`. Se quitan los saltos directos.
  - `src/App.tsx`: `viewBeforeShortcuts` y el handler de `Alt+K`.
  - `src/components/SideDock.tsx`: sin el botón Keys ni el ícono `Keyboard`.
  - `CLAUDE.md`
- **Sin cambios:** `ShortcutsCard.tsx`, `NotesCard.tsx`, `NoteEditPanel.tsx` y `App.css`.

## Plan de implementación

1. **Constantes.** `SHORTCUT_CYCLE_VIEWS` y los códigos nuevos en `shortcuts.ts`. `SHORTCUT_VIEWS` se quita y el hook pasa a usar la lista nueva con `Ctrl` todavía. Prueba manual: `Ctrl+1` / `Ctrl+2` recorren las 6 vistas sin pasar por Keys.
2. **Navegación con `Alt`.** El hook usa `Alt+1` / `Alt+2` y deja de reconocer `Ctrl+1…9`. Prueba manual: `Alt+2` desde Camera va a Home, y `Ctrl+3` en una ventana normal de Chrome cambia de pestaña.
3. **`Alt+K` y dock.** `viewBeforeShortcuts` en `App.tsx`, el handler de alternar y la vista base del ciclo. Se quita el botón Keys de `SideDock.tsx`. Prueba manual: desde Notes, `Alt+K` abre Keys y otro `Alt+K` vuelve a Notes.
4. **`Alt+A`, `Alt+S` y `Alt+F`.** Reemplazan a `Alt+N` y `Alt+P`, y suman `Alt+F` al `toggle` de pantalla completa. Prueba manual: `Alt+A` desde Home abre una nota nueva, `Alt+S` inicia el Pomodoro y `Alt+F` cambia el botón Full a Exit.
5. **Leyenda.** `SHORTCUT_GROUPS` con los grupos nuevos.
6. **Documentación.** `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no suma dependencias.
- [ ] El dock muestra Home, Tasks, Notes, System, Focus y Camera, y después el divisor y Full. No tiene botón Keys.
- [ ] Desde 640px, en una ventana de 720px de alto, el dock vertical no hace scroll.
- [ ] Desde Tasks, `Alt+1` abre Home y `Alt+2` abre Notes.
- [ ] Desde Home, `Alt+1` abre Camera. Desde Camera, `Alt+2` abre Home.
- [ ] Ninguna secuencia de `Alt+1` / `Alt+2` abre Keys.
- [ ] Mantener pulsado `Alt+2` avanza una sola vista.
- [ ] `Alt+1` y `Alt+2` funcionan con el foco en la búsqueda de Notes y en el editor de notas.
- [ ] `AltGr+1`, `AltGr+2`, `Ctrl+Alt+K` y `Alt+Shift+1` no cambian de vista.
- [ ] `Ctrl+1…9` ya no cambian de vista. En una ventana normal de Chrome con varias pestañas, cambian de pestaña.
- [ ] `Alt+N` y `Alt+P` ya no hacen nada.
- [ ] Desde Notes, `Alt+K` abre Keys. Un segundo `Alt+K` vuelve a Notes.
- [ ] En Keys ningún botón del dock tiene `aria-current`.
- [ ] Entrando a Keys desde Notes, `Alt+1` abre Tasks y `Alt+2` abre System.
- [ ] Clic en un botón del dock desde Keys abre esa vista.
- [ ] Con un panel de nota, de crear tarea o de editar tarea abierto, `Alt+1`, `Alt+2`, `Alt+K` y `Alt+A` no cambian nada y el borrador sigue intacto.
- [ ] `Alt+A` desde Home abre Notes con el panel de nota nueva y el foco en el título.
- [ ] `Alt+A` con el filtro Archived activo lo apaga y abre el panel.
- [ ] `Alt+A` con el foco en el editor de notas no escribe texto.
- [ ] `Alt+S` desde Home inicia la sesión sin cambiar de vista, y el botón Focus muestra `mm:ss`.
- [ ] Un segundo `Alt+S` pausa la sesión, y un tercero la reanuda.
- [ ] `Alt+S` con un panel de nota abierto alterna el Pomodoro y no guarda la nota.
- [ ] `Ctrl+S` con un panel de nota abierto sigue guardando y cerrando.
- [ ] `Alt+F` y `F11` entran y salen de pantalla completa, y el botón del dock alterna entre Full y Exit.
- [ ] `Alt+F` no abre el menú de Chrome, ni en una ventana normal ni en la ventana `--app` de `monitor.bat`.
- [ ] La vista Keys lista exactamente los atajos de la tabla de este spec, más los grupos Note editor, Tasks y Camera sin cambios.
- [ ] La leyenda no tiene filas "Go to …" ni menciona `Ctrl+1…9`, `Alt+N` ni `Alt+P`.

## Decisiones tomadas y descartadas

- **Sí: mano izquierda.** Elección del usuario. La derecha queda en el mouse.
- **Sí: solo anterior y siguiente, sin saltos directos.** Elección del usuario. Dos teclas juntas alcanzan para 6 vistas.
- **No: `Ctrl+1…6` directo con `Ctrl+Q` / `Ctrl+E` para recorrer.** Más teclas que recordar.
- **No: `Alt+1…6` directo.** Mismo motivo.
- **Sí: `Alt` en vez de `Ctrl` para navegar.** Elección del usuario. Todos los atajos globales quedan bajo `Alt`, y `Ctrl` queda para el editor y `Ctrl+S`.
- **No: cambiar `Ctrl` por `Alt` en todos los atajos.** `Ctrl+A` y `Ctrl+F` le quitarían Seleccionar todo y Buscar, y `Ctrl+S` chocaría entre el Pomodoro y Guardar nota.
- **Sí: `Alt+A`, `Alt+S` y `Alt+F`.** Quedan en la fila central de la mano izquierda, al alcance sin mover la mano.
- **Sí: `F11` sigue además de `Alt+F`.** Es la tecla estándar del navegador y no estorba.
- **No: `Ctrl+W`, `Ctrl+T` ni `Ctrl+N`.** Chrome los reserva y la página no los puede capturar.
- **Sí: Keys fuera del dock, solo con `Alt+K`.** Elección del usuario. Un séptimo botón provoca scroll en el dock vertical.
- **No: `Ctrl+º` ni `F1` para Keys.** El usuario eligió `Alt+K`, que es fácil de recordar aunque la K queda en el centro derecho del teclado.
- **Sí: Keys fuera del ciclo, con `Alt+K` que alterna.** Recorrer vistas no debería pasar por la leyenda, y salir de ella con la misma tecla es lo más directo.
- **Sí: desde Keys, `Alt+1` / `Alt+2` cuentan a partir de la vista desde la que se entró.** Keys no tiene posición en el ciclo, y esa vista es el punto de partida natural.
- **No: alias de los atajos viejos.** Elección del usuario. La leyenda queda corta y `Ctrl+1…9` vuelve a Chrome.
- **Sí: sin acceso táctil a Keys.** Aceptado por el usuario. La leyenda solo le sirve a quien tiene teclado.
- **Sí: spec nuevo en vez de reescribir el SPEC 21.** Elección del usuario. El 21 queda como registro de la primera versión.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Chrome en Windows abre su menú con `Alt+F` antes que la página | Hay un criterio de aceptación en ventana normal y `--app`. Si `preventDefault()` no alcanza, se queda solo `F11` y se actualiza este spec. |
| Soltar `Alt` después de un atajo enfoca el menú del navegador | Windows solo lo hace al pulsar `Alt` sin otra tecla. Se comprueba en los pasos 2 a 4. |
| La memoria muscular del SPEC 21 dispara teclas viejas | Las teclas viejas no hacen nada, sin efectos laterales. La vista Keys muestra la tabla nueva. |
| `viewBeforeShortcuts` queda desfasado si se entra a Keys de otra forma | `Alt+K` es la única entrada a Keys. Tampoco se persiste ni se abre al iniciar. |
| Sin teclado no se llega a Keys | Aceptado. Sin teclado los atajos tampoco sirven. |

## Lo que **no** está en este spec

- Acceso táctil a Keys.
- Atajos personalizables.
- Salto directo a cada vista.
- Distribuciones para la mano derecha.
- Cambios en las teclas de la cámara, del editor de notas o de los paneles de tarea.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
