# 17 — Sección Notes: notas de Notion al estilo Google Keep

**Estado:** Implementado
**Depende de:** SPEC 12, SPEC 15
**Fecha:** 2026-10-28

**Objetivo:** Agregar al dock un modo **Notes**, debajo de Tasks, que lista, busca, crea, edita, fija, archiva y borra las notas de una base de datos de Notion en un mosaico al estilo Google Keep, con las fijadas arriba.

## Por qué existe este spec

- El usuario ya tiene en Notion una base de datos de notas, con sus propiedades y labels. Quiere verlas y editarlas desde el dashboard, como en Google Keep.
- Notion no usa OAuth para un solo usuario: alcanza con una **integración interna** (un token fijo). Por eso no hay login ni token cifrado como en el SPEC 13. El token vive en `.env`, del lado del servidor.
- Con un sexto botón (más Full) el dock puede no entrar en pantallas bajas o angostas. Por eso el dock suma scroll.

## Alcance

**Incluido:**

- **Conexión a Notion (servidor):**
  - Integración interna de Notion. Variables en `.env`, sin `VITE_`:
    - `NOTION_TOKEN` — el "Internal Integration Secret".
    - `NOTION_DATABASE_ID` — el id de la base de datos (32 hex, con o sin guiones).
  - Plugin Vite nuevo `server/notesPlugin.ts`, montado en `configureServer` y `configurePreviewServer`, igual que `calendarPlugin.ts`.
  - Llamadas a Notion en `server/notionNotesApi.ts`, con `fetch` nativo (sin SDK) y el header `Notion-Version: 2025-09-03`.
  - Al primer uso el servidor resuelve el `data_source_id` de la base (`GET /v1/databases/{id}` → `data_sources[0].id`) y lo guarda en memoria.
  - **Solo localhost**, igual que Calendar y Tasks: toda ruta responde `403` si el peer no es loopback o el `Host` no es `localhost`. La función `isLocalRequest` sale de `calendarPlugin.ts` a `server/localRequest.ts` y la usan los dos plugins.
- **Propiedades de la base (nombres exactos, fijos en el código):**
  - `Title` (title) → título de la nota.
  - `content` (rich text) → texto de la nota.
  - `Label` (multi-select) → labels. Las opciones (Info, Tesis, Project, Job, Data, Docs) y sus colores se leen del esquema de Notion, no están en el código.
  - `fixed` (checkbox) → nota fijada.
  - `archived` (checkbox) → nota archivada.
  - Creación y última edición: se usan `created_time` y `last_edited_time` del objeto página (siempre existen). Las propiedades "created time" / "last edited time" de la base no se leen.
  - Si falta alguna de `Title`, `content`, `Label`, `fixed` o `archived`, o tiene otro tipo, el board responde `409 { reason: 'schema', missing: [...] }` y la tarjeta dice qué propiedades faltan.
- **Rutas `/api/notes/*`** (JSON, cuerpo ≤ 256 KB):
  - `GET /api/notes/board` → `NotesBoardDto` con los labels del esquema y todas las notas.
  - `POST /api/notes/create` `{ title, content, labels, pinned }` → `201 NoteDto`. Una nota nueva nunca nace archivada.
  - `POST /api/notes/update` `{ id, title?, content?, labels?, pinned?, archived? }` → `200 NoteDto`. Solo se envían los campos cambiados.
  - `POST /api/notes/delete` `{ id }` → `204`. La página va a la papelera de Notion (`in_trash: true`).
  - Errores: `403` no local, `503` sin configurar, `409` esquema, `400` cuerpo inválido, `502 { error }` falla de Notion o de red.
- **Lectura de las notas:**
  - Query a la data source, ordenada por `last_edited_time` descendente, páginas de 100, hasta 10 páginas (1000 notas).
  - El título y el contenido se leen como **texto plano**: se concatena `plain_text` de todos los segmentos. El formato de Notion (negrita, links) no se muestra.
- **Escritura de las notas:**
  - El contenido se escribe como texto plano, partido en segmentos de 2000 caracteres (límite de Notion por segmento). Máximo 100 segmentos = 200 000 caracteres; más que eso responde `400`.
  - Guardar el contenido desde el dashboard **reemplaza** el formato que la nota tuviera en Notion. Solo pasa si el contenido cambió.
  - `labels` es la lista de nombres. Un nombre que no está en el esquema responde `400`: no se crean labels nuevos.
  - El título vacío se guarda vacío. En la tarjeta no se muestra título.
- **Navegación:**
  - `AppView` suma `'notes'`. Botón "Notes" en `SideDock.tsx` justo debajo de Tasks, con el ícono `Note` de Phosphor.
  - La vista no se persiste, igual que el resto.
  - **Scroll del dock:** en vertical (≥ 640px) el dock tiene `overflow-y: auto` cuando sus botones no entran en el alto de la ventana. En la barra inferior (< 640px) tiene `overflow-x: auto`. Usa las scrollbars globales de `index.css`.
- **Layout (`data-mode="notes"`):**
  - Desde 1400px: Notes 14 + Clock 6, los dos a doble alto. Comparte las reglas de Tasks y Camera, tamaños del reloj incluidos.
  - De 640 a 1399px y por debajo de 640px: mismo comportamiento que Tasks.
  - App solo monta Notes en este modo.
- **Tarjeta Notes (`NotesCard.tsx`):**
  - Cabecera: título "Notes", campo de búsqueda, botón `+` (nueva nota) y el badge "Offline" cuando falla una recarga con datos.
  - Fila de chips de filtro por label: `All` + un chip por opción del esquema, con su color. Un solo label activo a la vez. Arranca en `All`.
  - Botón toggle "Archived" (ícono `Archive` de Phosphor) en la cabecera, junto al `+`. Apagado por defecto, y no se persiste: al volver a Notes arranca apagado.
  - **Vista normal (por defecto):** las notas con `archived` están **ocultas**. Cuerpo con scroll propio: sección "Pinned" (notas con `fixed`) y sección "Others". Si no hay fijadas, no hay títulos de sección.
  - **Vista Archived (toggle encendido):** muestra **solo** las notas archivadas, en una sola sección sin títulos, ordenadas por última edición. El `+` se oculta y el título de la tarjeta dice "Notes · Archived".
  - Dentro de cada sección: orden por `lastEditedTime` descendente.
  - **Mosaico:** columnas de ancho mínimo 220px. El número de columnas sale del ancho del cuerpo (`ResizeObserver`). Las notas se reparten en orden a la columna más corta (por número de notas), así el orden se lee de izquierda a derecha como en Keep.
  - Estados:
    - Cargando la primera vez: "Loading notes…".
    - Sin configurar: "Notion is not configured".
    - No local: "Notes are only available on the PC".
    - Esquema: "Missing properties in Notion: content, fixed".
    - Error sin datos: "Couldn't load notes" + Retry.
    - Sin notas: "No notes yet".
    - Vista Archived sin notas: "No archived notes".
    - Búsqueda o filtro sin resultados: "No notes match".
- **Búsqueda:**
  - Local, sobre las notas cargadas, mientras se escribe.
  - Busca el texto (sin espacios a los costados) dentro del título o del contenido, sin distinguir mayúsculas ni tildes.
  - Se combina con el filtro de label (las dos condiciones a la vez).
  - Con búsqueda activa se mantienen las secciones Pinned / Others.
  - La búsqueda y el filtro de label se aplican también en la vista Archived, sobre las archivadas.
  - Una `X` en el campo limpia la búsqueda. Esc dentro del campo también.
- **Nota en el mosaico (`NoteItem.tsx`):**
  - Título en negrita, contenido con saltos de línea recortado a 10 líneas, chips de labels con su color.
  - Ícono de pin (`PushPin` de Phosphor): visible al pasar el mouse o con foco, siempre visible si está fijada y en pantallas táctiles (`@media (hover: none)`).
  - Clic en el pin fija o desfija al momento (`/update { pinned }`), sin abrir el panel.
  - En la vista Archived el pin no aparece.
  - Clic en la nota (o Enter / Espacio con foco) abre el panel de edición.
- **Panel de nota (`NoteEditPanel.tsx`, crear y editar):**
  - Panel de vidrio centrado dentro de `.notes-card`, `min(520px, calc(100% - 16px))`, con el mismo estilo que `TaskEditPanel.tsx`. Cierre con `usePanelDismiss.ts` (Esc, clic fuera, `X`).
  - Campos: título (input), contenido (textarea que crece de 5 a 16 líneas y después hace scroll), chips de labels para marcar y desmarcar (varios a la vez), toggle de pin.
  - Al crear, el label activo en el filtro (si no es `All`) viene marcado.
  - Pie (solo al editar): "Edited Oct 28, 10:42" y "Created Oct 3", link "Open in Notion" (`url` de la página), "Archive" (o "Unarchive" si está archivada) y "Delete".
  - En una nota archivada el toggle de pin no aparece.
  - **Autoguardado al cerrar:**
    - Si nada cambió, el panel se cierra sin llamadas.
    - Si cambió algo, se envía `/create` o `/update` con los campos cambiados. Mientras tanto el panel muestra "Saving…" y deshabilita los controles.
    - Si sale bien, el panel se cierra y la nota se reemplaza en la lista con la respuesta del servidor (sin recargar el board).
    - Si falla, el panel **sigue abierto** con "Couldn't save" y dos botones: Retry y Discard. Discard cierra y pierde los cambios.
    - Una nota nueva sin título, sin contenido y sin labels se descarta al cerrar, sin llamadas.
  - **Archive / Unarchive:**
    - "Archive" envía en un solo `/update` los cambios pendientes del panel + `archived: true` + `pinned: false` (como Keep, archivar desfija).
    - "Unarchive" envía los cambios pendientes + `archived: false`. La nota vuelve a "Others".
    - Si sale bien, el panel se cierra y la nota sale de la vista actual. Si falla, el panel sigue abierto con "Couldn't save" + Retry / Discard, igual que el autoguardado.
  - **Delete:** confirmación dentro del panel ("Delete this note?" + Delete / Cancel). Al confirmar se llama a `/delete`, el panel se cierra y la nota sale de la lista. Si falla, el panel muestra el error y sigue abierto.
- **Hook `useNotionNotes.ts`:**
  - Carga al montar, cada 5 min y con Retry.
  - Las mutaciones van de a una (`busyNoteId`). Mientras hay una en curso, los pins y el `+` están deshabilitados.
  - Una recarga fallida con datos deja los datos y muestra "Offline".
  - Una recarga no toca el borrador del panel abierto.
  - Los errores de pin muestran un toast de 6 s (`.notes-toast`), como `.tasks-toast`.
- **Colores de labels:** las 10 colores de Notion (`default`, `gray`, `brown`, `orange`, `yellow`, `green`, `blue`, `purple`, `pink`, `red`) pasan a variables `--note-<color>` en `index.css`, en tono neón acorde al resto, y a clases `.note-label-<color>`.
- **Documentación:**
  - `CLAUDE.md`: Navigation (Notes y el scroll del dock), Styling (modo `notes`) y un párrafo nuevo "Notes card".
  - `.env.example`: `NOTION_TOKEN` y `NOTION_DATABASE_ID`, con cómo crear la integración y conectarla a la base.

**No incluido (fuera de este spec):**

- Archivar desde la tarjeta del mosaico (solo desde el panel).
- Archivar varias notas a la vez.
- Mostrar o editar el formato de Notion (negrita, links, listas). Todo es texto plano.
- Links clicables en el contenido.
- Crear, renombrar o recolorear labels desde el dashboard.
- Colores de fondo de nota, imágenes, checklists o recordatorios al estilo Keep.
- El cuerpo (bloques) de la página de Notion: solo se usan las propiedades.
- Ordenar notas a mano (drag & drop).
- Búsqueda en el servidor de Notion.
- Acceso desde la LAN (celular, tablet).
- Restaurar notas de la papelera.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

```ts
// src/types/notes.ts — NUEVO (y su copia en server/notionNotesApi.ts)
export type NotionColor =
  | 'default' | 'gray' | 'brown' | 'orange' | 'yellow'
  | 'green' | 'blue' | 'purple' | 'pink' | 'red';

export interface NoteLabel {
  name: string;          // 'Tesis'
  color: NotionColor;    // del esquema de Notion
}

export interface Note {
  id: string;            // id de la página de Notion
  title: string;         // texto plano, puede ser ''
  content: string;       // texto plano con '\n'
  labels: string[];      // nombres, en el orden de Notion
  pinned: boolean;       // propiedad `fixed`
  archived: boolean;     // propiedad `archived`
  createdTime: string;   // ISO 8601 (created_time de la página)
  lastEditedTime: string;// ISO 8601 (last_edited_time de la página)
  url: string;           // link a la página en Notion
}

export interface NotesBoard {
  labels: NoteLabel[];   // opciones de `Label`, en el orden del esquema
  notes: Note[];
}

export interface NewNote {
  title: string;
  content: string;
  labels: string[];
  pinned: boolean;
}

export type NoteChanges = Partial<NewNote> & { archived?: boolean };
```

Constantes en `server/notionNotesApi.ts`:

```ts
const NOTION_VERSION = '2025-09-03';
const PROPS = { title: 'Title', content: 'content', labels: 'Label', pinned: 'fixed', archived: 'archived' } as const;
const RICH_TEXT_CHUNK = 2000;   // caracteres por segmento
const MAX_CHUNKS = 100;         // → 200 000 caracteres
const MAX_QUERY_PAGES = 10;     // 10 × 100 = 1000 notas
```

Convenciones:

- `last_edited_time` de Notion tiene resolución de minutos. Dos notas editadas en el mismo minuto quedan en el orden en que llegan.
- La búsqueda normaliza con `toLowerCase()` + `normalize('NFD')` sin marcas diacríticas. Helpers de orden, búsqueda y reparto en columnas en `src/services/notesFilter.ts`.

## Archivos

- `server/localRequest.ts` — NUEVO: `isLocalRequest` (sale de `calendarPlugin.ts`).
- `server/calendarPlugin.ts` — CAMBIA: importa `isLocalRequest`.
- `server/notionNotesApi.ts` — NUEVO: data source, esquema, query, create, update, trash, mapeo a `Note`.
- `server/notesPlugin.ts` — NUEVO: rutas `/api/notes/*`, validación y errores.
- `vite.config.ts` — CAMBIA: monta `notesPlugin(env)`.
- `.env.example` — CAMBIA.
- `src/types/notes.ts` — NUEVO.
- `src/services/notesApi.ts` — NUEVO: cliente `fetch` de las rutas.
- `src/services/notesFilter.ts` — NUEVO.
- `src/hooks/useNotionNotes.ts` — NUEVO.
- `src/components/NotesCard.tsx`, `NoteItem.tsx`, `NoteEditPanel.tsx` — NUEVOS.
- `src/App.tsx`, `src/components/SideDock.tsx` — CAMBIAN.
- `src/App.css`, `src/index.css` — CAMBIAN.
- `CLAUDE.md` — CAMBIA.

## Plan de implementación

1. **Dock y modo vacío.**
   - `AppView` suma `'notes'`. Botón Notes debajo de Tasks.
   - Scroll del dock en vertical y en barra inferior.
   - `NotesCard` vacía con "Notes" en `data-mode="notes"`, Notes 14 + Clock 6.
   - Prueba manual: con la ventana baja, el dock hace scroll y Full se alcanza.
2. **`server/localRequest.ts`.** Mover `isLocalRequest`. Calendar y Tasks siguen funcionando igual.
3. **Lectura en el servidor.**
   - `notionNotesApi.ts`: data source, esquema (labels + validación de propiedades), query paginada, mapeo a `Note`.
   - `notesPlugin.ts` con `GET /board`, `403` / `503` / `409` / `502`. Montarlo en `vite.config.ts`.
   - Prueba manual: `curl http://localhost:5173/api/notes/board` devuelve las notas.
4. **Listado.**
   - `types/notes.ts`, `notesApi.ts`, `useNotionNotes.ts` (carga, 5 min, Retry, Offline).
   - `NoteItem` y mosaico en `NotesCard` con Pinned / Others y todos los estados. Las archivadas quedan ocultas.
   - Toggle "Archived" que muestra solo las archivadas.
   - Variables `--note-<color>` y clases de labels.
5. **Búsqueda y filtro por label.** `notesFilter.ts` y la cabecera de la tarjeta.
6. **Escritura en el servidor.** `/create`, `/update`, `/delete` con validación y segmentos de 2000 caracteres.
7. **Pin en la tarjeta.** `/update { pinned }`, `busyNoteId`, toast de error.
8. **Panel de nota.**
   - `NoteEditPanel` para crear (`+`) y editar (clic en la nota).
   - Autoguardado al cerrar, "Saving…", "Couldn't save" + Retry / Discard, descarte de nota nueva vacía.
   - Archive / Unarchive, Delete con confirmación, pie con fechas y "Open in Notion".
9. **Documentación.** `CLAUDE.md` y `.env.example`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] El dock muestra Notes justo debajo de Tasks.
- [ ] Con la ventana a 500px de alto (≥ 640px de ancho), el dock hace scroll vertical y el botón Full se alcanza.
- [ ] Por debajo de 640px de ancho, la barra inferior hace scroll horizontal si los botones no entran.
- [ ] A ≥ 1400px, Notes ocupa 14 columnas y el reloj 6, los dos a doble alto.
- [ ] Sin `NOTION_TOKEN` o `NOTION_DATABASE_ID`, la tarjeta dice "Notion is not configured".
- [ ] Desde otro dispositivo de la LAN, la tarjeta dice "Notes are only available on the PC" y `/api/notes/board` responde `403`.
- [ ] Renombrar `fixed` en Notion hace que la tarjeta diga "Missing properties in Notion: fixed".
- [ ] Al entrar a Notes, ninguna nota con `archived` marcado aparece en el mosaico.
- [ ] Encender "Archived" muestra solo las notas archivadas, sin pins y sin `+`. Apagarlo vuelve a la vista normal.
- [ ] Salir de Notes y volver deja "Archived" apagado.
- [ ] "Archive" en el panel de una nota fijada la marca `archived`, la desmarca de `fixed` en Notion y la saca de la vista normal.
- [ ] "Unarchive" en la vista Archived desmarca `archived` en Notion y la nota aparece en "Others" de la vista normal.
- [ ] Renombrar `archived` en Notion hace que la tarjeta diga "Missing properties in Notion: archived".
- [ ] Las notas con `fixed` aparecen en "Pinned" y el resto en "Others", cada sección ordenada por última edición, la más reciente primero.
- [ ] Sin notas fijadas, no aparecen los títulos de sección.
- [ ] Las notas se leen de izquierda a derecha en el mosaico, y el número de columnas cambia al redimensionar.
- [ ] Los chips de label usan los colores del esquema de Notion.
- [ ] Escribir "tesis" en la búsqueda encuentra una nota con "Tésis" en el contenido.
- [ ] Búsqueda + filtro de label muestran solo las notas que cumplen las dos condiciones. Sin resultados aparece "No notes match".
- [ ] Clic en el pin de una nota la mueve a "Pinned" y la propiedad `fixed` queda marcada en Notion.
- [ ] Crear una nota con título, contenido y dos labels con `+` y cerrar con Esc la crea en Notion con esos valores.
- [ ] Abrir y cerrar una nota sin cambios no hace ninguna llamada a `/update`.
- [ ] Abrir `+` y cerrar sin escribir nada no crea ninguna página en Notion.
- [ ] Editar el contenido y hacer clic fuera del panel guarda el cambio en Notion.
- [ ] Una nota con más de 2000 caracteres de contenido se guarda y se lee completa.
- [ ] Con Notion caído (por ejemplo, token inválido), cerrar un panel con cambios deja el panel abierto con "Couldn't save", Retry y Discard.
- [ ] Delete con confirmación manda la página a la papelera de Notion y la nota sale de la lista.
- [ ] "Open in Notion" abre la página de la nota.
- [ ] Una recarga fallida con notas ya cargadas mantiene las notas y muestra "Offline".

## Decisiones tomadas y descartadas

- **Sí: integración interna de Notion con token en `.env`.** Un solo usuario. No hace falta OAuth.
- **No: OAuth público de Notion.** Más trabajo (callback, token cifrado) sin ganancia.
- **Sí: solo localhost.** Igual que Calendar y Tasks. El token da acceso de escritura a las notas.
- **No: acceso desde la LAN.** Cualquiera en la Wi‑Fi podría leer y editar notas.
- **Sí: `fetch` nativo y `Notion-Version: 2025-09-03` (data sources).** Sin dependencias nuevas, y la versión actual de la API.
- **Sí: Notes 14 + Clock 6.** Consistente con Tasks, Focus y Camera.
- **Sí: autoguardado al cerrar, como Keep.** Elección del usuario frente a un botón Save explícito y al autoguardado mientras se escribe (más llamadas, límite de ~3 req/s de Notion).
- **Sí: si falla el guardado, el panel sigue abierto.** Con autoguardado, nada debe perderse en silencio.
- **Sí: texto plano en título y contenido.** Un editor enriquecido es otro proyecto. El costo es que editar el contenido borra el formato hecho en Notion.
- **No: links clicables.** El usuario eligió texto plano.
- **Sí: labels solo existentes, asignar y filtrar.** Crear y colorear labels se hace en Notion.
- **Sí: un solo label activo en el filtro.** Más simple. La búsqueda cubre lo demás.
- **Sí: búsqueda local en título + contenido.** Instantánea y sin llamadas. Los labels no entran en la búsqueda: para eso está el filtro.
- **No: búsqueda en Notion.** Más lenta, solo vale con miles de notas.
- **Sí: borrar a la papelera de Notion.** Recuperable desde Notion.
- **Sí: archivado con la propiedad `archived`, oculto por defecto.** Pedido del usuario después del primer borrador (antes estaba fuera).
- **Sí: vista Archived como toggle que muestra solo las archivadas.** Como Keep. Mezclarlas con las demás ensucia el mosaico.
- **No: persistir el toggle.** Por defecto las archivadas tienen que estar ocultas.
- **Sí: archivar desfija.** Como Keep. Una nota archivada y fijada no tiene sección donde ir.
- **Sí: Archive / Unarchive solo desde el panel.** La tarjeta ya tiene el pin. Archivar está a un clic de distancia en el panel.
- **Sí: filtrar archivadas en el cliente.** El board ya trae todas las notas, y el toggle cambia al instante sin otra llamada.
- **Sí: `created_time` / `last_edited_time` de la página.** Siempre existen; no dependen de que las propiedades se llamen de cierta forma.
- **Sí: nombres de propiedades fijos en el código.** Confirmados por el usuario. Si faltan, la tarjeta lo dice.
- **Sí: mosaico repartido por JS en columnas.** CSS `columns` ordena de arriba abajo; Keep se lee de izquierda a derecha.
- **Sí: reemplazar la nota con la respuesta del servidor tras guardar.** Evita recargar 1000 notas por cada cambio.
- **Sí: pin directo en la tarjeta y también en el panel.** Como Keep.
- **Sí: scroll en el dock.** Con seis botones más Full puede no entrar en pantallas bajas.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| La base no está conectada a la integración ("Connections" en Notion) y la API responde 404 | El `502` lleva el mensaje "Share the database with the integration". `.env.example` explica el paso. |
| Límite de ~3 req/s de Notion | Las mutaciones van de a una. La recarga es cada 5 min. Un `429` se muestra como `502`. |
| Editar desde el dashboard borra el formato hecho en Notion | Solo pasa si el contenido cambió. Documentado en `CLAUDE.md`. |
| La nota se edita en Notion mientras el panel está abierto | El último guardado gana. Una recarga no pisa el borrador abierto. |
| La base tiene varias data sources | Se usa la primera (`data_sources[0]`). |
| Más de 1000 notas (archivadas incluidas) | Se cargan las 1000 editadas más recientemente; una archivada vieja puede no aparecer en la vista Archived. |

## Lo que **no** está en este spec

- Archivar desde la tarjeta del mosaico o en lote.
- Formato enriquecido, links clicables y el cuerpo de la página de Notion.
- Crear, renombrar o recolorear labels.
- Colores de nota, imágenes, checklists y recordatorios.
- Orden manual de notas.
- Búsqueda en Notion.
- Acceso desde la LAN.
- Restaurar notas de la papelera.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
