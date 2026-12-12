# 20 — Notes: editor con formato en el panel de la nota

**Estado:** Implementado
**Depende de:** SPEC 17
**Fecha:** 2026-11-06

**Objetivo:** Reemplazar el textarea del panel de la nota por un editor visual con barra de formato (negrita, títulos, listas, checklists), guardando el contenido como Markdown en la propiedad `content` y mostrándolo con formato en el mosaico.

## Por qué existe este spec

- El contenido de una nota hoy es texto plano. El usuario quiere escribir con listas, cursivas y títulos, como en un editor con barra.
- La propiedad `content` de Notion no admite títulos ni listas reales. Los bloques del cuerpo de la página sí, pero exigen una llamada por nota al cargar el board (con ~3 req/s, 300 notas tardan ~100 s).
- Markdown dentro de `content` resuelve las dos cosas: no suma llamadas y no hay que migrar notas. El costo es que en Notion se ven los símbolos crudos. El usuario lo aceptó.
- Este spec revierte dos decisiones del SPEC 17: "texto plano en título y contenido" (el título sigue plano) y "sin dependencias nuevas" (solo para el editor).

## Alcance

**Incluido:**

- **Editor visual (Tiptap) en `NoteEditPanel.tsx`, al crear y al editar:**
  - Reemplaza el textarea de contenido. Lo que se escribe ya se ve con formato.
  - Placeholder "Note", como ahora.
  - Crece de 5 a 22 líneas y después hace scroll dentro del editor.
  - Atajos estándar de Tiptap: `Ctrl+B`, `Ctrl+I`, `Ctrl+U`, `Ctrl+Z`.
  - Atajos de escritura de Tiptap: `- ` inicia una lista, `# ` un título, `[ ] ` una checklist, etc.
  - `Tab` / `Shift+Tab` cambian el nivel dentro de una lista. Fuera de una lista, `Tab` mueve el foco normalmente.
- **Barra de formato (`NoteEditorToolbar.tsx`):**
  - Fija arriba del área de escritura, no se va con el scroll del contenido. Se envuelve a otra fila si no entra.
  - Tres grupos separados, con estos íconos de Phosphor:
    - Texto: `TextB`, `TextItalic`, `TextUnderline`, `TextStrikethrough`, `Eraser` (limpiar formato).
    - Bloques: `TextHOne`, `TextHTwo`, `Quotes`, `CodeBlock`.
    - Listas: `ListNumbers`, `ListBullets`, `ListChecks`.
  - Cada botón tiene `aria-label` y `title` en inglés (`Bold (Ctrl+B)`), y `aria-pressed` y `.is-active` cuando el formato está activo en el cursor.
  - Clic en un botón no quita el foco ni la selección del editor.
  - "Limpiar formato" quita marcas y bloques de la selección (`unsetAllMarks` + `clearNodes`).
- **Panel de la nota:**
  - `.note-edit-panel` pasa de 600px a `min(760px, calc(100% - 16px))`.
  - Si el panel no entra en el alto de la tarjeta, se encoge primero el editor, sin bajar de 5 líneas. Así no aparecen dos scrolls anidados en el caso normal.
  - El resto no cambia: título, labels, pin, pie, Archive / Unarchive, Delete.
- **Guardado:**
  - Sigue siendo al cerrar (Esc, X, clic fuera), con "Saving…" y "Couldn't save" + Retry / Discard (SPEC 17).
  - Mientras guarda, el editor queda no editable y la barra deshabilitada.
  - El cambio se mide contra el Markdown que el editor genera al abrir (`baseline`), no contra el `content` crudo. Abrir y cerrar sin editar no hace ninguna llamada aunque el Markdown normalizado difiera. Editar y deshacer tampoco.
  - Una nota nueva cuyo editor no tiene texto (`getText().trim() === ''`), sin título y sin labels se descarta, como ahora.
- **Pegar:**
  - Siempre como texto plano (`text/plain`). `Ctrl+V` y `Ctrl+Shift+V` hacen lo mismo.
  - Cada línea pegada es un párrafo. Los símbolos no se interpretan al pegar.
- **Mosaico (`NoteContent.tsx`, usado por `NoteItem.tsx`):**
  - Muestra el formato en solo lectura: negrita, cursiva, subrayado, tachado, código, títulos, citas, listas y checklists.
  - Las casillas son íconos (`CheckSquare` / `Square`), no controles. Los ítems marcados van tachados y atenuados.
  - Clic en cualquier parte de la nota abre el panel, como ahora.
  - Se recorta a la altura de 10 líneas de texto normal (`max-height`, porque `line-clamp` no funciona entre varios bloques).
  - Los links se muestran como texto, sin ser clicables.
  - Se renderiza con elementos de React desde los tokens de `marked`. Nunca con `dangerouslySetInnerHTML`.
  - HTML dentro del contenido: solo `<u>` tiene efecto. El resto se muestra como texto literal.
- **Búsqueda (`notesFilter.ts`):**
  - Busca en el texto sin símbolos: `markdownToPlainText(note.content)`. Buscar "**" no encuentra una nota por su negrita, y buscar "pan" encuentra `*pan*`.
  - El resultado se cachea por nota en un `WeakMap`, para no reparsear en cada tecla.
- **Notas existentes:**
  - Se interpretan como Markdown al leerlas, sin marca ni migración. Una línea que empieza con `- ` se ve como lista.
  - Los saltos de línea simples se conservan (`breaks: true`).
  - Nada se reescribe en Notion hasta que se edite y guarde esa nota.
- **Documentación:** `CLAUDE.md` (párrafo "Notes card": contenido en Markdown, editor, render del mosaico).

**Fuera de alcance (para specs futuros):**

- Formato en el título. Sigue siendo texto plano.
- Marcar casillas o interactuar desde el mosaico.
- Botón de link, links clicables, imágenes y tablas.
- Alineación de texto: Markdown no la guarda.
- Guardar mientras se escribe.
- Pegar conservando formato.
- Ver el formato real en Notion (bloques del cuerpo o anotaciones de rich text).
- Modo fuente para editar el Markdown a mano.
- Cambios en el servidor o en las rutas `/api/notes/*`.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

Este spec no agrega estructuras persistidas ni cambia `Note`, `NoteDto` ni las rutas. Cambia lo que significa `content`:

```ts
// src/types/notes.ts — solo cambia el comentario
content: string; // Markdown (GFM con breaks); texto plano antiguo se lee igual
```

Formato guardado en `content`:

```markdown
# Título

Texto con **negrita**, *cursiva*, <u>subrayado</u>, ~~tachado~~ y `código`.

- viñeta
  - segundo nivel

1. numerada

- [ ] pendiente
- [x] hecha

> cita
```

Configuración del editor (`src/hooks/useNoteEditor.ts`):

```ts
StarterKit.configure({ link: { openOnClick: false, autolink: false, linkOnPaste: false } })
TaskList, TaskItem.configure({ nested: true })       // @tiptap/extension-list
Placeholder.configure({ placeholder: 'Note' })       // @tiptap/extensions
Markdown.configure({ marked: createNoteMarked() })   // una instancia por editor, ver abajo
```

API de `src/services/noteMarkdown.ts`:

```ts
createNoteMarked(): Marked                        // gfm + breaks; HTML literal salvo <u>
parseNoteMarkdown(markdown: string): Token[]      // lexer de createNoteMarked, mismas opciones que el editor
markdownToPlainText(markdown: string): string     // sin símbolos, para buscar
```

Convenciones:

- El subrayado se guarda como `<u>…</u>`. Es lo que serializa `@tiptap/extension-underline`.
- Los párrafos vacíos consecutivos se guardan como `&nbsp;` (`@tiptap/extension-paragraph`). `NoteContent` y `markdownToPlainText` los tratan como vacíos.
- `Link` queda registrado sin botón para que una URL en Markdown no se pierda al guardar.

### Resultado de la ida y vuelta (paso 2)

Probado con un `Editor` real y esta configuración sobre `jsdom`, sin pasar por Notion: Markdown → editor → Markdown → editor.

- **Se conserva:** cada formato del modelo de datos, saltos simples, párrafos vacíos, listas anidadas (mezcladas y a 4 niveles) y URLs en Markdown.
- **Corregido, HTML literal:** `@tiptap/markdown` borraba `<div>` o `<script>` y convertía `<b>` en negrita, así que `usar <div> aquí` perdía la etiqueta al guardar. `createNoteMarked()` hace que solo `<u>` sea HTML. El resto se ve como texto, igual que en el mosaico.
- **Corregido, `marked` global:** `@tiptap/markdown` registra sus tokenizers en el `marked` que recibe, una vez por editor. Sin instancia propia, el `marked` global cambiaría al abrir una nota y afectaría al mosaico.
- **Corregido, guardado falso:** `TrailingNode` de StarterKit añade un párrafo vacío tras una lista, cita o código final en la primera transacción, y bastaba un clic para que el Markdown difiriera del `baseline`. `baseline` y lo que se guarda van sin saltos de línea finales. Las líneas en blanco al final de una nota no se conservan.
- **Se normaliza al guardar, sin perder contenido:**
  - Salto simple → dos espacios + salto.
  - `* a` → `- a`, y `1) a` → `1. a`.
  - Título subrayado (`Título` + `---`) → `## Título`.
  - Sangría de 4 espacios → bloque de código con ```` ``` ````.
  - URL suelta → `[url](url)`.
- **Se escapa:** `*`, `_`, `\`, `` ` ``, `&`, `<` y `>` de texto normal se guardan como `\*`, `\_`, `&amp;`, `&lt;`, etc. En la app se ven bien. En Notion se ven crudos.

Limitaciones aceptadas, sin arreglo en este spec:

- **Texto que parece un bloque:** un párrafo con el texto literal `- a`, `# a` o `1. a` (por ejemplo, pegado) se abre como lista o título al reabrir. Es el riesgo previsto abajo. `**a**` y `> a` sí se escapan y siguen como texto.
- **Bloques vacíos:** no sobreviven al reabrir.
  - Una lista cuyo único ítem está vacío vuelve como el texto `- `.
  - Un ítem numerado vacío al final desaparece.
  - Un título vacío vuelve como párrafo.
  - Una cita vacía se pierde al segundo guardado.
  - Los ítems vacíos de una lista con más ítems, y las checklists, sí se conservan.
- **Tablas e imágenes:** al editar, una tabla queda en una línea y una imagen conserva solo su texto alternativo. Es el riesgo previsto abajo.
- **`<u>` o `</u>` sueltos:** una etiqueta sin pareja desaparece al guardar. El texto de alrededor se conserva.

## Archivos

- **Nuevos:**
  - `src/hooks/useNoteEditor.ts` — crea el editor, la configuración de arriba, el `baseline` y el pegado como texto plano.
  - `src/components/NoteEditor.tsx` — `EditorContent` + barra.
  - `src/components/NoteEditorToolbar.tsx`
  - `src/components/NoteContent.tsx` — tokens de `marked` → elementos de React.
  - `src/services/noteMarkdown.ts`
- **Modificados:**
  - `package.json`, `package-lock.json`
  - `src/components/NoteEditPanel.tsx`, `src/components/NoteItem.tsx`
  - `src/services/notesFilter.ts`, `src/types/notes.ts`
  - `src/App.css`, `CLAUDE.md`

## Plan de implementación

1. **Dependencias y editor mínimo.**
   - Instalar en la misma versión `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-list`, `@tiptap/extensions`, `@tiptap/markdown` (3.33.0), y `marked@^17` (la línea que usa `@tiptap/markdown`, para no duplicarla).
   - `useNoteEditor.ts` y `NoteEditor.tsx` sin barra. El panel usa el editor, y `pendingChanges` compara `getMarkdown()` contra `baseline`.
   - Prueba manual: escribir `- uno` y `**dos**`, cerrar, y ver esos símbolos en la propiedad `content` en Notion. Abrir y cerrar sin editar no llama a `/update`.
2. **Comprobar la ida y vuelta.**
   - `@tiptap/markdown` se declara "early release" y su documentación no garantiza una ida y vuelta sin pérdidas.
   - Prueba manual: una nota con cada formato del modelo de datos, más saltos simples, párrafos vacíos, listas anidadas y una URL en Markdown. Guardar, reabrir y comparar.
   - Si algo se pierde, se corrige con `renderMarkdown` / `parseMarkdown` propios de esa extensión. Lo que no tenga arreglo se anota en este spec antes de seguir.
3. **Barra de formato.** `NoteEditorToolbar.tsx` con los tres grupos, `aria-pressed` con `useEditorState`, y el editor no pierde el foco al hacer clic.
4. **Panel y estilos.**
   - Ancho de 760px, crecimiento de 5 a 22 líneas, barra fija, encogimiento en alto, placeholder.
   - Foco del editor con `--focus-border` + `--focus-halo`, igual que `.task-edit-notes`.
   - Estilos de listas, títulos, citas y código dentro de `.note-editor-body`.
   - Editor no editable y barra deshabilitada durante "Saving…".
5. **Pegar como texto plano.** En `useNoteEditor.ts`, con `editorProps.handlePaste`.
6. **Render del mosaico.** `noteMarkdown.ts` y `NoteContent.tsx`, con `useMemo` por contenido. `NoteItem.tsx` lo usa en lugar del `<p>`. Estilos y recorte a 10 líneas.
7. **Búsqueda.** `markdownToPlainText` con `WeakMap` en `filterNotes`.
8. **Documentación.** `CLAUDE.md` y el comentario de `src/types/notes.ts`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] Las dependencias nuevas de `package.json` son solo las seis de Tiptap y `marked`.
- [ ] El panel de la nota mide 760px de ancho en una tarjeta de más de 776px.
- [ ] La barra muestra los 12 botones en tres grupos, y sigue visible al hacer scroll en una nota larga.
- [ ] Seleccionar texto y hacer clic en Bold lo pone en negrita, sin perder la selección. El botón queda con `.is-active`.
- [ ] `Ctrl+B`, `Ctrl+I` y `Ctrl+U` aplican su formato.
- [ ] Escribir `- ` al inicio de una línea crea una lista, y `Tab` dentro de ella crea un segundo nivel.
- [ ] Cada botón de bloque y de lista crea su formato, y el botón de limpiar lo quita.
- [ ] Una nota con cada formato, guardada y reabierta, se ve igual en el editor.
- [ ] Tras guardar, la propiedad `content` en Notion contiene Markdown (`**negrita**`, `- [ ] ítem`, `<u>…</u>`).
- [ ] Una nota con más de 2000 caracteres y formato se guarda y se lee completa.
- [ ] Abrir una nota existente y cerrarla sin editar no hace ninguna llamada a `/api/notes/update`.
- [ ] Editar una nota y deshacer con `Ctrl+Z` hasta el estado inicial no hace ninguna llamada al cerrar.
- [ ] Abrir `+` y cerrar sin escribir nada no crea ninguna página.
- [ ] Con Notion caído, cerrar con cambios deja el panel abierto con "Couldn't save", Retry y Discard, y el texto intacto en el editor.
- [ ] Pegar una lista copiada de una página web la inserta como líneas de texto, sin viñetas, colores ni fuentes.
- [ ] Una nota antigua con líneas `- ítem` se ve como lista en el mosaico y en el editor.
- [ ] Una nota antigua con saltos de línea simples mantiene sus saltos en el mosaico y en el editor.
- [ ] El mosaico muestra negrita, títulos, listas y casillas, y clic en una casilla abre el panel sin cambiar la nota.
- [ ] Una nota larga se recorta a la altura de 10 líneas de texto normal.
- [ ] Una nota con `<script>alert(1)</script>` en `content` lo muestra como texto y no ejecuta nada.
- [ ] Buscar "pan" encuentra una nota con `*pan*`, y buscar "**" no encuentra una nota por su negrita.
- [ ] Una nota con una URL en Markdown la conserva en `content` al editar otra parte y guardar.

## Decisiones tomadas y descartadas

- **Sí: Markdown en `content`.** Misma propiedad, sin migrar y sin llamadas extra. Elección del usuario.
- **No: anotaciones de rich text de Notion + prefijos.** Cada tramo con formato es un segmento: máximo 100 por propiedad, y desde 25 se pide una llamada extra por nota. Listas y títulos seguirían siendo texto.
- **No: bloques del cuerpo de la página.** Una llamada por nota al cargar el board y migración de las notas.
- **Sí: Tiptap, aunque suma dependencias.** Es headless, así que la barra se estiliza en Liquid Glass, y trae listas, atajos y deshacer resueltos. Elección del usuario.
- **No: Quill.** Se parece a la imagen, pero trae su propio CSS y `@tiptap/markdown` no aplica.
- **No: `contentEditable` a mano.** `execCommand` está obsoleto y pegar, anidar y deshacer son frágiles.
- **No: textarea con barra de Markdown.** El usuario quiere ver el formato mientras escribe.
- **Sí: los cuatro grupos de formato, incluida checklist.** Elección del usuario. La checklist no estaba en la imagen.
- **No: alineación.** Markdown no la guarda.
- **Sí: mosaico con formato en solo lectura.** Elección del usuario.
- **No: marcar casillas desde el mosaico.** Fuera por esa misma elección. Es un candidato natural para un spec futuro.
- **Sí: renderizar el mosaico desde tokens de `marked`.** Un `Editor` de Tiptap por tarjeta es demasiado con hasta 1000 notas. Sin `dangerouslySetInnerHTML` no hace falta DOMPurify.
- **Sí: `marked` como dependencia directa en la línea de `@tiptap/markdown`.** Mismo parser en editor y mosaico, una sola copia.
- **Sí: panel de 760px con hasta 22 líneas.** Elección del usuario.
- **Sí: seguir guardando al cerrar.** Decisión del SPEC 17, confirmada. Guardar mientras se escribe suma llamadas y estados, y crearía notas nuevas a medias.
- **Sí: medir cambios contra el `baseline` generado por el editor.** Comparar con el `content` crudo reescribiría una nota solo por abrirla, si el Markdown normalizado difiere.
- **Sí: notas viejas interpretadas como Markdown, sin marca.** Elección del usuario. Una marca también se vería en Notion.
- **Sí: pegar siempre como texto plano.** Elección del usuario: más predecible, aunque una lista copiada llega como líneas sueltas.
- **Sí: registrar `Link` sin botón.** Sin la extensión, una URL en Markdown se perdería al guardar.
- **No: cargar el editor con `React.lazy`.** El bundle se sirve en local, y evita un estado de carga en el panel.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| `@tiptap/markdown` es "early release" y puede perder algo en la ida y vuelta | Paso 2 del plan, antes de construir encima. Versiones fijadas en el lockfile. Abrir sin editar nunca reescribe. |
| Un `*` o `#` usado sin intención en una nota vieja se ve con formato | Aceptado por el usuario. El texto sigue intacto en Notion hasta que se edite la nota. |
| Texto pegado con símbolos (`- a`) puede verse con formato al reabrir, si el serializador no los escapa | Comprobado en el paso 2: pasa con `- a`, `# a` y `1. a`. Aceptado y anotado en "Resultado de la ida y vuelta". |
| Una nota con tablas o imágenes en Markdown puede perder ese contenido al editarla | Aceptado: hoy `content` es texto plano y esas notas son improbables. Sin editar no se toca. |
| Parsear hasta 1000 notas en cada tecla de búsqueda es lento | `WeakMap` por nota en `markdownToPlainText`. |
| El bundle crece por Tiptap | Aceptado: la app se sirve en local. Se verifica el tamaño en `npm run build`. |
| Notion muestra `<u>`, `**`, `&nbsp;` y los escapes (`\*`, `&amp;`) crudos | Aceptado por el usuario al elegir Markdown. Los escapes se detectaron en el paso 2. |

## Lo que **no** está en este spec

- Formato en el título.
- Marcar casillas desde el mosaico.
- Botón de link, links clicables, imágenes y tablas.
- Alineación de texto.
- Guardar mientras se escribe.
- Pegar conservando formato.
- Formato real en Notion.
- Modo fuente de Markdown.
- Cambios en el servidor.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
