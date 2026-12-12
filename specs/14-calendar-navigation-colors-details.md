# 14 — Calendario: navegación entre días y semanas, 24 colores de calendario y detalle de eventos

**Estado:** Implementado
**Depende de:** SPEC 12, SPEC 13
**Fecha:** 2026-10-16

**Objetivo:** Permitir navegar la `CalendarCard` a cualquier día (Day) o semana (Week) con un título que diga qué fecha se está viendo, sumar los 24 colores de calendario de Google, y agregar detalle de eventos, eventos pasados atenuados y el evento en curso resaltado.

## Por qué existe este spec

- El SPEC 13 dejó fuera "navegar a otros días o semanas". Hoy la card solo muestra hoy (Day) y la semana actual (Week), y el título dice el mes/año de hoy aunque la vista sea otra cosa.
- Los colores de calendario de Google son 24, más hex personalizados. Hoy se aproximan a los 11 de evento, así que varios calendarios terminan con el mismo color y no se distinguen.
- Ver el detalle de un evento (dónde, link de Meet, descripción) también quedó fuera del SPEC 13 y es lo siguiente que se echa en falta con datos reales.

## Alcance

**Incluido:**

- **Navegación (header de la card, solo en estado `ready`):**
  - Botones `‹` y `›` (Phosphor `CaretLeft` / `CaretRight`) y un botón `Today`.
  - En Day, `‹ ›` mueven 1 día. En Week, mueven 7 días la fecha vista, así que al volver a Day se conserva el día de la semana.
  - `Today` vuelve a hoy (y la fecha vuelve a "seguir" a hoy, ver Modelo de datos). Está deshabilitado si la fecha vista ya es hoy.
  - Sin límite de rango hacia atrás ni hacia adelante.
  - Click en el encabezado de un día de Week (`.day-col-header`) → pasa a Day en ese día. El encabezado tiene `cursor: pointer` y hover.
  - El toggle Day/Week sigue igual y no cambia la fecha vista.
- **Título del header (`.cal-title`), en inglés (`en-US`):**
  - Day: `Thursday, October 16`. Si el año no es el actual, se agrega: `Thursday, October 16, 2027`. Si es hoy, se muestra además un badge `Today` (`.cal-today-badge`).
  - Week: `Oct 13 – 19, 2026`. Si cruza de mes, `Sep 29 – Oct 5, 2026`. Si cruza de año, `Dec 29, 2025 – Jan 4, 2026`.
  - Por debajo de 1600px, Day usa el día y el mes cortos: `Thu, Oct 16`.
- **Vuelta automática a hoy:** si la fecha vista no es hoy y pasan 5 minutos sin interacción en la card (`pointerdown`, `keydown` o `wheel` dentro de `.module-calendar`), vuelve a hoy. Mantiene Day/Week y cierra el detalle abierto. Salir de Home ya lo resetea porque la card se desmonta.
- **Scroll de Day al cambiar de día:**
  - Si el día es hoy, el scroll queda en la hora actual − 1, como ahora.
  - Si es otro día, el scroll queda siempre a las 07:00.
  - Se aplica al montar y cada vez que cambia el día mostrado. El tick de cada minuto sigue sin mover el scroll.
  - La línea de hora actual (`.cal-now-line`) solo se dibuja si el día mostrado es hoy.
- **Carga por semana con caché en memoria (`useGoogleCalendar`):**
  - El hook carga la semana (lunes 00:00 local) que contiene la fecha vista. Navegar en Day a otro lunes cambia de semana.
  - Cada semana cargada queda en un `Map` en memoria mientras la card está montada.
  - Si la semana tiene caché, sus eventos se muestran al instante y se recargan en segundo plano (el ícono de refresco gira).
  - Si no tiene caché, el cuerpo muestra `Loading…` hasta que llega la carga. El header (navegación, toggle y cuenta) sigue visible.
  - Una recarga fallida con caché mantiene los eventos y muestra el badge `Offline`. Si falla sin caché, se ve `Couldn't load events` y la navegación sigue funcionando.
  - El refresco de cada hora y el botón manual recargan solo la semana vista.
  - La caché se vacía en sign out y cuando el estado deja de ser `ready` (`401` / `403`).
- **24 colores de calendario:**
  - `CalendarColor` suma 24 nombres propios (tabla en Modelo de datos) a los 11 de evento: 35 en total.
  - Prioridad del color de un evento:
    1. `colorId` del evento (`'1'`…`'11'`) → color de evento, igual que ahora.
    2. Si el calendario tiene `colorId` (`'1'`…`'24'`) y su `backgroundColor` coincide con el hex de referencia de ese id (ignorando mayúsculas) → ese color de calendario, exacto.
    3. Si no (hex personalizado) → el más cercano de los 35 por distancia RGB.
  - Cada color nuevo tiene `--cal-<name>` / `--cal-<name>-border` en `src/index.css` y `.bg-<name>` en `src/App.css`, con el mismo estilo neón que los 11 actuales: fondo `rgba(hex, 0.2)` y borde izquierdo con el hex.
- **Detalle del evento (popover):**
  - Click (o `Enter` / `Space` con foco) en un evento de Day, en un evento de Week o en un chip de todo el día abre un popover de vidrio junto al evento. Se abre uno a la vez.
  - El popover se posiciona dentro de `.calendar-container`: a la derecha del evento y, si no entra, a la izquierda o abajo. Nunca sale de la card.
  - Se cierra con click afuera, `Esc`, la `X`, al navegar, al cambiar Day/Week, en la vuelta automática a hoy y si el evento ya no existe después de una recarga.
  - Contenido, en este orden (las líneas sin dato no se renderizan):
    - Título.
    - Punto de color y nombre del calendario.
    - Horario:
      - Con hora: `Thu, Oct 16 · 10:00 – 11:00`. Si cruza de día: `Thu, Oct 16 22:00 – Fri, Oct 17 02:00`.
      - Todo el día: `Thu, Oct 16 · All day`. Si son varios días: `Oct 16 – 18 · All day`, con el fin inclusivo.
    - Ubicación (ícono `MapPin`), en texto.
    - `Join Google Meet` (ícono `VideoCamera`) si hay link de Meet.
    - Descripción en texto plano, cortada a 4 líneas con `line-clamp`.
    - `Open in Google Calendar` (ícono `ArrowSquareOut`).
  - Los enlaces abren en una pestaña nueva (`target="_blank" rel="noopener noreferrer"`).
- **Eventos pasados y en curso (Day y Week, se actualiza con el tick de cada minuto):**
  - Pasado: un evento con hora con `end <= now` o uno de todo el día con `end <= hoy 00:00` lleva `.is-past` (opacidad 0.45).
  - En curso: un evento con hora con `start <= now < end` lleva `.is-now` (glow con el color del borde del evento). Los de todo el día nunca están "en curso".
- **Servidor (`server/googleCalendarApi.ts`):**
  - El DTO suma `calendarName`, `location`, `description`, `htmlLink` y `meetLink`.
  - `description`: se le quitan las etiquetas HTML (`<br>` y `</p>` pasan a salto de línea), se decodifican las entidades `&amp; &lt; &gt; &quot; &#39; &nbsp;`, se colapsan los saltos repetidos y se corta a 1000 caracteres.
  - El rango máximo de `/events` (14 días) no cambia.
- **Documentación:** `CLAUDE.md`, en el párrafo del Calendar card: navegación, caché por semana, vuelta automática, popover y 35 colores.

**No incluido (fuera de este spec):**

- Atajos de teclado globales (`←` / `→` / `T` / `D` / `W`).
- Selector de fecha (mini calendario mensual) al clickear el título.
- Precargar la semana anterior y la siguiente.
- Guardar la fecha vista o el modo Day/Week entre recargas de la página.
- Crear, editar, borrar o responder (RSVP) eventos.
- Filtrar calendarios desde la app (la visibilidad se sigue controlando en Google Calendar).
- Vista de mes.
- Swipe en táctil para navegar.
- Asistentes del evento en el popover.
- Ver el calendario desde la LAN (sigue solo localhost, SPEC 13).

## Modelo de datos

```ts
// src/types/calendar.ts — CAMBIA (server/googleCalendarApi.ts mantiene su copia del union)
export type CalendarEventColor =
  | 'lavender' | 'sage' | 'grape' | 'flamingo' | 'banana' | 'tangerine'
  | 'peacock' | 'graphite' | 'blueberry' | 'basil' | 'tomato';

export type CalendarListColor =
  | 'cocoa' | 'brick' | 'cherry' | 'coral' | 'pumpkin' | 'mango'
  | 'mint' | 'emerald' | 'lime' | 'pistachio' | 'lemon' | 'citron'
  | 'seafoam' | 'aqua' | 'sky' | 'cobalt' | 'periwinkle' | 'wisteria'
  | 'silver' | 'birch' | 'rose' | 'blossom' | 'orchid' | 'amethyst';

export type CalendarColor = CalendarEventColor | CalendarListColor;

export interface CalendarEvent {
  id: string;                  // `${calendarId}|${eventId}`
  title: string;
  start: Date;
  end: Date;                   // exclusivo
  allDay: boolean;
  color: CalendarColor;
  calendarName: string;        // NUEVO: summaryOverride ?? summary del calendario
  location: string | null;     // NUEVO
  description: string | null;  // NUEVO: texto plano, ≤ 1000 caracteres
  htmlLink: string | null;     // NUEVO: link al evento en Google Calendar
  meetLink: string | null;     // NUEVO: hangoutLink de Google
}
```

`CalendarEventDto` (servidor → navegador) suma los mismos 5 campos, con `start` / `end` en string como hoy. `CalendarListEntry` suma `colorId?`, `summary?` y `summaryOverride?`. `GoogleEvent` suma `location?`, `description?`, `htmlLink?` y `hangoutLink?`.

**Colores de calendario** (`colorId` del calendario → nombre → hex de referencia, de la paleta `calendar` de `GET /colors`). Los nombres son propios de la app, porque la API de Google solo expone ids:

| id | nombre | hex | id | nombre | hex |
| --- | --- | --- | --- | --- | --- |
| 1 | `cocoa` | `#ac725e` | 13 | `seafoam` | `#92e1c0` |
| 2 | `brick` | `#d06b64` | 14 | `aqua` | `#9fe1e7` |
| 3 | `cherry` | `#f83a22` | 15 | `sky` | `#9fc6e7` |
| 4 | `coral` | `#fa573c` | 16 | `cobalt` | `#4986e7` |
| 5 | `pumpkin` | `#ff7537` | 17 | `periwinkle` | `#9a9cff` |
| 6 | `mango` | `#ffad46` | 18 | `wisteria` | `#b99aff` |
| 7 | `mint` | `#42d692` | 19 | `silver` | `#c2c2c2` |
| 8 | `emerald` | `#16a765` | 20 | `birch` | `#cabdbf` |
| 9 | `lime` | `#7bd148` | 21 | `rose` | `#cca6ac` |
| 10 | `pistachio` | `#b3dc6c` | 22 | `blossom` | `#f691b2` |
| 11 | `lemon` | `#fbe983` | 23 | `orchid` | `#cd74e6` |
| 12 | `citron` | `#fad165` | 24 | `amethyst` | `#a47ae2` |

**Estado de la card (`CalendarCard`):**

```ts
const [selectedDay, setSelectedDay] = useState<Date | null>(null);
// null = sigue a hoy (cambia sola a medianoche). Date = día fijo (00:00 local).
const viewDate = selectedDay ?? startOfDay(now);
const weekStart = getWeekStart(viewDate);
// Navegar a un día igual a hoy normaliza a null.

const [openEventId, setOpenEventId] = useState<string | null>(null); // popover
```

**Hook:** `useGoogleCalendar(weekStart)` mantiene su firma y su `GoogleCalendarState`, y suma `isWeekLoading: boolean` (la semana vista todavía no tiene eventos cargados ni en caché). La caché es `useRef<Map<number, CalendarEvent[]>>`, con clave `weekStart.getTime()`.

**Constantes nuevas (`src/constants/calendar.ts`):**

```ts
export const CALENDAR_IDLE_RETURN_MS = 300_000; // 5 min sin interacción → hoy
export const DAY_DEFAULT_SCROLL_HOUR = 7;       // scroll de Day en días que no son hoy
```

**Archivos nuevos:**

- `src/services/calendarDates.ts`: funciones puras `startOfDay`, `addDays`, `getWeekStart` e `isSameDay` (salen de `CalendarCard.tsx`), `formatDayTitle`, `formatWeekRange` y `formatEventRange`.
- `src/components/CalendarEventPopover.tsx`: el popover de detalle.

**Clases CSS nuevas en `src/App.css`:** las 24 `.bg-<name>`, `.cal-nav` (grupo `‹ Today ›`), `.cal-today-badge`, `.day-col-header` clickeable, `.is-past`, `.is-now`, `.cal-popover` (y sus hijos `.cal-popover-title`, `.cal-popover-row`, `.cal-popover-desc`, `.cal-popover-close`).

## Plan de implementación

1. **Colores de calendario (servidor + CSS).**
   - Verificar una vez la tabla de hex contra `GET https://www.googleapis.com/calendar/v3/colors` con el token guardado. Si algún hex difiere, gana el de la API y se corrige la tabla del spec.
   - `server/googleCalendarApi.ts`: `CALENDAR_LIST_COLORS` (24 entradas), `nearestCalendarColor` sobre las 35, y la regla de prioridad en `toDto`.
   - `src/types/calendar.ts`: los unions nuevos.
   - 24 variables en `src/index.css` y 24 `.bg-*` en `src/App.css`.
   - Prueba: un calendario con color de la paleta de Google sale con su nombre exacto. Un calendario con hex personalizado sale con el más cercano. `npm run build` pasa.
2. **Campos de detalle en el DTO.**
   - Servidor: `calendarName`, `location`, `description` (sin HTML, ≤ 1000), `htmlLink` y `meetLink`.
   - `src/services/calendarApi.ts`: mapear los campos nuevos.
   - Prueba: `curl` a `/api/calendar/events` desde la PC muestra los campos nuevos, y una descripción con `<br>` llega con salto de línea.
3. **Fechas puras.**
   - Crear `src/services/calendarDates.ts` y mover ahí `getWeekStart` e `isSameDay`.
   - Agregar los formateadores de título y de rango.
   - La card sigue funcionando igual que antes.
4. **Caché por semana en el hook.**
   - `Map` en ref, `isWeekLoading`, mostrar caché + recarga en segundo plano, y vaciarla en sign out / `401` / `403`.
   - La card muestra `Loading…` en el cuerpo cuando `isWeekLoading`.
   - Prueba: sin navegación todavía, el comportamiento es idéntico al del SPEC 13.
5. **Navegación y título.**
   - Estado `selectedDay`, `.cal-nav` con `‹ Today ›` y el título por modo con el badge `Today`.
   - Click en el encabezado de Week → Day.
   - `DayView` y `WeekView` reciben `viewDate` en lugar de usar siempre `now`.
   - Scroll de Day según el día (hoy → hora − 1, otro → 07:00), y la línea de hora solo si es hoy.
   - Prueba: navegar varias semanas y volver. La Network tab muestra un fetch por semana nueva y uno en segundo plano al volver a una cacheada.
6. **Vuelta automática a hoy.** Timer de 5 min que se reinicia con `pointerdown` / `keydown` / `wheel` en la card. Solo corre si `selectedDay !== null`.
7. **Pasados y en curso.** Calcular `.is-past` / `.is-now` con `now` en Day, Week y los chips de todo el día.
8. **Popover de detalle.**
   - Crear `CalendarEventPopover.tsx`.
   - Los eventos y chips pasan a ser focusables (`role="button"`, `tabIndex={0}`).
   - Posicionamiento dentro de la card y todos los cierres listados en Alcance.
9. **Header en anchos chicos.** Ajustar a 1400×720, 1920×720, el rango de 640–1399px y menos de 640px: el título corto por debajo de 1600px, y el email ya oculto por debajo de 1600px.
10. **Verificación y documentación.** `npm run build` y `npm run lint` pasan. Revisar los criterios de aceptación y actualizar `CLAUDE.md`.

## Criterios de aceptación

- [ ] En Day, `›` muestra mañana con el título `Friday, October 17` (sin badge `Today`) y sus eventos. `‹` dos veces muestra ayer.
- [ ] En Week, `›` muestra la semana siguiente con el título `Oct 20 – 26, 2026`. Una semana que cruza de mes muestra los dos meses en el título.
- [ ] En Day, al ver hoy, el título lleva el badge `Today` y `Today` está deshabilitado. En otra fecha, `Today` vuelve a hoy.
- [ ] Ir de Day un domingo con `›` al lunes carga la semana siguiente.
- [ ] Volver a una semana ya visitada muestra sus eventos sin `Loading…` y dispara un solo fetch en segundo plano.
- [ ] Con la red cortada, navegar a una semana cacheada muestra sus eventos y el badge `Offline`. Navegar a una sin caché muestra `Couldn't load events`, y las flechas siguen funcionando.
- [ ] En Week, click en el encabezado del miércoles abre Day en ese miércoles.
- [ ] Day en un día que no es hoy abre con el scroll en 07:00 y sin línea de hora actual. Day en hoy abre en la hora actual − 1, con la línea.
- [ ] Parado en otra fecha y sin tocar la card por 5 minutos, la card vuelve a hoy en el mismo modo. Interactuar con la card reinicia la cuenta.
- [ ] Con la app abierta en hoy pasada la medianoche, la card pasa al día nuevo (`selectedDay` es `null`).
- [ ] Un calendario con color "Cobalt" de la paleta de Google (`#4986e7`) se ve con `.bg-cobalt`. Dos calendarios con colores de paleta distintos se ven con clases distintas.
- [ ] Un evento con `colorId` propio sigue usando su color de evento, aunque el calendario tenga otro.
- [ ] Click en un evento abre el popover con título, calendario, horario, ubicación, Meet y descripción (solo los que existen) y `Open in Google Calendar`, que abre el evento en una pestaña nueva.
- [ ] El popover se cierra con `Esc`, con click afuera, con la `X` y al navegar. Abierto en el borde derecho de Day o en la columna del domingo de Week, no sale de la card.
- [ ] Una descripción con HTML se ve como texto plano, sin etiquetas, y cortada a 4 líneas.
- [ ] Un evento que ya terminó se ve atenuado. El evento en curso tiene glow, y al terminar pasa a atenuado en el siguiente tick de minuto sin recargar.
- [ ] Con `Tab` se llega a los eventos, y `Enter` abre su popover.
- [ ] A 1920×720 y 1400×720, el header (título, email cuando corresponde, Offline, refresco, Sign out, `‹ Today ›` y el toggle) entra sin recortar ni romper línea, con el título más largo (`Wednesday, September 30` / `Wed, Sep 30`).
- [ ] `npm run build` y `npm run lint` pasan.

## Decisiones tomadas y descartadas

- **Sí: 24 colores de calendario como clases neón propias.** Decisión explícita del usuario. Distingue calendarios sin romper la paleta del mockup.
- **No: hex real inline.** Ya se descartó en el SPEC 13 porque rompe la paleta neón.
- **No: solo mejorar la aproximación a los 11 colores.** Igual seguirían cayendo varios calendarios en el mismo color.
- **Sí: nombres propios para los 24 colores.** La API de Google solo da ids y hex. Los nombres del UI de Google no se pueden mapear de forma confiable a los ids.
- **Sí: el `colorId` del evento gana sobre el del calendario.** Es lo que hace Google Calendar y lo que ya hacía el SPEC 13.
- **Sí: flechas `‹ ›` + `Today`.** Decisión explícita del usuario. El selector de fecha queda fuera.
- **Sí: el título dice la fecha vista (día completo en Day, rango en Week).** Decisión explícita del usuario. Se descartó mantener mes/año con un subtítulo porque ocupa más alto.
- **Sí: `selectedDay = null` significa "seguir a hoy".** Así la vista de hoy pasa sola al día nuevo a medianoche, como en el SPEC 13, sin lógica extra.
- **Sí: en Week, `‹ ›` mueven 7 días la fecha vista.** Al volver a Day se conserva el día de la semana.
- **Sí: caché en memoria por semana, con recarga en segundo plano.** Decisión explícita del usuario. Se descartaron recargar siempre (parpadea) y precargar las adyacentes (3 veces más requests).
- **Sí: vuelta automática a hoy tras 5 min sin interacción.** Decisión explícita del usuario. Es un dashboard siempre encendido.
- **Sí: scroll de Day a las 07:00 en días que no son hoy.** Decisión explícita del usuario. Se descartó "1 h antes del primer evento".
- **Sí: popover junto al evento.** Decisión explícita del usuario. Se descartó un panel que reemplace la vista.
- **Sí: click en el día de Week → Day, y pasados atenuados + en curso resaltado.** Decisión explícita del usuario.
- **No (por ahora): atajos de teclado.** El usuario no los eligió.
- **Sí: la descripción se limpia en el servidor y se manda como texto plano.** Evita renderizar HTML de terceros (`dangerouslySetInnerHTML`) y achica la respuesta.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| El header no entra a 1400px con el título largo + `‹ Today ›`. | Título corto por debajo de 1600px, el email ya oculto ahí y un criterio de aceptación a 1400×720. Si aún no entra, `Today` pasa a ícono (`CalendarCheck`) por debajo de 1600px. |
| La caché crece si se navega muchas semanas. | Aceptado: vive solo mientras la card está montada y cada semana es poco texto. |
| Los hex de la paleta de calendario de la tabla no coinciden con los de la API. | El paso 1 los verifica contra `GET /colors`. Si no coinciden, igual cae en la regla del más cercano y no rompe nada. |
| Colores muy claros (`lemon`, `silver`, `birch`) con poco contraste del borde sobre el vidrio. | El texto del evento sigue siendo el blanco actual. Si hace falta, se sube la opacidad del fondo solo de esos colores. |
| El popover queda tapado por el `overflow` de `.cal-body`. | Se renderiza en `.calendar-container`, fuera del scroll, con posición calculada desde el `getBoundingClientRect` del evento. |
| Una carga lenta de la semana A llega después de navegar a la B. | El `syncId` del hook ya descarta las cargas viejas. La caché se escribe con la clave de la semana pedida, no la vista. |
| Las descripciones con HTML raro quedan con basura. | Aceptado: se limpian las etiquetas y las entidades comunes, y el resto se ve tal cual en texto plano. |

## Lo que **no** está en este spec

- Atajos de teclado globales.
- Selector de fecha / vista de mes.
- Precarga de semanas adyacentes.
- Persistir la fecha o el modo entre recargas.
- Crear, editar, borrar o hacer RSVP de eventos.
- Filtrar calendarios desde la app.
- Swipe táctil.
- Asistentes en el detalle.
- Calendario desde la LAN.
