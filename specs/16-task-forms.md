# 16 — Formularios de tareas pulidos

**Estado:** Implementado
**Depende de:** SPEC 15
**Fecha:** 2026-10-28

**Objetivo:** Pulir los paneles de crear y editar tareas: bloques comunes, fecha más clara, notas que crecen y foco visible.

## Por qué existe este spec

- El usuario quiere que crear y editar tareas se vea y se use mejor.
- El panel de crear (`TaskCreatePanel.tsx`, `TaskDueField.tsx`, `usePanelDismiss.ts`) nació como extensión del SPEC 15. Este spec parte de ese estado.

## Alcance

**Incluido:**

- **Pulido de los formularios (se mantiene la estructura actual de bloques):**
  - Un bloque genérico `.task-edit-field` (etiqueta + contenido) para Date, List y Subtasks. Hoy List reusa `.task-edit-due`, y eso se reemplaza.
  - La etiqueta de Date dice "Date" y, a la derecha, el valor: "Mon, Nov 3" o "No date".
  - El chip "Pick date" queda activo y muestra la fecha elegida cuando no es Today ni Tomorrow.
  - El textarea de notas crece con el contenido, de 3 a 10 filas, y después hace scroll.
  - Anillo de foco con `:focus-visible` en chips, botones e inputs del panel, con el color `--gpu-color`.
  - Crear y editar usan el mismo componente de fecha (`TaskDueField.tsx`).
- **Documentación:** el párrafo "Tasks card" de `CLAUDE.md` describe los paneles.

**No incluido (fuera de este spec):**

- Repeat / recurrencia (ver decisiones).
- Hora en la fecha (la API de Tasks no guarda hora).
- Mini calendario propio: se mantiene el `<input type="date">` nativo.
- Cambios al panel de editar fuera del pulido:
  - Cambiar de lista.
  - Completar desde el panel.
  - Borrar subtareas en el panel.
  - Atajo Ctrl+Enter.
  - Decisión explícita del usuario.
- Rediseño con filas de ícono al estilo de Google (el usuario eligió mantener la estructura y pulirla).
- Starred / destacadas (la API no lo expone).
- Tests automatizados (el proyecto no tiene test runner).

## Archivos

- `src/components/TaskCreatePanel.tsx`, `TaskEditPanel.tsx`, `TaskDueField.tsx` — CAMBIAN.
- `src/services/taskDates.ts` — CAMBIA: `dueDateLabel` (siempre la fecha).
- `src/App.css` — CAMBIA. Clases nuevas: `.task-edit-field` y `.task-edit-field-value`.
- `CLAUDE.md` — CAMBIA.

## Plan de implementación

1. **Pulido.**
   - `.task-edit-field` en Date, List y Subtasks.
   - El valor de la fecha en la etiqueta y el chip "Pick date" activo con la fecha.
   - Textarea que crece de 3 a 10 filas y `:focus-visible`.
2. **Documentación.** Párrafo "Tasks card" de `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] La etiqueta de Date muestra la fecha elegida o "No date".
- [ ] "Pick date" queda activo cuando la fecha no es Today ni Tomorrow.
- [ ] El textarea de notas crece hasta 10 filas y después hace scroll.
- [ ] Navegar el panel con Tab muestra un anillo de foco visible en cada chip, botón e input.

## Decisiones tomadas y descartadas

- **No: Repeat / recurrencia.** Se implementó emulado (regla en la última línea de las notas y siguiente ocurrencia al completar) y se retiró: el usuario no lo va a usar. Una línea `↻ Repeat: …` que haya quedado en Google se ve como texto normal de las notas.
- **Sí: mantener la estructura actual y pulirla.** Decisión explícita del usuario. Se descartó el rediseño con filas de ícono al estilo de Google.
- **Sí: mantener el `<input type="date">` nativo.** Decisión explícita del usuario. Se descartó un mini calendario propio.
- **No: más opciones en el panel de editar** (cambiar de lista, completar, borrar subtareas, Ctrl+Enter). Decisión explícita del usuario.

## Lo que **no** está en este spec

- Repeat / recurrencia.
- Hora en la fecha.
- Mini calendario propio.
- Cambiar de lista, completar, borrar subtareas o Ctrl+Enter desde el panel de editar.
- Rediseño con filas de ícono.
- Starred.
- Tests automatizados.

Cada uno de esos, si llega, va en su propio spec.
