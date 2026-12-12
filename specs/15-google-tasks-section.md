# 15 — Sección Tasks: Google Tasks con listas Debo / Debería / Podría

**Estado:** Implementado
**Depende de:** SPEC 12, SPEC 13
**Fecha:** 2026-10-28

**Objetivo:** Agregar al dock un modo **Tasks** que muestra las listas "Debo", "Debería" y "Podría" de Google Tasks como 3 columnas, donde se pueden crear, editar, completar, borrar, mover arrastrando y anidar subtareas, siempre contra la API real de Google.

## Por qué existe este spec

- El usuario organiza sus tareas en Google Tasks con 3 listas de prioridad: "Debo", "Debería" y "Podría". Quiere verlas y manejarlas desde el dashboard.
- El pedido original incluía también notas de **Google Keep**. La API oficial de Keep (`keep.googleapis.com`) solo funciona en Google Workspace empresarial, con una cuenta de servicio autorizada para todo el dominio. La cuenta del usuario es `@gmail.com`, así que no hay acceso oficial. Las notas quedan para un spec posterior, que decidirá cómo resolverlas.
- El login de Google del SPEC 13 ya existe (OAuth en Node, solo localhost, token cifrado en disco). Tasks lo reusa agregando un scope, en lugar de abrir un segundo login.

## Alcance

**Incluido:**

- **Modo nuevo en el dock:**
  - `AppView` suma `'tasks'`. Botón **Tasks** con el ícono `ListChecks` de Phosphor, segundo en el dock (Home, Tasks, System, Focus, Camera).
  - El modo no se persiste, igual que los demás. La app sigue abriendo en Focus (si hay sesión Pomodoro) o en Home.
  - Excepción: si la URL trae `?view=tasks` (vuelta del login, ver abajo), la app abre en Tasks y quita el parámetro con `history.replaceState`.
- **Layout (`data-mode="tasks"`):**
  - Desde 1400px: `TasksCard` 14 columnas + `ClockCard` 6, ambos de doble alto. Son las mismas reglas que `data-mode='camera'`, incluidos los tamaños del reloj.
  - Entre 640 y 1399px, y debajo de 640px: las mismas ubicaciones que tiene Camera en esos anchos.
  - Dentro de la card, las 3 columnas van lado a lado desde 640px y apiladas debajo de 640px. Cada columna tiene su propio scroll vertical.
- **Login (cambios al SPEC 13):**
  - El OAuth pide además `https://www.googleapis.com/auth/tasks` (lectura y escritura).
  - El login sigue exigiendo `calendar.readonly`. El scope de Tasks es opcional: si el usuario lo destilda en la pantalla de Google, el calendario funciona igual y Tasks pide reconectar.
  - `.calendar-token` guarda también el scope otorgado (campo `scope`, opcional). Un archivo viejo sin `scope` se trata como "solo calendario". No se borra ni se invalida.
  - `GET /api/calendar/status` suma `tasksGranted: boolean`. Es `true` solo si el request es local, hay token y el scope guardado incluye el de Tasks.
  - `GET /api/calendar/auth/start?return=tasks`: con este parámetro, el callback exitoso redirige a `/?view=tasks` en lugar de `/`. Los errores siguen yendo a `/?calendarAuth=...`.
  - "Sign out" (de la card del calendario o de la de Tasks) desconecta las dos cosas, porque es el mismo token.
- **Rutas del servidor (todas bajo `/api/tasks`, solo localhost):**
  - Las atiende el mismo plugin `server/calendarPlugin.ts`, porque es el dueño del token. La lógica de Google va en `server/googleTasksApi.ts` y el ruteo de Tasks en `server/tasksRoutes.ts`.
  - Mismas reglas que `/api/calendar`: `403` si el request no es local, `503` si no hay configuración y `401 { reason: 'signed-out' }` sin token.
  - Si hay token pero falta el scope de Tasks: `401 { reason: 'scope' }`. Un `403` de Google por scope insuficiente también responde esto.
  - Falla de Google o de red: `502 { error }`. Body inválido: `400`.
  - Los bodies son JSON, de hasta 64 KB.

  | Método y ruta | Body / query | Qué hace |
  | --- | --- | --- |
  | `GET /board` | — | `200 TaskBoardDto` con las 3 listas y sus tareas. |
  | `POST /create` | `{ listId, title, notes?, due?, parentId? }` | Crea la tarea. Sin `parentId` va arriba de todo en la lista. Con `parentId`, es la primera subtarea de ese padre. `201 TaskDto`. |
  | `POST /update` | `{ listId, taskId, title?, notes?, due?, completed? }` | `tasks.patch` con los campos enviados. `due: null` borra la fecha. `200 TaskDto`. Aplica las reglas de completado en cascada de abajo. |
  | `POST /delete` | `{ listId, taskId }` | Borra primero las subtareas y después la tarea. `204`. |
  | `POST /move` | `{ listId, taskId, destinationListId, previousId }` | `tasks.move` con `previous` (`null` = arriba de todo) y `destinationTasklist` si cambia de lista. Las subtareas viajan con el padre. `200`. |

- **Lectura (`server/googleTasksApi.ts`):**
  - `tasklists.list` (`maxResults=100`). Cada una de las 3 listas se busca por nombre: sin espacios al borde, sin distinguir mayúsculas y sin tildes. "Deberia" coincide con "Debería".
  - Si dos listas coinciden con el mismo nombre, gana la primera que devuelve la API.
  - `tasks.list` por lista, en paralelo, con `showCompleted=true`, `showHidden=true` y `maxResults=100`. Pagina con `nextPageToken` hasta 10 páginas (1000 tareas por lista).
  - Las tareas borradas no llegan (es el comportamiento de la API).
  - `due` se manda al cliente como `YYYY-MM-DD`: son los primeros 10 caracteres del RFC 3339 de Google. Nunca se convierte con `new Date()`, que en Lima (UTC−5) correría la fecha al día anterior.
  - Al escribir, `due` se manda como `YYYY-MM-DDT00:00:00.000Z`.
  - Título vacío → `"(No title)"` solo al mostrar. Nunca se escribe en Google.
- **Completado en cascada (servidor, en `/update`):**
  - Al completar un padre, se completan también sus subtareas pendientes, como en la app de Google Tasks. La API no lo hace sola.
  - Al descompletar una subtarea cuyo padre está completado, también se descompleta el padre.
  - Al descompletar un padre, sus subtareas quedan como están.
- **Card `TasksCard` (textos en inglés):**
  - Header: título "Tasks", badge "Offline" si aplica, botón de refresco (`ArrowClockwise`, gira mientras carga) y "Sign out" (`SignOut`). En los estados que no son `ready`, solo el título.
  - Estados del cuerpo:

    | Estado | Cuándo | Qué muestra |
    | --- | --- | --- |
    | `loading` | Primer `/status` o primera carga del board. | "Loading…" |
    | `not-configured` | `configured: false`. | "Google is not configured" + "Fill the GOOGLE_* variables in .env" |
    | `local-only` | `isLocal: false`. | Ícono `Lock` + "Google Tasks is only available on the PC" + el link a `localhost`, igual que el calendario. |
    | `signed-out` | Local, sin cuenta. | Botón "Sign in with Google" → `/api/calendar/auth/start?return=tasks` |
    | `needs-scope` | Local, con cuenta, `tasksGranted: false` (o un `401 { reason: 'scope' }`). | "Tasks permission is missing" + botón "Reconnect Google" → `/api/calendar/auth/start?return=tasks` |
    | `ready` | Todo bien. | Las 3 columnas. |

  - Error al refrescar con datos previos: se mantienen los datos y aparece el badge "Offline". Error sin datos previos: "Couldn't load tasks" + botón "Retry".
- **Columnas:**
  - Una por lista, en orden fijo: Debo, Debería, Podría. El header muestra el nombre tal como está en Google, la cantidad de pendientes y un botón `+`.
  - Si la lista no existe en Google Tasks, la columna muestra solo "List 'Debería' not found in Google Tasks". No tiene `+` y no acepta drops.
  - `+` abre un input arriba de la columna. Enter crea la tarea (solo título, arriba de todo). Esc o un título vacío cancelan.
  - Las tareas pendientes de primer nivel van ordenadas por `position` (el "My order" de Google). Las subtareas pendientes van debajo de su padre, con sangría y también por `position`.
  - Al final de la columna, una sección plegable "Completed (n)", cerrada por defecto. El estado plegado no se persiste.
    - Muestra todas las completadas (padres y subtareas, sin anidar), tachadas, ordenadas por `completed` de la más reciente a la más vieja.
    - Muestra hasta 50. `n` es el total.
- **Fila de tarea (`TaskItem`):**
  - Círculo para completar o descompletar, título, primera línea de las notas atenuada y chip de fecha.
  - En los padres, además, "2/5" (subtareas completadas / total) si tienen subtareas.
  - Chip de fecha:
    - "Today" resaltado si vence hoy.
    - "Tomorrow" si vence mañana.
    - "Mon, Nov 3" en otro caso, con el año agregado si no es el actual.
    - Rojo si está vencida y la tarea no está completada.
  - Click en la fila (fuera del círculo) abre el panel de edición.
- **Panel de edición (`TaskEditPanel`):**
  - Se abre dentro de la card, como `CalendarEventPopover`. Se cierra con Esc, click afuera, X o al guardar.
  - Campos:
    - Título (input).
    - Notas (textarea).
    - Fecha: botones "Today", "Tomorrow", "Pick date" (abre un `<input type="date">` nativo) y "Clear". Solo fecha, sin hora.
  - "Save" manda solo los campos que cambiaron. "Cancel" descarta los cambios.
  - Si la tarea es de primer nivel, el panel tiene una sección "Subtasks": cada subtarea con su círculo y su título (click → abre el panel de esa subtarea), más un input "Add subtask" (Enter crea).
  - "Delete" pasa a "Delete task?" con "Confirm" y "Cancel" en el mismo panel. Si tiene subtareas, el texto es "Delete task and its N subtasks?".
  - Link "Open in Google Tasks" (`webViewLink`) si viene en la respuesta de Google.
- **Drag & drop (solo mouse):**
  - API nativa de HTML5 (`draggable`, `dragover`, `drop`). Sin dependencias.
  - Se arrastran solo las tareas **pendientes de primer nivel**. Sus subtareas viajan con ellas.
  - Las subtareas y las completadas no se arrastran. Arrastrando no se anida ni se desanida.
  - Se puede soltar entre dos tareas de primer nivel, arriba de todo o al final de cualquier columna que exista, incluida la de origen. Una línea indica dónde caerá.
  - Soltar en la misma posición no hace ningún request.
- **Esperar a Google (sin UI optimista):**
  - Mientras corre una mutación (crear, guardar, completar, borrar, mover), todos los controles de acción de la card quedan deshabilitados. La tarea afectada muestra `is-pending` (opacidad + spinner).
  - Una tarea arrastrada se queda en su lugar original hasta que Google responde.
  - Si la mutación sale bien, se recarga el board (`GET /board`).
  - Si falla, aparece un aviso arriba de la card ("Couldn't save the task", "Couldn't move the task", etc.) que se cierra a los 6 s, y se recarga el board.
- **Refresco:** al montar la card (cada vez que se entra a Tasks), cada 5 min (`TASKS_REFRESH_INTERVAL_MS = 300_000`) y con el botón. El modo solo se monta cuando está activo, así que fuera de Tasks no se hacen requests.
- **Documentación:**
  - `README.md`, sección "Google Calendar" renombrada a "Google (Calendar + Tasks)": habilitar la Google Tasks API, agregar el scope `tasks` a la pantalla de consentimiento y volver a iniciar sesión una vez. Las 3 listas se deben llamar "Debo", "Debería" y "Podría".
  - `CLAUDE.md`: nuevo modo en Navigation y Styling, y un párrafo "Tasks card".
  - `.env.example`: el comentario de Google menciona que las mismas variables sirven para Tasks. No hay variables nuevas.

**No incluido (fuera de este spec):**

- **Notas / Google Keep.** Spec propio, que decidirá entre notas locales con etiquetas o una vía no oficial.
- Otras listas de Google Tasks además de las 3, y elegir o renombrar listas desde la app.
- Crear las listas que falten.
- Hora en la fecha de vencimiento (la API de Tasks no la guarda).
- Tareas recurrentes: no se crean ni se editan como recurrentes. Si Google rechaza mover una recurrente entre listas, se ve el aviso de error.
- Drag & drop táctil, accesible por teclado, de subtareas, o para anidar y desanidar.
- UI optimista o deshacer.
- Ver Tasks desde la LAN.
- "Clear completed" y borrar completadas en bloque.
- Mostrar las tareas con fecha en la card del calendario.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

```ts
// src/types/tasks.ts — NUEVO
export type TaskListKey = 'debo' | 'deberia' | 'podria';

export interface Task {
  id: string;
  listId: string;
  title: string;
  notes: string;              // '' si no hay
  due: string | null;         // 'YYYY-MM-DD', fecha local
  completed: boolean;
  completedAt: string | null; // ISO, solo para ordenar la sección Completed
  parentId: string | null;    // null = primer nivel
  position: string;           // orden de Google, comparar como string
  webViewLink: string | null;
}

export interface TaskList {
  key: TaskListKey;
  name: string;               // el de Google, o el esperado si no existe
  id: string | null;          // null = no existe en Google Tasks
  tasks: Task[];              // todas, pendientes y completadas, sin anidar
}

export type TasksStatus =
  | 'loading' | 'not-configured' | 'local-only' | 'signed-out' | 'needs-scope' | 'ready';

// DTOs de /api/tasks (mismo shape que Task / TaskList)
export type TaskDto = Task;
export interface TaskBoardDto { lists: TaskList[] } // siempre 3, en orden debo/deberia/podria
```

```ts
// src/types/calendar.ts — CAMBIA
interface CalendarStatusDto {
  configured: boolean;
  isLocal: boolean;
  email: string | null;
  tasksGranted: boolean; // NUEVO
}
```

```ts
// src/constants/tasks.ts — NUEVO
export const TASK_LISTS: { key: TaskListKey; name: string }[] = [
  { key: 'debo', name: 'Debo' },
  { key: 'deberia', name: 'Debería' },
  { key: 'podria', name: 'Podría' },
];
export const TASKS_REFRESH_INTERVAL_MS = 300_000;
export const TASKS_ERROR_TOAST_MS = 6_000;
export const COMPLETED_VISIBLE_LIMIT = 50;
```

```ts
// src/hooks/useGoogleTasks.ts — NUEVO
export function useGoogleTasks(): {
  status: TasksStatus;
  lists: TaskList[];
  isRefreshing: boolean;
  isOffline: boolean;
  loadError: boolean;
  busyTaskId: string | null;  // mutación en curso (null = ninguna)
  error: string | null;       // aviso de mutación fallida
  refresh: () => void;
  signIn: () => void;         // → /api/calendar/auth/start?return=tasks
  signOut: () => void;
  createTask: (listId: string, title: string, parentId?: string) => Promise<void>;
  updateTask: (task: Task, changes: { title?: string; notes?: string; due?: string | null; completed?: boolean }) => Promise<void>;
  deleteTask: (task: Task) => Promise<void>;
  moveTask: (task: Task, destinationListId: string, previousId: string | null) => Promise<void>;
};
```

```ts
// src/services/taskDates.ts — NUEVO (funciones puras, fechas locales)
export function todayKey(now: Date): string;              // 'YYYY-MM-DD' local
export function addDaysKey(key: string, days: number): string;
export function dueLabel(due: string, now: Date): string; // 'Today' | 'Tomorrow' | 'Mon, Nov 3' | 'Mon, Nov 3, 2027'
export function dueState(due: string, now: Date): 'overdue' | 'today' | 'future';
```

Token guardado (`server/calendarTokenStore.ts`):

```ts
export interface StoredToken {
  email: string;
  refreshToken: string;
  savedAt: number;
  scope?: string; // NUEVO: scopes otorgados, separados por espacio. Ausente = archivo viejo, solo calendario
}
```

El archivo sigue en `v: 1`. El campo nuevo es opcional y no rompe los archivos existentes.

Archivos:

- `server/googleOAuth.ts` — CAMBIA: `TASKS_SCOPE` y lo agrega a los scopes pedidos.
- `server/calendarTokenStore.ts` — CAMBIA: campo `scope`.
- `server/calendarPlugin.ts` — CAMBIA: `tasksGranted` en `/status`, `return=tasks`, guarda `scope`, y deriva `/api/tasks/*` a `tasksRoutes` pasándole `isLocalRequest`, la config y `getAccessToken`.
- `server/tasksRoutes.ts` — NUEVO: ruteo, validación de bodies y códigos de respuesta.
- `server/googleTasksApi.ts` — NUEVO: llamadas a la API, matcheo de listas, DTO y cascada de completado.
- `src/types/tasks.ts`, `src/constants/tasks.ts`, `src/services/tasksApi.ts`, `src/services/taskDates.ts`, `src/hooks/useGoogleTasks.ts` — NUEVOS.
- `src/components/TasksCard.tsx`, `TaskColumn.tsx`, `TaskItem.tsx`, `TaskEditPanel.tsx` — NUEVOS.
- `src/App.tsx`, `src/components/SideDock.tsx`, `src/App.css`, `src/types/calendar.ts`, `src/services/calendarApi.ts` — CAMBIAN.

Clases CSS nuevas en `src/App.css`: `.module-tasks`, `.tasks-card`, `.tasks-columns`, `.task-column`, `.task-column-header`, `.task-add-input`, `.task-item`, `.task-item.is-subtask`, `.task-item.is-pending`, `.task-check`, `.task-due` (`.is-overdue`, `.is-today`), `.task-completed-section`, `.task-drop-indicator`, `.task-edit-panel`, `.tasks-toast`, `.task-missing`.

## Plan de implementación

1. **Scope y token.**
   - `TASKS_SCOPE` en `server/googleOAuth.ts`, agregado a los scopes de `buildAuthUrl`.
   - `scope` opcional en `StoredToken`. `completeAuth` lo guarda y el plugin lo conserva en memoria.
   - `/status` devuelve `tasksGranted`. `auth/start` acepta `return=tasks` y lo guarda en el `PendingAuthState`. El callback redirige a `/?view=tasks`.
   - Prueba: con el `.calendar-token` viejo, `/status` da `tasksGranted: false` y el calendario sigue funcionando. Después de iniciar sesión de nuevo da `true`.
2. **Lectura de Google Tasks.**
   - `server/googleTasksApi.ts` con `fetchTaskBoard(accessToken)` (listas, matcheo por nombre, paginación, DTO, `due` como `YYYY-MM-DD`).
   - `server/tasksRoutes.ts` con `GET /board`, conectado desde `calendarPlugin.ts`.
   - Prueba: `curl http://localhost:4173/api/tasks/board` devuelve las 3 listas. Desde otro equipo da `403`.
3. **Escritura.**
   - `/create`, `/update` (con cascada), `/delete` (subtareas primero) y `/move`, con validación de bodies y límite de 64 KB.
   - Prueba manual con `curl`: cada cambio se ve en la app de Google Tasks del celular.
   - Verificar que mover un padre entre listas se lleve sus subtareas. Si no, `/move` mueve cada subtarea con `destinationTasklist` y `parent` igual al padre.
4. **Cliente: tipos, servicio, fechas y hook.**
   - `src/types/tasks.ts`, `src/constants/tasks.ts`, `src/services/tasksApi.ts`, `src/services/taskDates.ts` y `src/hooks/useGoogleTasks.ts`.
   - `CalendarStatusDto` suma `tasksGranted`.
   - Prueba: `npm run build` pasa.
5. **Modo Tasks en el dock y layout.**
   - `'tasks'` en `AppView` y el botón en `SideDock`.
   - `?view=tasks` en el estado inicial de `App`.
   - `TasksCard` con los estados no `ready` y las reglas `[data-mode='tasks']` en `App.css`.
   - Prueba: el modo abre, el reloj ocupa 6 columnas y "Sign in with Google" vuelve a Tasks después del login.
6. **Columnas y filas (solo lectura + completar).**
   - `TaskColumn` y `TaskItem`: orden por `position`, subtareas con sangría, chip de fecha, "2/5", sección "Completed (n)" y lista faltante.
   - El círculo completa y descompleta, esperando a Google.
7. **Crear y editar.**
   - Input `+` por columna.
   - `TaskEditPanel` con título, notas, fecha (Today / Tomorrow / Pick date / Clear), subtareas, borrar con confirmación y el link a Google.
8. **Drag & drop.** Arrastrar tareas de primer nivel pendientes entre columnas y dentro de la misma, con indicador de caída y `previousId` calculado desde la posición de soltado.
9. **Estados de error y refresco.** Badge "Offline", "Couldn't load tasks" + Retry, aviso de mutación de 6 s y refresco cada 5 min.
10. **Documentación.** `README.md`, `CLAUDE.md` y el comentario de `.env.example`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] El dock muestra "Tasks" entre Home y System, y abre el modo Tasks.
- [ ] A 2560×1080, Tasks ocupa 14 columnas y el Clock 6, ambos de doble alto y sin scroll de página.
- [ ] Con un `.calendar-token` anterior a este spec, la card del calendario sigue mostrando eventos y la de Tasks muestra "Reconnect Google".
- [ ] "Reconnect Google" lleva al login de Google y, al volver, la app abre en Tasks con las 3 listas cargadas.
- [ ] Si en la pantalla de Google se destilda el permiso de Tasks, el calendario funciona y Tasks muestra `needs-scope`.
- [ ] Las 3 columnas muestran las mismas tareas pendientes, en el mismo orden, que la app de Google Tasks.
- [ ] Una lista llamada "deberia" (sin tilde, en minúscula) se reconoce como "Debería".
- [ ] Al renombrar en Google la lista "Podría", esa columna muestra "List 'Podría' not found in Google Tasks" y las otras 2 siguen funcionando.
- [ ] Crear una tarea con `+` la agrega arriba de esa lista, y aparece en Google Tasks.
- [ ] Una tarea con vencimiento hoy muestra el chip "Today". Una de ayer lo muestra en rojo. Una con fecha en Google Tasks muestra el mismo día en la app (sin correrse por la zona horaria).
- [ ] "Pick date" + guardar cambia la fecha en Google Tasks. "Clear" la quita.
- [ ] Editar título y notas en el panel se refleja en Google Tasks.
- [ ] "Add subtask" crea una subtarea que aparece con sangría bajo su padre, aquí y en Google Tasks.
- [ ] Completar un padre con 2 subtareas pendientes completa las 3 en Google Tasks.
- [ ] Descompletar una subtarea de un padre completado descompleta también el padre.
- [ ] "Completed (n)" empieza cerrada, muestra el total correcto y, al abrirla, las completadas más recientes primero.
- [ ] Borrar pide confirmación en el panel. Al confirmar, la tarea y sus subtareas desaparecen de Google Tasks.
- [ ] Arrastrar una tarea con subtareas de Debo a Podría la mueve con sus subtareas a esa lista en Google Tasks, en la posición donde se soltó.
- [ ] Arrastrar una tarea dentro de su columna cambia su orden también en Google Tasks.
- [ ] Soltar una tarea en su misma posición no hace ningún request (pestaña Network).
- [ ] Mientras una mutación está en curso, los controles de acción están deshabilitados y la tarea muestra `is-pending`.
- [ ] Con la red cortada, una acción muestra el aviso de error, que desaparece a los 6 s, y la tarea queda como estaba.
- [ ] Con la red cortada y datos ya cargados, un refresco muestra "Offline" y conserva las tareas.
- [ ] Desde el celular por la LAN, la card muestra "Google Tasks is only available on the PC" y `curl http://<ip-pc>:4173/api/tasks/board` da `403`.
- [ ] Fuera del modo Tasks no hay requests a `/api/tasks` (pestaña Network).
- [ ] Ningún `GOOGLE_*` ni `CALENDAR_TOKEN_SECRET` aparece en `dist/` después de `npm run build`.

## Decisiones tomadas y descartadas

- **Sí: este spec es solo Google Tasks.** Decisión explícita del usuario. Keep no tiene API oficial para cuentas `@gmail.com`, y Tasks + Notas en un solo spec eran dos APIs y dos UIs.
- **No: `gkeepapi` (Keep no oficial).** Va contra los términos de Google, es frágil y exige guardar un master token con acceso total a la cuenta. Queda como opción a evaluar en el spec de notas.
- **Sí: 3 listas separadas, buscadas por nombre.** Así las tiene armadas el usuario. El matcheo ignora mayúsculas y tildes para tolerar "Deberia".
- **Sí: si falta una lista, solo se muestra un mensaje.** Decisión explícita del usuario. Se descartaron crearla sola y un botón "Create list".
- **Sí: Tasks 14 + Clock 6.** Decisión explícita del usuario. Reusa las reglas de Camera. Se descartaron 3 cards sin reloj y pestañas.
- **Sí: reusar el login y el token del calendario con un scope más.** Decisión explícita del usuario. Una sola sesión, un solo archivo y la misma regla de solo localhost.
- **Sí: el scope de Tasks es opcional en el login.** Si se exigiera, un token viejo o un permiso destildado romperían también el calendario.
- **Sí: guardar el scope en el token en vez de probar contra Google.** `/status` puede decir `tasksGranted` sin hacer requests. El campo opcional evita migrar el archivo.
- **Sí: las rutas de Tasks viven en el plugin del calendario.** Es el dueño del token. Separar el token en otro módulo sería un refactor fuera de alcance.
- **Sí: esperar a Google en cada acción.** Decisión explícita del usuario. Se descartó la UI optimista con rollback. Después de cada mutación se recarga el board completo: es más simple que reconciliar a mano, y son pocos requests.
- **Sí: una mutación a la vez.** Con "esperar a Google", bloquear los controles evita carreras (por ejemplo, completar una tarea mientras se mueve).
- **Sí: refresco cada 5 min.** Las tareas cambian desde el celular más seguido que los eventos (el calendario usa 1 h).
- **Sí: drag & drop con mouse para mover entre listas y reordenar.** Decisión explícita del usuario. Se descartaron táctil, teclado y anidar arrastrando.
- **Sí: API nativa de drag & drop de HTML5.** Alcanza para mouse y no agrega dependencias.
- **Sí: completar un padre completa sus subtareas.** Decisión explícita del usuario. Es lo que hace la app de Google Tasks.
- **Sí: borrar con confirmación en el panel.** Decisión explícita del usuario. Deshacer no es limpio: recrear una tarea cambia su id.
- **Sí: "Completed (n)" plegable por columna, hasta 50 visibles.** Decisión explícita del usuario (sección plegable). El límite evita renderizar cientos de completadas viejas.
- **Sí: fecha sin hora, con atajos Today / Tomorrow / Pick date.** La API de Tasks descarta la hora. Los atajos los eligió el usuario.
- **Sí: `due` como string `YYYY-MM-DD` de punta a punta.** Convertirlo a `Date` en UTC−5 lo correría un día.
- **No: elegir qué listas mostrar.** Las 3 son fijas. Otras listas quedan para otro spec.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| `tasks.move` entre listas no se lleva las subtareas del padre. | El paso 3 lo verifica. Si no se las lleva, el servidor mueve cada subtarea a la lista destino con `parent` igual al padre. |
| `tasks.delete` de un padre deja subtareas huérfanas. | El servidor borra primero las subtareas y después el padre. |
| El scope `tasks` es sensible y la pantalla de consentimiento no lo tiene. | El README indica agregarlo. Sin él, Google no lo otorga y la card queda en `needs-scope` sin romper el calendario. |
| Listas con miles de completadas hacen lento `GET /board`. | Tope de 10 páginas por lista y 50 completadas visibles. Si molesta, un spec posterior puede usar `completedMin`. |
| Un drop deja el `previousId` mal calculado con la sección Completed en el medio. | Solo cuentan como destino las tareas pendientes de primer nivel. El cálculo sale de la lista ordenada, no del DOM. |
| Mover una tarea recurrente entre listas falla en Google. | Aviso "Couldn't move the task" y recarga. Las recurrentes están fuera de alcance. |
| Alguien cambia las tareas desde el celular mientras el panel está abierto. | Se aceptan los datos de Google al guardar. El panel solo manda los campos que cambiaron. |

## Lo que **no** está en este spec

- Notas / Google Keep (spec propio).
- Otras listas además de Debo, Debería y Podría, o crear las que falten.
- Hora en las fechas, recordatorios y tareas recurrentes.
- Drag & drop táctil o por teclado, y anidar arrastrando.
- UI optimista y deshacer.
- Tasks desde la LAN.
- Tareas con fecha dentro del calendario.
- Tests automatizados.
