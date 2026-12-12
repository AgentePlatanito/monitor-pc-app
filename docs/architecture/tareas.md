# Tasks (Google Tasks)

Guía de la card de tareas, de sus rutas y de los paneles de creación y edición (specs 15, 16 y 24). Configuración para quien instala: [docs/setup/google.md](../setup/google.md).

## Card (`TasksCard.tsx`, solo Tasks)

- Las listas de Google Tasks "Debo 🔴" / "Debería 🟡" / "Podría 🟢" como 3 columnas (spec 15).
- Lado a lado desde 640px y apiladas por debajo, cada una con su propio scroll.

## Login y scope

- **Mismo login y mismo token que el calendario.** El OAuth también pide el scope opcional `https://www.googleapis.com/auth/tasks` (`TASKS_SCOPE`, `server/googleOAuth.ts`).
- El scope concedido se guarda en `.calendar-token` (campo `scope`; si falta, en archivos viejos, solo cuenta el calendario) y `/api/calendar/status` informa `tasksGranted`.
- Sin ese scope la card muestra `needs-scope` con "Reconnect Google" → `/api/calendar/auth/start?return=tasks`, cuyo callback aterriza en `/?view=tasks`.
- Cerrar sesión desde cualquiera de las dos cards desconecta ambas.

## Servidor

- Rutas `/api/tasks/{board,create,update,delete,move}`, servidas por el mismo `calendarPlugin.ts` (es dueño del token) a través de `server/tasksRoutes.ts`.
- `tasksRoutes.ts`: enrutado, cuerpos JSON ≤ 64 KB, 403 no local (o POST de otro sitio, `isSameOriginPost`) / 503 / 401 `{ reason: 'signed-out' | 'scope' }` / 400 / 502.
- Llamadas a Google en `server/googleTasksApi.ts`:
  - Listas buscadas por nombre: sin distinguir mayúsculas, acentos, emojis / símbolos ni espacios; gana la primera coincidencia.
  - Hasta 10 páginas de 100 tareas por lista.
  - Cascada de completado: completar un padre completa sus subtareas pendientes; des-completar una subtarea des-completa un padre completado.
  - Borrar elimina primero las subtareas.
  - `/move` mueve las subtareas que Google dejó atrás cuando un padre cambia de lista.

## Fechas y orden

- `due` viaja como `'YYYY-MM-DD'` de punta a punta, nunca a través de `new Date()`. Helpers en `src/services/taskDates.ts`.
- El orden, "(No title)" y el cálculo de `previous` al soltar viven en `src/services/taskOrder.ts`.

## Columna (`TaskColumn.tsx`)

- Tareas pendientes de primer nivel ordenadas por `byDueThenPosition`:
  1. Por `due`, la más temprana primero y las sin fecha al final.
  2. Luego por la primera hora de 24 h `H:MM` / `HH:MM` del título: la más temprana primero, las que no tienen hora después.
  3. Empates por `position`.
- Las subtareas pendientes van indentadas, en el mismo orden.
- Agrupadas en Today (incluye vencidas) / Tomorrow / Later (`dueGroup` en `taskDates.ts`; las sin fecha van en Later).
- `+` en la cabecera abre `TaskCreatePanel.tsx`.
- "Completed (n)" plegable: cerrado, hasta 50, las más nuevas primero.
- Un mensaje "not found" si la lista no existe.

## Tarea (`TaskItem.tsx`)

- Círculo, título, primera línea de las notas, chip de fecha (Today / Tomorrow / `Mon, Nov 3`, en rojo si está vencida) y "2/5" en los padres.

## Panel de creación (`TaskCreatePanel.tsx`)

- El mismo panel glass y los mismos campos que el de edición: título, notas, fecha y chips de lista, con la columna preseleccionada.
- Subtareas en borrador, creadas después de la tarea y en orden.
- Create, Enter en el título o `Ctrl+S` esperan a Google con `"Creating…"`.
- Si falla, mantiene el borrador abierto con Retry / Cancel. Recuerda un `parentId` ya creado, así reintentar subtareas fallidas nunca duplica el padre.

## Panel de edición (`TaskEditPanel.tsx`)

- Comparte `TaskDueField.tsx` y `src/hooks/usePanelDismiss.ts` con el de creación.
- Panel glass centrado (`min(400px, 100% − 16px)`) dentro de `.tasks-card`.
- Campos:
  - Título.
  - Notas, que crecen de 3 a 10 líneas.
  - Fecha: etiqueta "Date" + la fecha o "No date". Botones Today / Tomorrow / Pick date (activo y con la fecha cuando no es ninguna de las dos) / Clear.
  - Subtareas de una tarea de primer nivel.
  - Borrar con confirmación dentro del panel.
  - "Open in Google Tasks".
- Save (o `Ctrl+S`) envía solo los campos cambiados y cierra al instante si no cambió nada.
- Save y Delete esperan a Google (`"Saving…"` / `"Deleting…"`). Si fallan, el panel queda abierto con Retry / Discard (u OK) y no dispara `.tasks-toast`.
- Los bloques del panel usan `.task-edit-field` (fila de etiqueta + contenido).
- El foco sigue las reglas globales de `index.css` (ver [layout-y-estilos.md](layout-y-estilos.md)).
- Con un panel abierto, el dock y los atajos de navegación quedan bloqueados (ver [navegacion-y-atajos.md](navegacion-y-atajos.md)).

## Drag & drop

- HTML5 nativo (mouse) para las tareas pendientes de primer nivel, dentro de una columna y entre columnas, con una línea de destino.
- Soltar en el mismo lugar no envía nada.

## Datos (`src/hooks/useGoogleTasks.ts`)

- Carga al montar, cada 5 min y al refrescar. Cliente en `src/services/tasksApi.ts`.
- Las mutaciones esperan a Google: **sin UI optimista**.
- Corren de a una (`busyTaskId`): todos los controles de acción quedan deshabilitados y la tarea lleva `.is-pending`. Al terminar se recarga todo el tablero.
- Los fallos a nivel de tablero (completar, subtarea rápida, mover) muestran un `.tasks-toast` de 6 s.
- Un refresco fallido conserva los datos con un badge "Offline". Sin datos muestra "Couldn't load tasks" + Retry.
- Mientras `loading`, la cabecera muestra 2 círculos placeholder y el cuerpo `TasksSkeleton` (3 columnas de 4 filas).
