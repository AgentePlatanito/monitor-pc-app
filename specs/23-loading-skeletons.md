# 23 — Skeletons de carga en Calendar, Tasks, Notes y Camera

**Estado:** Implementado
**Depende de:** SPEC 08, SPEC 14, SPEC 15, SPEC 17
**Fecha:** 2026-11-15

**Objetivo:** Reemplazar los textos de carga de Calendar, Tasks, Notes y Camera por skeletons animados que imitan el layout de cada tarjeta.

## Por qué existe este spec

Hoy cada tarjeta muestra un texto centrado mientras carga (`Loading…`, `Loading notes…`, `Connecting…`) y al llegar los datos el contenido aparece de golpe con otra forma. System ya usa un skeleton (`.skeleton-card` con el shimmer `skeleton-pulse`, en `App.tsx`). Este spec lleva ese mismo lenguaje a las otras cuatro tarjetas que cargan datos, con skeletons que anticipan la forma del contenido. Solo cambia lo que se ve durante la carga: hooks, rutas y estados siguen igual.

## Alcance

**Incluido:**

- **Cuándo se ve el skeleton (y cuándo no):**

  | Tarjeta | Se ve el skeleton | Sigue como hoy |
  | --- | --- | --- |
  | Calendar | `status === 'loading'` sin `loadError`; `ready` con `isWeekLoading` (semana nueva sin caché) | `loading` con `loadError` ("Couldn't load events"), `not-configured`, `local-only`, `signed-out`, semanas en caché (al instante) |
  | Tasks | `status === 'loading'` | `ready` + `loadError` ("Couldn't load tasks" + Retry), `not-configured`, `local-only`, `signed-out`, `needs-scope`, refresh con datos |
  | Notes | `status === 'loading'` | `ready` + `loadError` ("Couldn't load notes" + Retry), `not-configured`, `local-only`, `schema`, refresh con datos |
  | Camera | `status === 'connecting'` | `offline` ("Camera offline — retrying…" con `CameraSlash`), `live` |

- **Aparición inmediata:** el skeleton se muestra desde el primer render en el estado de carga, sin retardo ni tiempo mínimo.
- **Animación:** el mismo shimmer de `.skeleton-card` (degradado blanco 0.06 → 0.14 → 0.06, `background-size: 200% 100%`, `skeleton-pulse` 1.6 s). Con `prefers-reduced-motion: reduce` los bloques quedan estáticos (también `.skeleton-card` de System).
- **Forma por tarjeta (cantidades fijas, no dependen de datos):**
  - **Calendar — header:** título real (fecha), y a la derecha placeholders con la forma de los controles de `ready`: 2 círculos (refresh, sign out), la píldora `‹ Today ›` y la píldora Day/Week. Solo en la carga inicial: durante `isWeekLoading` el header ya es el real.
  - **Calendar — Day:** franja all-day con un chip, filas horarias de 60px con su etiqueta de hora real en el gutter (se reutiliza el scroll inicial: hora actual − 1 o 07:00) y 3 bloques de evento a horas fijas relativas al scroll inicial, de distinta altura.
  - **Calendar — Week:** encabezado de 7 días real (Mon…Sun con su fecha), fila all-day vacía, gutter de horas real y bloques de evento repartidos en varias columnas. Se ve en el modo activo: la carga inicial siempre es Day (el modo arranca en Day).
  - **Tasks — header:** título real, y 2 círculos placeholder (refresh, sign out).
  - **Tasks — cuerpo:** 3 columnas (lado a lado desde 640px, apiladas debajo, como `.tasks-columns`), cada una con una barra de título y 4 filas: círculo + barra de largo variable (y una segunda barra corta en 1 de cada 2 filas, imitando la línea de notas).
  - **Notes — header:** título real, y placeholders de búsqueda (píldora) + 3 círculos (refresh, Archived, `+`).
  - **Notes — cuerpo:** fila de 4 chips de filtro y un mosaico de 8 tarjetas de altura variada (secuencia fija), en columnas de al menos 260px como el mosaico real.
  - **Camera:** el `.video-feed-container` lleva el shimmer en lugar del placeholder con `CameraSlash` + "Connecting…". El badge `CONNECTING`, el OSD con el nombre de la cámara y la barra PTZ (deshabilitada) siguen igual.
- **Accesibilidad:** el contenedor del skeleton lleva `aria-busy="true"` y un texto visualmente oculto ("Loading events…", "Loading tasks…", "Loading notes…", "Connecting to camera…"); los bloques son `aria-hidden`. Los placeholders del header no son botones ni enfocables.
- **Estilos:** una clase base nueva `.skeleton-block` (el shimmer, `border-radius` de la forma) usada por todos los bloques; `.skeleton-card` de System pasa a compartir la misma regla de animación. Se usa el `border-radius` y las alturas de los elementos reales (`.cal-icon-btn`, `.cal-toggle`, filas de tarea, `.note-item`).
- **Documentación:** `CLAUDE.md` (una línea por tarjeta sobre el skeleton de carga).

**Fuera de alcance (para specs futuros):**

- Skeletons en System (ya existe), Home/Clock/Weather, Focus, Keys y el dock de apps.
- Skeleton durante refresh con datos, mutaciones o el panel de edición (siguen spinners, `.is-pending` y el botón `ArrowClockwise` girando).
- Retardo anti-parpadeo o tiempo mínimo de visualización.
- Skeleton para el estado `offline` de Camera.
- Cambios en hooks, rutas del servidor o caché.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

No hay datos nuevos, persistencia ni rutas. Solo componentes de presentación y CSS:

```tsx
// src/components/LoadingSkeletons.tsx
export function SkeletonBlock(props: { className?: string; style?: CSSProperties }): JSX.Element; // <div className="skeleton-block …" aria-hidden />
export function CalendarHeaderSkeleton(): JSX.Element;
export function CalendarDaySkeleton(props: { isToday: boolean; now: Date }): JSX.Element;   // scroll inicial igual que DayView
export function CalendarWeekSkeleton(props: { weekStart: Date; now: Date }): JSX.Element;
export function TasksHeaderSkeleton(): JSX.Element;
export function TasksSkeleton(): JSX.Element;
export function NotesHeaderSkeleton(): JSX.Element;
export function NotesSkeleton(): JSX.Element;
```

Convenciones:

- Las cantidades y largos de los bloques son constantes del archivo (secuencias fijas, sin `Math.random()`), para que el skeleton sea igual en cada render.
- Camera no necesita componente: el skeleton es una clase en el `.video-feed-container` (`is-connecting` → shimmer) y el placeholder solo se renderiza en `offline`.
- El texto visualmente oculto usa una clase utilitaria `.visually-hidden` (nueva en `index.css` si no existe).

## Archivos

- **Nuevos:**
  - `src/components/LoadingSkeletons.tsx`
- **Modificados:**
  - `src/components/CalendarCard.tsx`: `CalendarStateBody` (`loading` sin `loadError`), la rama `!showEvents` y el header en `loading`.
  - `src/components/TasksCard.tsx`: `TasksStateBody` (`loading`) y el header.
  - `src/components/NotesCard.tsx`: `NotesStateBody` (`loading`) y el header.
  - `src/components/CameraCard.tsx`: placeholder solo en `offline`, clase de shimmer en `connecting`.
  - `src/App.css`: `.skeleton-block`, formas por tarjeta, `prefers-reduced-motion`.
  - `src/index.css`: `.visually-hidden` (si no existe).
  - `CLAUDE.md`
- **Sin cambios:** hooks (`useGoogleCalendar`, `useGoogleTasks`, `useNotionNotes`, `useCameraStream`), `server/`, `App.tsx` (salvo que `.skeleton-card` se mueva de lugar en CSS).

## Plan de implementación

1. **Base.** `.skeleton-block` con el shimmer, `prefers-reduced-motion` (aplica también a `.skeleton-card`), `.visually-hidden` y `SkeletonBlock`. Prueba manual: System sigue mostrando su skeleton al arrancar; con reduced motion en Windows queda estático.
2. **Tasks.** `TasksHeaderSkeleton` + `TasksSkeleton` en `loading`. Prueba manual: con el throttling de red de DevTools en "Slow 3G", Tasks muestra 3 columnas skeleton y luego las tareas; debajo de 640px se apilan.
3. **Notes.** `NotesHeaderSkeleton` + `NotesSkeleton` en `loading`. Prueba manual: igual que Tasks; el mosaico skeleton cambia de columnas al redimensionar.
4. **Calendar.** Header skeleton en `loading`, `CalendarDaySkeleton` en la carga inicial y `CalendarDaySkeleton` / `CalendarWeekSkeleton` según el modo cuando `isWeekLoading`. Prueba manual: navegar 3 semanas adelante en Week muestra el skeleton Week con el encabezado de días correcto; volver a una semana vista aparece al instante.
5. **Camera.** Shimmer en `connecting`, placeholder solo en `offline`. Prueba manual: con go2rtc detenido se ve el shimmer y luego "Camera offline — retrying…".
6. **Documentación.** `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no suma dependencias.
- [ ] Ninguna de las 4 tarjetas muestra el texto `Loading…`, `Loading notes…` ni `Connecting…` en ningún estado.
- [ ] Tasks en `loading` muestra 3 columnas skeleton de 4 filas, y en el header 2 círculos placeholder y ningún botón real.
- [ ] Notes en `loading` muestra 4 chips skeleton, un mosaico de 8 tarjetas y en el header una píldora de búsqueda + 3 círculos placeholder.
- [ ] Calendar en la carga inicial muestra el header con la fecha real + placeholders, y el cuerpo Day con filas horarias y bloques de evento skeleton.
- [ ] Calendar en Week, al navegar a una semana sin caché, muestra el skeleton Week con los 7 días reales de esa semana; en Day muestra el skeleton Day.
- [ ] Una semana ya cargada aparece al instante, sin skeleton.
- [ ] Camera en `connecting` muestra el shimmer en el área de video, con el badge `CONNECTING` y el OSD visibles; en `offline` sigue el mensaje "Camera offline — retrying…" con `CameraSlash`.
- [ ] Los estados de error, sin configurar, solo-PC, sign-in, `needs-scope` y `schema` se ven igual que antes.
- [ ] Un refresh con datos (botón o cada 5 min) no muestra skeleton en Tasks, Notes ni Calendar.
- [ ] Al pasar de skeleton a contenido, el header y el cuerpo no cambian de altura total de la tarjeta (sin salto de layout visible).
- [ ] Con `prefers-reduced-motion: reduce` ningún skeleton (incluido System) se anima.
- [ ] Los placeholders no reciben foco con Tab y un lector de pantalla anuncia el texto oculto de carga una vez.
- [ ] Recargar la página varias veces muestra exactamente el mismo skeleton (sin aleatoriedad).

## Decisiones tomadas y descartadas

- **Sí: imitar el layout real de cada tarjeta.** Elección del usuario. Anticipa el contenido y evita saltos al cargar.
- **No: bloques genéricos iguales en todas las tarjetas.** No anticipan la forma del contenido.
- **Sí: reusar el shimmer `skeleton-pulse` de System.** Elección del usuario. Un solo lenguaje de carga en toda la app.
- **No: pulso de opacidad ni bloques estáticos.** Serían un segundo estilo de carga.
- **Sí: en Camera solo `connecting`.** Elección del usuario. `offline` es un error con reintento, y su mensaje explica qué pasa.
- **Sí: skeleton también al navegar a una semana sin caché.** Elección del usuario. Reemplaza el `Loading…` de la rama `!showEvents`.
- **Sí: placeholders de los controles en el header.** Elección del usuario. El header no cambia de forma al cargar.
- **Sí: aparición inmediata, sin retardo ni mínimo.** Elección del usuario. Más simple; un parpadeo corto del shimmer es aceptable.
- **Sí: cantidades fijas, sin aleatoriedad.** El skeleton es idéntico en cada render y no "salta" al re-renderizar.
- **Sí: un solo archivo `LoadingSkeletons.tsx`.** Las formas son pequeñas y comparten `SkeletonBlock`; separarlas por tarjeta no aporta.
- **No: skeleton en refresh con datos.** Taparía datos válidos; el botón girando ya indica la recarga.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| El skeleton y el contenido real tienen alturas distintas y la tarjeta salta | Las formas usan las mismas alturas y paddings que los elementos reales; hay un criterio de aceptación sobre el salto. |
| Muchos bloques animados (Calendar Week, mosaico) cuestan CPU en el PC del monitor | La animación es solo `background-position`, dura lo que la carga y se apaga con reduced motion. |
| Carga muy rápida: el shimmer parpadea un instante | Aceptado por el usuario (sin retardo). Si molesta, el retardo va en otro spec. |
| El skeleton Week y el contenido divergen si cambia el layout de `WeekView` | El skeleton reutiliza las clases de grilla de la vista real (gutter, columnas, encabezado de días). |

## Lo que **no** está en este spec

- Skeletons en System, Home/Clock/Weather, Focus, Keys o el dock de apps.
- Skeleton en refresh, mutaciones o paneles.
- Retardo anti-parpadeo.
- Skeleton para Camera `offline`.
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
