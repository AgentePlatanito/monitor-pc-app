# 24 — Protección de borradores en paneles, esquema de Notion y exclusiones de lint

**Estado:** Implementado
**Depende de:** SPEC 15, SPEC 17, SPEC 22
**Fecha:** 2026-12-12

**Objetivo:** Evitar que los paneles de tareas y notas pierdan borradores al fallar el guardado o al pulsar el dock lateral, aceptar las propiedades de Notion sin distinguir mayúsculas/minúsculas alineando su documentación, y excluir del linter las carpetas generadas en local.

## Por qué existe este spec

La auditoría del proyecto detectó cuatro puntos de pérdida de datos o fallos de entorno en el flujo diario:

1. En Tasks, `TaskCreatePanel` y `TaskEditPanel` se cierran en el instante de pulsar Create, Save o Delete sin esperar a Google. Si la red o Google responden con error (`502`), aparece un toast pero el texto escrito, la fecha y las subtareas del borrador ya desaparecieron.
2. Con un panel abierto (`.task-edit-panel`), los atajos `Alt+1`, `Alt+2`, `Alt+K` y `Alt+A` ya bloquean la navegación para proteger el borrador, pero un clic con el mouse en un botón de vista de `SideDock` dispara primero el `pointerdown` global de `usePanelDismiss` y enseguida desmonta la tarjeta activa. En Notes esto puede desmontar `NoteEditPanel` mientras el autoguardado a Notion sigue en vuelo; si falla, el usuario pierde el borrador sin llegar a ver `"Couldn't save" + Retry / Discard`.
3. La base real de Notion usa `Title`, `Content`, `Label`, `Fixed` y `Archived` (como `PROPS` en `server/notionNotesApi.ts`), mientras que `.env.example`, `CLAUDE.md` y `AGENTS.md` documentan `content`, `fixed` y `archived` en minúsculas. Como Notion indexa las propiedades distinguiendo mayúsculas, seguir la guía produce un `409` de propiedades faltantes.
4. `eslint.config.js` solo ignora `dist`, por lo que `npm run lint` analiza las extensiones de Chrome dentro de `.browser-profile/` (creado por `monitor.bat`) y falla con errores ajenos al proyecto.

## Alcance

**Incluido:**

- **Exclusiones de ESLint (`eslint.config.js`):**
  - `globalIgnores(['dist', '.browser-profile', '.app-icon-cache'])`.
- **Propiedades de Notion sin distinguir mayúsculas/minúsculas (`server/notionNotesApi.ts` y documentación):**
  - Los nombres canónicos siguen siendo `Title` (`title`), `Content` (`rich_text`), `Label` (`multi_select`), `Fixed` (`checkbox`) y `Archived` (`checkbox`).
  - Al validar el esquema de la data source, cada una de las 5 propiedades se busca comparando el nombre en minúsculas (`toLowerCase()`) y validando su `type`.
  - El servidor guarda los nombres reales encontrados en la base de Notion y los usa tanto para leer páginas (`toNoteDto`) como para escribir (`toProperties`), de modo que funcionan igual `Content`/`Fixed`/`Archived` y `content`/`fixed`/`archived`.
  - Si falta alguna propiedad o su tipo no coincide, el `409 { reason: 'schema', missing }` reporta los nombres canónicos faltantes (`Title`, `Content`, `Label`, `Fixed`, `Archived`).
  - Se alinean `.env.example`, `CLAUDE.md` y `AGENTS.md` con los nombres canónicos `Title`, `Content`, `Label`, `Fixed` y `Archived` indicando que no distinguen mayúsculas.
- **Bloqueo de navegación en `SideDock` con un panel abierto:**
  - `isPanelOpen()` (`document.querySelector('.task-edit-panel') !== null`) se comparte entre los atajos globales, `usePanelDismiss` y la navegación del dock.
  - En `usePanelDismiss.ts`, un `pointerdown` sobre `.dock` (o cualquiera de sus hijos) se ignora y **no** llama a `onClose`.
  - Con un panel abierto (`.task-edit-panel` en el DOM), hacer clic en los 6 botones de vista de `SideDock` no cambia de vista ni cierra el panel (mismo criterio que `Alt+1`, `Alt+2`, `Alt+K` y `Alt+A`).
  - El botón `Full` / `Exit` de `SideDock` sigue funcionando con un panel abierto, igual que `Alt+F` y `F11`.
  - Hacer clic fuera del panel dentro del área del dashboard (fuera de `.task-edit-panel` y fuera de `.dock`) o pulsar `Esc` sigue cerrando el panel como hoy (autoguardando en Notes; descartando en Tasks cuando no hay mutación en curso).
- **Guardado seguro dentro de `TaskCreatePanel` y `TaskEditPanel`:**
  - Los paneles esperan la respuesta de Google antes de cerrarse, siguiendo el mismo patrón de `NoteEditPanel`:
    - Mientras corre la operación, los campos, chips, botón `X` y `usePanelDismiss` (Esc / clic fuera) quedan bloqueados, el panel lleva `aria-busy="true"` y el pie muestra `"Creating…"`, `"Saving…"` o `"Deleting…"` (`role="status"`).
    - Las fallas de crear, guardar o borrar iniciadas desde el panel se muestran **dentro del pie del panel** (`role="alert"`) y **no** disparan el `.tasks-toast` global encima del formulario. El `.tasks-toast` sigue mostrándose para acciones fuera del guardado/borrado principal (marcar completada en la columna o en una subtarea, mover con drag & drop y agregar una subtarea directa en `TaskEditPanel`).
  - **`TaskCreatePanel`:**
    - Si falla la creación de la tarea padre, el panel sigue abierto con título, notas, fecha, lista y subtareas intactos, mostrando `"Couldn't create the task"` + botones `Cancel` (cierra y descarta) y `Retry` (`.is-primary`).
    - Si la tarea padre se creó en Google pero falló alguna de sus subtareas, el tablero se recarga, el panel recuerda el `id` del padre ya creado y las subtareas restantes (bloqueando los campos ya guardados del padre), y muestra `"Task created — couldn't save all subtasks"` + `Cancel` y `Retry` (que crea **solo** las subtareas faltantes bajo ese padre, sin duplicar la tarea principal).
    - Como el panel permanece abierto con `"Creating…"` hasta que termina la recarga del tablero, se quitan la fila provisional `isCreating` de `TaskColumn.tsx` y `creatingTitle` de `TasksCard.tsx`.
  - **`TaskEditPanel`:**
    - `Save` sin cambios en `title`, `notes` ni `due` cierra el panel al momento sin peticiones.
    - Si `Save` falla, el panel sigue abierto con el borrador intacto y muestra `"Couldn't save the task"` + `Discard` (cierra descartando cambios) y `Retry` (`.is-primary`).
    - Si `Delete → Confirm` falla, el panel sigue abierto y muestra `"Couldn't delete the task"` + `OK` (vuelve al pie normal) y `Retry` (`.is-danger`).
- **Atajo `Ctrl+S` en paneles de Tasks:**
  - Con `TaskCreatePanel` abierto, `Ctrl+S` ejecuta `create()` (si el título no está vacío y no hay operación en curso).
  - Con `TaskEditPanel` abierto, `Ctrl+S` ejecuta `save()` (si no hay operación en curso ni confirmación de borrado abierta).
  - En `SHORTCUT_GROUPS` (`src/constants/shortcuts.ts`), el grupo `Tasks` suma `{ keys: ['Ctrl+S'], action: 'Save or create task' }`.
- **Documentación:** actualizar `CLAUDE.md`, `AGENTS.md` y `.env.example`.

**Fuera de alcance (para specs futuros):**

- Animación `useAnimatedNumber`, escalas de barras de CPU/Power, total transferido en `NetworkCard` y caché al salir de `System` (van en un spec futuro).
- UI optimista al marcar tareas como completadas en `TaskColumn`.
- Confirmación al pulsar `Esc` o clic fuera del panel en `Tasks` cuando hay texto sin guardar (sigue descartando, salvo durante una operación en vuelo o clic en `SideDock`).
- Foco atrapado (`Focus Trap`), `aria-modal` o velo oscuro detrás de los paneles.
- Cambios en la autenticación de Google, en Camera, en Pomodoro o en el AppDock.
- Tests automatizados.

## Modelo de datos

No hay persistencia nueva ni cambios en las rutas HTTP. Cambian los contratos internos en el servidor de Notion y en `useGoogleTasks`:

```ts
// server/notionNotesApi.ts — nombres reales resueltos en la data source de Notion
interface ResolvedProps {
  title: string;    // ej. 'Title'
  content: string;  // ej. 'Content' o 'content'
  labels: string;   // ej. 'Label'
  pinned: string;   // ej. 'Fixed' o 'fixed'
  archived: string; // ej. 'Archived' o 'archived'
}
```

```ts
// src/hooks/useGoogleTasks.ts — resultado para creación desde TaskCreatePanel
export interface CreateTaskProgress {
  parentId?: string; // padre ya creado en un intento previo con fallo parcial de subtareas
}

export type CreateTaskResult =
  | { ok: true }
  | { ok: false; parentId: string | null; remainingSubtasks: string[] };

// Métodos usados por los paneles (no disparan .tasks-toast; devuelven resultado al panel):
createTask: (listId: string, task: NewTask, progress?: CreateTaskProgress) => Promise<CreateTaskResult>;
saveTask: (task: Task, changes: TaskChanges) => Promise<boolean>;
removeTask: (task: Task) => Promise<boolean>;

// Métodos usados fuera del guardado del panel (siguen mostrando .tasks-toast si fallan):
updateTask: (task: Task, changes: TaskChanges) => Promise<void>; // check completada
addSubtask: (listId: string, parentId: string, title: string) => Promise<void>; // input rápido en TaskEditPanel
moveTask: (task: Task, destinationListId: string, previousId: string | null) => Promise<void>;
```

Convenciones:

- `isPanelOpen()` vive en `src/hooks/usePanelDismiss.ts` y comprueba `document.querySelector('.task-edit-panel') !== null`. `useGlobalShortcuts.ts` y `App.tsx` / `SideDock.tsx` la importan desde ahí.
- En `createTask`, si falla antes de crear el padre (`parentId: null`), no se recarga el tablero; si el padre se creó y falló una subtarea, sí se recarga el tablero antes de devolver `{ ok: false, parentId, remainingSubtasks }` para que la columna refleje el estado real de Google.

## Archivos

- **Modificados:**
  - `eslint.config.js`: `globalIgnores` con `.browser-profile` y `.app-icon-cache`.
  - `server/notionNotesApi.ts`: resolución *case-insensitive* de `ResolvedProps` en `fetchSchema`, usada en lectura y escritura.
  - `src/hooks/usePanelDismiss.ts`: exportar `isPanelOpen()`, ignorar `pointerdown` dentro de `.dock` y aceptar `enabled?: boolean` (o respetar el bloqueo del caller mientras guarda).
  - `src/hooks/useGlobalShortcuts.ts`: importar `isPanelOpen` desde `usePanelDismiss.ts`.
  - `src/App.tsx`: ignorar cambios de vista desde `SideDock` cuando `isPanelOpen()` es `true`.
  - `src/hooks/useGoogleTasks.ts`: separar mutaciones de panel (`createTask`, `saveTask`, `removeTask` sin toast global y con resultado explícito / recuperación parcial de subtareas) de mutaciones de tablero (`updateTask`, `addSubtask`, `moveTask` con toast).
  - `src/components/TasksCard.tsx`: conectar los nuevos retornos a `TaskCreatePanel` y `TaskEditPanel`, quitar `creatingTitle`.
  - `src/components/TaskColumn.tsx`: quitar `creatingTitle` y la fila provisional `isCreating`.
  - `src/components/TaskCreatePanel.tsx`: estados `"Creating…"` y error inline (`Cancel` / `Retry`), reintento parcial de subtareas sin duplicar padre y atajo `Ctrl+S`.
  - `src/components/TaskEditPanel.tsx`: estados `"Saving…"` / `"Deleting…"` y error inline (`Discard` / `Retry` u `OK` / `Retry`), y atajo `Ctrl+S`.
  - `src/constants/shortcuts.ts`: fila `Ctrl+S` en el grupo `Tasks` de `SHORTCUT_GROUPS`.
  - `.env.example`, `CLAUDE.md`, `AGENTS.md`: nombres de propiedades de Notion, bloqueo del dock con panel abierto, guardado en paneles de Tasks y `Ctrl+S`.
- **Sin cambios:** `NoteEditPanel.tsx`, `NotesCard.tsx`, `SideDock.tsx` (la guarda en `selectView` + `usePanelDismiss` cubre los botones de vista dejando `Full` libre), `server/tasksRoutes.ts`, `server/googleTasksApi.ts` y `src/App.css` (reutiliza `.note-edit-status` y `.note-edit-error` o alias compartidos si hiciera falta).

## Plan de implementación

1. **ESLint.** Agregar `.browser-profile` y `.app-icon-cache` a `globalIgnores` en `eslint.config.js`. Prueba manual: `npm run lint` termina en pocos segundos y sin errores con `.browser-profile/` presente.
2. **Esquema de Notion *case-insensitive*.** Resolver `ResolvedProps` sin distinguir mayúsculas en `server/notionNotesApi.ts` y usarlo en `toNoteDto` y `toProperties`. Prueba manual: `Notes` carga, crea y edita notas contra la base actual.
3. **Bloqueo de `SideDock` con panel abierto.** Exportar `isPanelOpen()` en `usePanelDismiss.ts`, ignorar `pointerdown` dentro de `.dock` y bloquear `selectView` desde el dock en `App.tsx` cuando `isPanelOpen()` es `true`. Prueba manual: con una nota o tarea abierta, hacer clic en `Home` o `System` en el dock no cierra el panel ni cambia de vista; el botón `Full` sí entra/sale de pantalla completa; hacer clic en el fondo de la tarjeta sí cierra/autoguarda el panel.
4. **Mutaciones de panel en `useGoogleTasks`.** Implementar `createTask` (con soporte de `parentId` previo y `remainingSubtasks`), `saveTask` y `removeTask` sin toast global, más `addSubtask`, y limpiar `creatingTitle` de `TasksCard.tsx` y `TaskColumn.tsx`.
5. **`TaskCreatePanel` con espera, Retry y `Ctrl+S`.** Estado `"Creating…"`, bloqueo de cierre mientras guarda, manejo de fallo total y parcial de subtareas sin duplicar padre, y listener de `Ctrl+S`. Prueba manual: cortar la red o simular `502` al crear una tarea mantiene todo el borrador en pantalla; al restaurar y pulsar `Retry` se crea una sola vez y cierra.
6. **`TaskEditPanel` con espera, Retry, `Ctrl+S` y leyenda.** Estados `"Saving…"` / `"Deleting…"`, errores inline con `Discard`/`Retry` y `OK`/`Retry`, listener de `Ctrl+S` y actualización de `SHORTCUT_GROUPS` en `src/constants/shortcuts.ts`.
7. **Documentación.** Actualizar `.env.example`, `CLAUDE.md` y `AGENTS.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores ni warnings, incluso existiendo `.browser-profile/` con extensiones instaladas.
- [ ] `package.json` no suma dependencias nuevas.
- [ ] Notion funciona igual si las columnas en la base se llaman `Title, Content, Label, Fixed, Archived` o `title, content, label, fixed, archived`.
- [ ] Si falta la columna de archivado en Notion, la tarjeta sigue mostrando `Missing properties in Notion: Archived`.
- [ ] Con `NoteEditPanel`, `TaskCreatePanel` o `TaskEditPanel` abierto, hacer clic con el mouse en cualquier botón de vista de `SideDock` no cierra el panel, no dispara guardado y no cambia de vista.
- [ ] Con un panel abierto, el botón `Full` / `Exit` de `SideDock` sigue alternando pantalla completa sin cerrar el panel.
- [ ] Con un panel abierto, hacer clic fuera del panel dentro del dashboard (fuera de `.dock`) sigue autoguardando y cerrando en Notes, y cerrando en Tasks cuando no está guardando.
- [ ] Al crear una tarea en `TaskCreatePanel`, el panel muestra `"Creating…"` con sus campos deshabilitados y solo se cierra cuando Google confirma y el tablero se actualiza.
- [ ] Si Google o la red fallan al crear una tarea, `TaskCreatePanel` permanece abierto con título, notas, fecha, lista y subtareas intactos, sin `.tasks-toast` superpuesto, mostrando `"Couldn't create the task"` con `Cancel` y `Retry`.
- [ ] Si la tarea padre se crea pero falla la creación de una subtarea, pulsar `Retry` crea únicamente las subtareas faltantes y no duplica la tarea padre.
- [ ] Al editar una tarea y pulsar `Save` sin haber cambiado ningún campo, `TaskEditPanel` se cierra al instante sin hacer peticiones HTTP.
- [ ] Si falla `Save` en `TaskEditPanel`, el panel sigue abierto con los cambios escritos y muestra `"Couldn't save the task"` con `Discard` y `Retry`.
- [ ] Si falla `Delete → Confirm` en `TaskEditPanel`, el panel sigue abierto y muestra `"Couldn't delete the task"` con `OK` y `Retry`.
- [ ] `Ctrl+S` dentro de `TaskCreatePanel` (con título válido) crea la tarea; dentro de `TaskEditPanel` guarda los cambios; en ningún caso se abre el diálogo "Guardar página" del navegador.
- [ ] La vista Keys (`Alt+K`) incluye `Ctrl+S` → `Save or create task` bajo el grupo `Tasks`.

## Decisiones tomadas y descartadas

- **Sí: dividir la Fase 1 en dos specs (SPEC 24 y un spec futuro).** Elección del usuario. Mantiene un alcance cohesivo y verificable por entrega, separando integridad de formularios/configuración del pulido visual de métricas de `System`.
- **Sí: bloquear clics de navegación en `SideDock` cuando hay un panel abierto.** Elección del usuario. Unifica el comportamiento del mouse con el que ya tienen `Alt+1`, `Alt+2`, `Alt+K` y `Alt+A`, eliminando el riesgo de desmontar `NoteEditPanel` mientras guarda.
- **No: hacer que un clic en `SideDock` intente guardar y luego cambie de vista.** Añade estados intermedios de navegación diferida innecesarios cuando ya basta un clic fuera del panel o `Ctrl+S` / `Esc` antes de cambiar de modo.
- **Sí: dejar activo el botón `Full` del dock aunque haya un panel abierto.** No desmonta vistas y mantiene simetría con `Alt+F` y `F11`.
- **Sí: mantener abiertos `TaskCreatePanel` y `TaskEditPanel` durante la mutación y ante errores, igual que `NoteEditPanel`.** Elección del usuario. Ningún error transitorio de red o de Google vuelve a borrar lo que el usuario escribió.
- **Sí: recordar el `parentId` creado si falla una subtarea en `TaskCreatePanel`.** Evita duplicar la tarea principal al pulsar `Retry`.
- **Sí: quitar la fila provisional `creatingTitle` de `TaskColumn`.** Con el panel abierto mostrando `"Creating…"` hasta terminar el refresco, la tarea aparece directamente en su posición final al cerrarse el panel.
- **Sí: `Ctrl+S` también en Tasks.** Elección del usuario. `useGlobalShortcuts` ya capturaba `Ctrl+S` en toda la app; aprovecharlo en Tasks unifica el gesto de guardado con Notes.
- **Sí: resolver propiedades de Notion de forma *case-insensitive* conservando `Title, Content, Label, Fixed, Archived` en la documentación.** Respeta los nombres reales de la base actual del usuario y evita errores `409` si alguien las crea en minúsculas.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| En una base de Notion existen dos columnas cuyo nombre solo difiere en mayúsculas (ej. `Content` y `content`) | Primero se busca coincidencia exacta con el nombre canónico y, solo si no existe, coincidencia *case-insensitive* del tipo esperado. |
| Durante `"Creating…"` o `"Saving…"` en Tasks el usuario pulsa `Esc` o hace clic fuera y cierra el panel a mitad del request | Mientras la mutación del panel está en vuelo, `TaskCreatePanel` y `TaskEditPanel` ignoran `usePanelDismiss`, `Ctrl+S` y deshabilitan el botón `X`, igual que `NoteEditPanel`. |
| Un refresco periódico cada 5 min en Tasks ocurre mientras `TaskEditPanel` tiene cambios sin guardar | `TaskEditPanel` mantiene su estado local (`title`, `notes`, `due`) inicializado al abrir esa tarea (`key={editingTask.id}`), por lo que un refresco de fondo no pisa el borrador. |

## Lo que **no** está en este spec

- `useAnimatedNumber`, porcentajes dinámicos de CPU/Power, total transferido en `NetworkCard` y caché al salir de `System` (un spec futuro).
- UI optimista al completar tareas en el tablero.
- Diálogo de confirmación al descartar con `Esc` o clic fuera en Tasks.
- `Focus Trap`, `aria-modal` y fondo oscurecido detrás de los paneles.
- Cambios en login de Google, Camera, Pomodoro o AppDock.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
