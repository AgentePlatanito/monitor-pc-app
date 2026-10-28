# 16 — Formularios de tareas pulidos y Repeat como en Google Tasks

**Estado:** Hecho
**Depende de:** SPEC 15
**Fecha:** 2026-10-28

**Objetivo:** Pulir los paneles de crear y editar tareas y sumarles la opción **Repeat** con las mismas opciones que Google Tasks (sin hora), guardando la regla en una línea de las notas y creando la siguiente ocurrencia al completar la tarea desde el dashboard.

## Por qué existe este spec

- El usuario quiere que crear y editar tareas tenga las opciones de Google Tasks. Falta sobre todo **Repeat**.
- La API oficial de Google Tasks **no expone la recurrencia**: no hay un campo para eso. Las tareas repetitivas creadas en la app de Google llegan como tareas sueltas. Por eso Repeat se emula en el dashboard:
  - La regla se guarda en la última línea de `notes`, así viaja con la tarea en Google.
  - El servidor crea la siguiente ocurrencia cuando la tarea se completa desde el dashboard.
- El panel de crear (`TaskCreatePanel.tsx`, `TaskDueField.tsx`, `usePanelDismiss.ts`) ya existe en el árbol de trabajo, sin commitear, como extensión del SPEC 15. Este spec parte de ese estado.

## Alcance

**Incluido:**

- **Repeat en los dos paneles (crear y editar):**
  - Bloque "Repeat" debajo de "Date". Solo en tareas de primer nivel: en una subtarea el bloque no aparece.
  - Chips de preset, con textos que salen de la fecha de la tarea:
    - `Doesn't repeat`
    - `Daily`
    - `Weekly on Thu`
    - `Monthly on day 28`
    - `Yearly on Oct 28`
    - `Custom…`
  - `Custom…` despliega un sub-formulario dentro del mismo panel, no un modal aparte:
    - "Every [N] [day | week | month | year]". `N` es un `<input type="number">` de 1 a 999.
    - Si es semanal: 7 toggles `M T W T F S S`, al menos uno activo. Al abrir, viene activo el día de la fecha.
    - Si es mensual: un `<select>` con "On day 28" y "On the fourth Wednesday". Si el día cae en la última semana del mes, la segunda opción dice "On the last Wednesday".
    - "Ends": radios `Never`, `On [date]` (input nativo `type="date"`) y `After [N] occurrences` (de 1 a 999).
  - Arriba del bloque se ve un resumen de la regla, por ejemplo "Every 2 weeks on Mon, Thu, until Dec 31" o "Daily, 5 times".
  - Si una regla existente no coincide con ningún preset, el panel abre con `Custom…` desplegado.
  - **Repeat exige una fecha.** Si se elige un Repeat y la tarea no tiene fecha, la fecha pasa a Today. "Clear" en la fecha quita también el Repeat.
  - La fecha de la tarea es el inicio de la regla. Cambiar la fecha no reescribe una regla ya elegida.
- **Dónde se guarda la regla (línea oculta en las notas):**
  - Es la última línea de `notes` en Google, con un texto legible y la regla en formato RRULE:
    `↻ Repeat: Every 2 weeks on Mon, Thu (RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH)`
  - El servidor es el único que lee y escribe esa línea (`server/taskRepeat.ts`). El cliente recibe `notes` sin la línea y `repeat` como objeto.
  - En la app de Google la línea se ve como texto. En el dashboard nunca aparece en el textarea de notas.
  - Si la línea está rota (por ejemplo, alguien la editó en el celular), se trata como texto normal de las notas, y la tarea queda sin Repeat.
- **Siguiente ocurrencia (servidor, en `/update` con `completed: true`):**
  - Solo cuando la tarea es de primer nivel y tiene `repeat`.
  - Orden de las operaciones:
    1. Completar la tarea y sus subtareas pendientes, con la cascada del SPEC 15.
    2. Crear la siguiente ocurrencia en la misma lista, justo después de la original (`previous` = id de la original). Lleva el mismo título, las mismas notas, la regla actualizada y `due` = la próxima fecha.
    3. Copiar **todas** las subtareas de la original (título y notas, sin fecha), pendientes y en el mismo orden.
    4. Quitar la línea de Repeat de la tarea completada. Así, si se descompleta y se vuelve a completar, no se crea un duplicado: la regla "se mudó" a la nueva ocurrencia.
  - **Próxima fecha:** la primera fecha de la regla posterior al `due` de la original que además sea ≥ hoy. Las ocurrencias atrasadas se saltan.
  - **Mensual por día:** si el día no existe en un mes (por ejemplo el 31), se usa el último día de ese mes.
  - **Fin de la regla:**
    - `On date`: si la próxima fecha supera la fecha de fin, no se crea ocurrencia.
    - `After N`: `count` son las ocurrencias que quedan, contando la actual. Con `count` = 1 no se crea ocurrencia. Si no, la nueva lleva `count − 1`.
    - Cuando la regla terminó, la tarea completada conserva su línea de Repeat.
  - Completar una tarea repetitiva desde la app de Google **no** crea la siguiente ocurrencia.
  - Cada ocurrencia es una tarea independiente. Editarla cambia solo esa tarea. La siguiente ocurrencia copia lo que la tarea tenga en el momento de completarla.
- **Fila de tarea (`TaskItem`):** un ícono `Repeat` de Phosphor junto al chip de fecha cuando la tarea tiene `repeat`, con `title` igual al resumen de la regla.
- **Pulido de los formularios (se mantiene la estructura actual de bloques):**
  - Un bloque genérico `.task-edit-field` (etiqueta + contenido) para Date, Repeat, List y Subtasks. Hoy List reusa `.task-edit-due`, y eso se reemplaza.
  - La etiqueta de Date dice "Date" y, a la derecha, el valor: "Mon, Nov 3" o "No date".
  - El chip "Pick date" queda activo y muestra la fecha elegida cuando no es Today ni Tomorrow.
  - El textarea de notas crece con el contenido, de 3 a 10 filas, y después hace scroll.
  - Anillo de foco con `:focus-visible` en chips, botones, toggles, select e inputs del panel, con el color `--gpu-color`.
  - El ancho del panel pasa de 400px a `min(440px, calc(100% - 16px))` para que entre el sub-formulario Custom.
  - Crear y editar usan el mismo componente de Repeat (`TaskRepeatField.tsx`) y el mismo de fecha (`TaskDueField.tsx`).
- **API (cambios al SPEC 15):**
  - `TaskDto` suma `repeat: RepeatRule | null`. `notes` llega sin la línea de Repeat.
  - `POST /create` acepta `repeat?: RepeatRule`. Con `parentId` y `repeat` a la vez responde `400`.
  - `POST /update` acepta `repeat?: RepeatRule | null` (`null` quita la regla). En una subtarea, `repeat` responde `400`.
  - Si `/update` trae `notes` o `repeat`, el servidor hace un `GET` de la tarea para combinar las notas con la regla antes del `patch`.
  - Validación en `server/tasksRoutes.ts`:
    - `freq` dentro del enum.
    - `interval` y `count` enteros entre 1 y 999.
    - `byWeekday` no vacío si es semanal, con valores de 0 a 6.
    - `end.date` en formato `YYYY-MM-DD`.
    - Cualquier otro caso responde `400`.
  - Si la siguiente ocurrencia falla, la respuesta es `502` y el cliente muestra el aviso "Couldn't create the next occurrence". La tarea ya quedó completada.
- **Documentación:** el párrafo "Tasks card" de `CLAUDE.md` describe Repeat, la línea en las notas y la generación al completar.

**No incluido (fuera de este spec):**

- Hora en la fecha o en el Repeat (la API de Tasks no guarda hora).
- Reconocer las tareas repetitivas creadas en la app de Google Tasks (la API no las marca).
- Generar la siguiente ocurrencia cuando la tarea se completa desde la app de Google, o al cargar el board.
- Editar "esta ocurrencia / todas": no hay serie, cada ocurrencia es independiente.
- Repeat en subtareas.
- Mini calendario propio: se mantiene el `<input type="date">` nativo.
- Cambios al panel de editar fuera de Repeat y el pulido:
  - Cambiar de lista.
  - Completar desde el panel.
  - Borrar subtareas en el panel.
  - Atajo Ctrl+Enter.
  - Decisión explícita del usuario.
- Rediseño con filas de ícono al estilo de Google (el usuario eligió mantener la estructura y pulirla).
- Starred / destacadas (la API no lo expone).
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

```ts
// src/types/tasks.ts — CAMBIA (y su copia en server/googleTasksApi.ts)
export type RepeatFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RepeatRule {
  freq: RepeatFreq;
  interval: number;             // 1–999: "every N"
  byWeekday: number[];          // solo weekly: 0 = Sun … 6 = Sat, ordenados, ≥ 1
  monthlyBy: 'day' | 'weekday'; // solo monthly: "on day 28" / "on the fourth Wednesday"
  end:
    | { type: 'never' }
    | { type: 'on'; date: string }    // 'YYYY-MM-DD', inclusive
    | { type: 'after'; count: number }; // ocurrencias que quedan, contando la actual
}

export interface Task {
  // … campos del SPEC 15 …
  notes: string;              // sin la línea de Repeat
  repeat: RepeatRule | null;  // NUEVO; null también en subtareas
}

export interface NewTask {
  title: string;
  notes?: string;
  due?: string | null;
  repeat?: RepeatRule;        // NUEVO; exige due
  subtasks?: string[];
}

export interface TaskChanges {
  title?: string;
  notes?: string;
  due?: string | null;
  repeat?: RepeatRule | null; // NUEVO; null quita la regla
  completed?: boolean;
}
```

Formato de la línea en `notes` (siempre la última línea, separada del resto por un salto de línea):

```text
↻ Repeat: <resumen legible> (RRULE:FREQ=<DAILY|WEEKLY|MONTHLY|YEARLY>;INTERVAL=<n>[;BYDAY=MO,TH][;BYSETPOS=<1-4|-1>][;UNTIL=<YYYYMMDD>][;COUNT=<n>])
```

- `BYDAY` en semanal = `byWeekday`. En mensual `weekday`, `BYDAY` es el día de la semana de la fecha y `BYSETPOS` su orden en el mes (`-1` = el último).
- Mensual `day` y anual no llevan `BYDAY`: el día sale de la fecha de la tarea.
- Al leer, solo se interpreta el bloque `RRULE:` entre paréntesis. El resumen se regenera en cada escritura.

```ts
// server/taskRepeat.ts — NUEVO (funciones puras)
export function splitNotes(rawNotes: string): { notes: string; repeat: RepeatRule | null };
export function joinNotes(notes: string, repeat: RepeatRule | null, due: string): string; // due: el resumen y BYDAY/BYSETPOS salen de la fecha
export function nextOccurrence(rule: RepeatRule, due: string, today: string): { due: string; rule: RepeatRule } | null; // null = la regla terminó
export function describeRepeat(rule: RepeatRule, due: string): string; // 'Every 2 weeks on Mon, Thu, until Dec 31'

// src/services/taskRepeat.ts — NUEVO (funciones puras, cliente)
export function describeRepeat(rule: RepeatRule, due: string): string; // mismo texto que el servidor
export function repeatPresets(due: string): { label: string; rule: RepeatRule }[]; // Daily / Weekly on Thu / Monthly on day 28 / Yearly on Oct 28
export function matchPreset(rule: RepeatRule, due: string): number | null; // índice del preset, null = Custom
```

Archivos:

- `server/taskRepeat.ts` — NUEVO.
- `server/googleTasksApi.ts` — CAMBIA: `repeat` en el DTO (`splitNotes`), `joinNotes` en create y update, y la siguiente ocurrencia en `updateTask`.
- `server/tasksRoutes.ts` — CAMBIA: validación de `repeat` y los `400` de subtareas.
- `src/types/tasks.ts`, `src/services/tasksApi.ts`, `src/hooks/useGoogleTasks.ts` — CAMBIAN: `repeat` en los tipos y los bodies.
- `src/services/taskRepeat.ts` — NUEVO.
- `src/components/TaskRepeatField.tsx` — NUEVO: presets, sub-formulario Custom y resumen.
- `src/components/TaskCreatePanel.tsx`, `TaskEditPanel.tsx`, `TaskDueField.tsx`, `TaskItem.tsx` — CAMBIAN.
- `src/App.css` — CAMBIA. Clases nuevas: `.task-edit-field`, `.task-edit-field-value`, `.task-repeat-custom`, `.task-repeat-weekdays`, `.task-repeat-weekday`, `.task-repeat-ends`, `.task-repeat-summary`, `.task-edit-number`, `.task-edit-select` y `.task-item-repeat`.
- `CLAUDE.md` — CAMBIA.

## Plan de implementación

1. **Regla de repetición en el servidor.**
   - `server/taskRepeat.ts` con `splitNotes`, `joinNotes`, `describeRepeat` y `nextOccurrence`.
   - Prueba manual con `npx tsx` sobre casos fijos:
     - Semanal Mon/Thu desde un jueves → el lunes siguiente.
     - Mensual día 31 desde el 31 de enero → 28 o 29 de febrero.
     - Una fecha atrasada salta a ≥ hoy.
     - `count` 1 → `null`.
     - `UNTIL` superado → `null`.
     - Una línea rota queda como notas.
2. **DTO y escritura.**
   - `toTaskDto` separa la línea con `splitNotes`.
   - `/create` y `/update` aceptan `repeat` (validado en `tasksRoutes.ts`) y escriben las notas con `joinNotes`.
   - `/update` con `notes` o `repeat` hace antes un `GET` de la tarea.
   - Prueba con `curl`: crear con `repeat` y ver la línea en la app de Google. Editar solo `notes` conserva la línea.
3. **Siguiente ocurrencia.**
   - En `updateTask`, después de la cascada: crear la sucesora (`previous` = original), copiar las subtareas y quitar la línea de la original.
   - Error → `502`.
   - Prueba con `curl`: completar una tarea semanal con 2 subtareas crea la sucesora con la fecha y las 2 subtareas pendientes. Descompletar y volver a completar la original no crea otra.
4. **Tipos y servicio del cliente.**
   - `repeat` en `Task`, `NewTask` y `TaskChanges`, en `tasksApi.ts` y en `useGoogleTasks.ts`.
   - El aviso "Couldn't create the next occurrence" para el `502` de completar.
   - Prueba: `npm run build` pasa.
5. **`src/services/taskRepeat.ts` y `TaskRepeatField.tsx`.**
   - Presets, `matchPreset`, el sub-formulario Custom y el resumen.
   - La regla "Repeat exige fecha": el componente pide a su padre poner Today.
6. **Integración en los paneles.**
   - `TaskCreatePanel` y `TaskEditPanel` muestran el bloque Repeat solo en tareas de primer nivel.
   - En editar, Save manda `repeat` solo si cambió.
   - "Clear" en la fecha quita el Repeat.
7. **Pulido.**
   - `.task-edit-field` en Date, Repeat, List y Subtasks.
   - El valor de la fecha en la etiqueta y el chip "Pick date" activo con la fecha.
   - Textarea que crece de 3 a 10 filas, `:focus-visible` y el ancho de 440px.
8. **Fila.** Ícono `Repeat` en `TaskItem` con el resumen como `title`.
9. **Documentación.** Párrafo "Tasks card" de `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] Los paneles de crear y editar de una tarea de primer nivel muestran el bloque Repeat debajo de Date. En el panel de una subtarea no aparece.
- [ ] Con fecha jueves 2026-10-29, los presets dicen `Daily`, `Weekly on Thu`, `Monthly on day 29` y `Yearly on Oct 29`.
- [ ] Elegir `Weekly on Thu` en una tarea sin fecha pone la fecha en Today.
- [ ] "Clear" en la fecha deja el Repeat en `Doesn't repeat`.
- [ ] `Custom…` permite "Every 2 weeks" con Mon y Thu, y el resumen dice "Every 2 weeks on Mon, Thu".
- [ ] En Custom semanal no se puede desactivar el último día activo.
- [ ] Mensual en una fecha del último jueves del mes ofrece "On the last Thursday".
- [ ] Crear una tarea con Repeat deja en Google Tasks la última línea `↻ Repeat: … (RRULE:…)` en las notas.
- [ ] En el dashboard, el textarea de notas de esa tarea no muestra esa línea.
- [ ] Editar solo las notas de una tarea repetitiva conserva su línea de Repeat en Google.
- [ ] Una regla que no es un preset abre el panel con `Custom…` desplegado y los valores guardados.
- [ ] La fila de una tarea repetitiva muestra el ícono `Repeat`, y su `title` es el resumen.
- [ ] Completar desde el dashboard una tarea "Weekly on Thu" con fecha de hoy (jueves) crea una tarea pendiente en la misma lista con la fecha del jueves siguiente, justo debajo de la original.
- [ ] Esa nueva ocurrencia lleva las mismas notas y la regla.
- [ ] La tarea completada queda sin la línea de Repeat en Google.
- [ ] Una tarea repetitiva con 2 subtareas (1 completada) genera una ocurrencia con las 2 subtareas, ambas pendientes.
- [ ] Completar una tarea "Daily" vencida hace 3 días genera la ocurrencia con fecha de hoy.
- [ ] Una tarea con "After 1 occurrences" no genera ocurrencia al completarse.
- [ ] Una con "After 3" genera una que, al abrirla, muestra "After 2".
- [ ] Una tarea con "Ends on" igual a su fecha no genera ocurrencia al completarse.
- [ ] Mensual "on day 31" completada el 2026-01-31 genera la ocurrencia del 2026-02-28.
- [ ] Descompletar y volver a completar la tarea original no crea una segunda ocurrencia.
- [ ] Si se rompe a mano la línea en Google (por ejemplo, se borra el `)` final), la tarea se ve sin Repeat y la línea aparece en sus notas.
- [ ] `curl` a `/api/tasks/create` con `parentId` y `repeat` da `400`.
- [ ] `curl` a `/api/tasks/update` con `interval: 0` da `400`.
- [ ] La etiqueta de Date muestra la fecha elegida o "No date".
- [ ] "Pick date" queda activo cuando la fecha no es Today ni Tomorrow.
- [ ] El textarea de notas crece hasta 10 filas y después hace scroll.
- [ ] Navegar el panel con Tab muestra un anillo de foco visible en cada chip, botón e input.

## Decisiones tomadas y descartadas

- **Sí: emular Repeat en el dashboard.** La API de Google Tasks no tiene un campo de recurrencia. Es la única forma de tener Repeat.
- **Sí: la regla va en una línea al final de las notas.** Decisión explícita del usuario. Viaja con la tarea, sobrevive a mover de lista y a reinicios, y no necesita estado local.
- **No: archivo local `.tasks-repeat.json`.** Deja las notas limpias, pero la regla se pierde si se borra el archivo o la tarea se recrea.
- **Sí: la línea combina texto legible y RRULE.** El texto se lee bien en el celular. El RRULE (subconjunto de RFC 5545) es lo único que se interpreta, así el resumen se puede cambiar sin romper las reglas guardadas.
- **Sí: el servidor es dueño del formato.** El cliente nunca ve la línea: recibe `notes` limpio y `repeat`. Esto exige un `GET` extra al editar las notas o la regla, y es aceptable.
- **Sí: `describeRepeat` duplicado en el servidor y el cliente.** El servidor no importa de `src/` (ya pasa lo mismo con los DTO). El formulario necesita el resumen en vivo mientras se edita.
- **Sí: la siguiente ocurrencia se crea al completar desde el dashboard.** Decisión explícita del usuario. Se descartó detectarlo al cargar el board: cubriría el celular, pero con riesgo de duplicados.
- **Sí: la regla "se muda" a la nueva ocurrencia.** Quitar la línea de la completada evita duplicados si se descompleta y se vuelve a completar.
- **Sí: opciones iguales a las de Google, sin hora.** Decisión explícita del usuario. La API no guarda hora.
- **Sí: cada ocurrencia es independiente.** Decisión explícita del usuario. Es como funciona Google Tasks, y no hay una serie para editar "todas".
- **Sí: copiar todas las subtareas, pendientes.** Decisión explícita del usuario. Sirve para checklists que se repiten. Se copian sin fecha.
- **Sí: Repeat solo en tareas de primer nivel.** Decisión explícita del usuario, igual que en Google.
- **Sí: Repeat sin fecha pone Today.** Decisión explícita del usuario. La fecha es el inicio de la regla. "Clear" quita las dos.
- **Sí: la próxima fecha salta las ocurrencias atrasadas (≥ hoy).** Completar una diaria atrasada 3 semanas no debe dejar 21 pendientes.
- **Sí: mensual en el día 31 cae en el último día del mes.** Para una tarea es más útil que saltar el mes (que es lo que hace RFC 5545).
- **Sí: "After N" guarda las ocurrencias que quedan.** No hace falta rastrear la serie. Cada ocurrencia descuenta 1.
- **Sí: la sucesora va justo después de la original.** Visualmente toma su lugar en la columna, en vez de saltar arriba de todo.
- **Sí: mantener la estructura actual y pulirla.** Decisión explícita del usuario. Se descartó el rediseño con filas de ícono al estilo de Google.
- **Sí: mantener el `<input type="date">` nativo.** Decisión explícita del usuario. Se descartó un mini calendario propio.
- **No: más opciones en el panel de editar** (cambiar de lista, completar, borrar subtareas, Ctrl+Enter). Decisión explícita del usuario.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Alguien edita la línea de Repeat desde el celular y la rompe. | Si no se puede interpretar, se trata como notas y la tarea queda sin Repeat. No se pierde texto. |
| La sucesora se crea, pero falla la copia de subtareas o quitar la línea de la original. | `502` + aviso "Couldn't create the next occurrence". El board se recarga y el usuario ve el estado real. Volver a completar puede duplicar, y se corrige a mano. |
| Las notas superan el límite de Google con la línea agregada. | La línea mide menos de 150 caracteres. Si Google rechaza el `patch`, se ve el aviso de error del SPEC 15. |
| El usuario completa la tarea en la app de Google y espera la próxima. | Está documentado en `CLAUDE.md` y en "No incluido". La tarea completada conserva la línea, así se puede recrear a mano. |
| El panel de crear todavía no está commiteado. | Este spec parte del árbol de trabajo actual. Hay que commitearlo antes de `/spec-impl`. |

## Lo que **no** está en este spec

- Hora en la fecha o en el Repeat.
- Reconocer las repetitivas creadas en la app de Google, o generar ocurrencias cuando se completan allí.
- Editar "esta / todas las ocurrencias".
- Repeat en subtareas.
- Mini calendario propio.
- Cambiar de lista, completar, borrar subtareas o Ctrl+Enter desde el panel de editar.
- Rediseño con filas de ícono.
- Starred.
- Tests automatizados.

Cada uno de esos, si llega, va en su propio spec.
