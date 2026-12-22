# Notes (Notion)

Guía de la card de notas, de la integración con Notion, del Markdown y del editor Tiptap (specs 17, 20 y 24). Configuración para quien instala: [docs/setup/notion.md](../setup/notion.md).

## Card (`NotesCard.tsx`, solo Notes)

- Notas de una base de datos de Notion en un mosaico al estilo Google Keep (specs 17 y 20).

## Integración con Notion

- **Integración interna de Notion, sin login:** `NOTION_TOKEN` + `NOTION_DATABASE_ID` en `.env` (sin `VITE_`; los pasos están en `.env.example` y en la guía de setup).
- Los lee el plugin de Vite `server/notesPlugin.ts`, montado en dev y en preview como el del calendario.

### Rutas

- `/api/notes/{board,create,update,delete}`, con cuerpos JSON ≤ 256 KB.
- **Solo localhost**, como Calendar y Tasks. `isLocalRequest` vive en `server/localRequest.ts`, compartido con los plugins de calendario, launcher y PTZ y con el guard global `localhostOnlyPlugin`.
- 403 si no es local o si es un POST de otro sitio.
  - `isSameOriginPost`, en el mismo archivo, aplica a todo POST con efectos: sign out de Calendar, Tasks, Notes, launcher y PTZ.
  - Exige `Content-Type: application/json` cuando hay cuerpo, y un `Sec-Fetch-Site` / `Origin` del mismo host.
  - El motivo: una página de otro sitio abierta en el navegador de la PC también pasa `isLocalRequest`.
- 503 si no está configurado.
- 409 `{ reason: 'schema', missing }`.
- 400 y 502.

### Llamadas a Notion (`server/notionNotesApi.ts`)

- `fetch` nativo con `Notion-Version: 2025-09-03`.
- El primer data source de la base se resuelve una vez y queda en memoria; se olvida con un 404.
- **Nombres canónicos de propiedades (`PROPS`):**

  | Propiedad | Tipo | Uso |
  | --- | --- | --- |
  | `Title` | title | Título |
  | `Content` | rich text | Contenido |
  | `Label` | multi-select | Etiquetas; opciones y colores salen del schema |
  | `Fixed` | checkbox | Fijada (pinned) |
  | `Archived` | checkbox | Archivada |

  - Se resuelven contra el data source sin distinguir mayúsculas; primero se busca la coincidencia exacta.
  - Una propiedad que falta o tiene otro tipo da 409 y el mensaje "Missing properties in Notion: …" con los nombres canónicos.
- Las horas de creación y edición son el `created_time` / `last_edited_time` de la página.
- **Consulta:** la edición más reciente primero, 10 páginas de 100 (1000 notas). Un título o contenido con 25 segmentos (el tope del objeto página) se vuelve a leer completo desde el endpoint de propiedad de la página.
- **Texto:** para el servidor, título y contenido son **texto plano** en ambos sentidos.
  - Se leen como el `plain_text` concatenado.
  - Se escriben en segmentos de 2000 caracteres, con un máximo de 100 (200 000 caracteres; si no, 400). Guardar un contenido cambiado reemplaza su formato de Notion.
- Solo se pueden poner etiquetas que ya existen (una desconocida da 400).
- Borrar mueve la página a la papelera de Notion.

## Markdown

- **El título es texto plano; `content` guarda Markdown:** GFM con saltos de línea, `<u>…</u>` para subrayado y `&nbsp;` para párrafos vacíos consecutivos.
- Solo lo interpreta el cliente. Notion muestra los símbolos en crudo, y las notas viejas en texto plano se leen como Markdown sin marca ni migración.
- Helpers en `src/services/noteMarkdown.ts`.
  - `createNoteMarked` devuelve una instancia de `Marked` donde solo `<u>` es HTML y cualquier otra etiqueta es texto.
  - Nunca se usa el `marked` global, porque `@tiptap/markdown` registra sus tokenizers en la instancia que recibe, una vez por editor.

## Cliente

- `src/services/notesApi.ts` y `src/hooks/useNotionNotes.ts`:
  - Carga al montar, cada 5 min y con Retry.
  - Un refresco fallido conserva los datos con "Offline". Sin datos muestra "Couldn't load notes" + Retry.
  - Mientras `loading`, la cabecera muestra una píldora de búsqueda + 3 círculos, y el cuerpo `NotesSkeleton`: 4 chips y 8 notas en columnas CSS de al menos 260px.
  - Las mutaciones corren de a una con `busyNoteId`, con los pins y `+` deshabilitados.
  - Al terminar, una mutación reemplaza la nota con la respuesta de Notion en lugar de recargar, y descarta cualquier recarga en vuelo.
- El orden, la búsqueda y el reparto en columnas viven en `src/services/notesFilter.ts`.

### Cabecera

- Título: "Notes · Archived" en esa vista.
- Búsqueda local:
  - Busca en el título y en el contenido sin sus símbolos Markdown (`markdownToPlainText`, cacheado por nota en un `WeakMap`).
  - Recortada, sin distinguir mayúsculas ni acentos.
  - `X` / Esc la limpian.
- Badge Offline.
- Refresco (`ArrowClockwise`): gira mientras carga y se deshabilita durante una mutación.
- Toggle Archived: no se persiste y está apagado al entrar. Muestra solo las notas archivadas, sin pins y sin `+`.
- `+`.
- Debajo, chips de filtro por etiqueta: All + una por opción, una activa, combinada con la búsqueda.

### Cuerpo

- Secciones "Pinned" / "Others", con títulos solo cuando hay algo fijado. Cada una va con la edición más reciente primero.
- Columnas de al menos 260px contadas con un `ResizeObserver`. Cada nota va en orden a la columna con menos notas, así el mosaico se lee de izquierda a derecha.

### Orden manual (drag & drop)

- HTML5 nativo (mouse), apagado durante una mutación.
- La nota arrastrada toma el lugar de la nota sobre la que se suelta, solo dentro de su sección (Pinned / Others).
- El orden se guarda por pestaña de filtro (All + cada etiqueta, por nombre de etiqueta) en el localStorage `notes-order` (`src/services/notesOrder.ts`, `src/hooks/useNotesOrder.ts`).
  - Las notas nunca ordenadas van primero, por última edición; después el orden guardado.
  - El movimiento aplica a toda la pestaña, incluidas las notas archivadas y las ocultas por la búsqueda.
  - Al cargar el tablero se podan las pestañas de etiquetas eliminadas y los ids de notas borradas.
  - Un almacenamiento inválido vuelve al orden por defecto.
  - Una etiqueta activa eliminada en Notion vuelve a All.

### Nota (`NoteItem.tsx`)

- Título en negrita (oculto si está vacío).
- Contenido (`NoteContent.tsx`):
  - Elementos React construidos a partir de los tokens de `marked`, nunca con `dangerouslySetInnerHTML`.
  - Negrita, cursiva, subrayado, tachado, código, títulos, citas, listas y checklists con íconos `CheckSquare` / `Square`. Enlaces e imágenes como texto.
  - Cortado a 10 líneas con `max-height: 10lh`.
- Chips de etiqueta (`.note-label-<color>`, `--note-<color>` en `index.css` = los 10 colores de Notion).
- Toggle `PushPin`: visible al hacer hover / foco, siempre cuando está fijada y con `hover: none`. Fija al instante, y los fallos muestran un `.notes-toast` de 6 s.

## Panel de edición (`NoteEditPanel.tsx`)

- Se abre al hacer clic en una nota o en `+`. Panel glass `.task-edit-panel`, `min(760px, 100% − 16px)`, con `usePanelDismiss`.
- **Título.**
- **Contenido** (`NoteEditor.tsx`, un editor Tiptap creado por `src/hooks/useNoteEditor.ts`):
  - Crece de 5 a 22 líneas y luego hace scroll por dentro.
  - Es la única parte que cede alto cuando el panel no cabe en la card, hasta 5 líneas.
  - `Tab` / `Shift+Tab` cambian el nivel de lista.
  - Pegar siempre es texto plano, un párrafo por línea, sin interpretar símbolos.
  - `NoteEditorToolbar.tsx`: 12 botones en 3 grupos (texto, bloques, listas). Conserva el foco y la selección con `preventDefault` en `mousedown`.
- **Chips de etiqueta**, con la etiqueta activa del filtro preseleccionada al crear.
- **Toggle de pin**, no en notas archivadas.
- **Al editar:** "Edited … / Created …", "Open in Notion", Archive / Unarchive y Delete (con confirmación dentro del panel).

### Guardado al cerrar

- Todo es un borrador que se **guarda al cerrar el panel** (Esc / X / clic afuera). `Ctrl+S` también llama a `requestClose`.
- Se compara con la nota tal como estaba al abrirla; una recarga nunca lo toca.
- El contenido se compara con `baseline`: el Markdown que genera el editor al abrir, sin saltos de línea finales.
  - Nunca se compara con el `content` crudo: abrir, hacer clic o deshacer no debe reescribir una nota cuyo Markdown se normaliza distinto.
- Sin cambios, o una nota nueva vacía (`getText().trim() === ''`), no hay llamada.
- Si hay cambios: "Saving…" con los controles y la barra deshabilitados y el editor no editable.
- Si falla, el panel queda abierto con "Couldn't save" + Retry / Discard. Volver a cerrar reintenta.
- Archive envía los cambios pendientes + `archived: true, pinned: false`. Unarchive envía los cambios + `archived: false`.
