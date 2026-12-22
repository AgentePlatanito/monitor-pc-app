# Calendar (Google Calendar)

Guía de la card de calendario de Home, del OAuth de Google y del token persistido (specs 12, 13 y 14). Configuración para quien instala: [docs/setup/google.md](../setup/google.md).

## Card (`CalendarCard.tsx`, solo Home)

- Eventos reales de Google Calendar.
- Toggle Day / Week (estado local, arranca en Day).
- La navegación `‹ Today ›` avanza 1 día (Day) o 7 (Week), sin límite de rango.
- `selectedDay` es `null` mientras sigue a hoy, así que cambia solo a medianoche. Tras 5 min sin `pointerdown` / `keydown` / `wheel` dentro de la card en otra fecha, vuelve a hoy en el mismo modo.
- Título:
  - La fecha mostrada (`Friday, October 16` + badge `Today`). Por debajo de 1600px es `Fri, Oct 16` y `Today` pasa a ser un ícono.
  - En Week, el rango de la semana (`Sep 28 – Oct 4, 2026`).
  - Helpers de fecha y formateadores en `src/services/calendarDates.ts`.

### Vista Day

- Franja de todo el día arriba y 24 slots horarios de 60px.
- Eventos solapados en columnas (`src/services/calendarLayout.ts`).
- Línea de hora actual solo en hoy.
- Al montar y al cambiar de día hace scroll a la hora actual − 1 (hoy) o a las 07:00 (otros días).

### Vista Week

- Cabecera lunes–domingo (clic en un día → Day en ese día) y fila de todo el día.
- Timeline compartido de 24 horas: canaleta de horas a la izquierda, 60px por hora como en Day, eventos solapados en columnas, línea de hora actual en la columna de hoy y el mismo scroll inicial que Day.
- Eventos "HH:MM título" posicionados por hora.

### Eventos

- Los eventos pasados se atenúan (`.is-past`) y el que está en curso brilla (`.is-now`).
- Eventos y chips de todo el día son botones enfocables que abren `CalendarEventPopover.tsx`: título, calendario, hora, ubicación, Meet, descripción en texto plano limitada a 4 líneas y enlace a Google Calendar.
- El popover se coloca dentro de `.calendar-container` y se cierra con Esc, clic afuera, X o al navegar.

### Colores

- 35 clases neón (`.bg-<nombre>`, `--cal-<nombre>` en `index.css`) = los 11 colores de evento de Google + sus 24 colores de calendario, con nombres propios de la app.
- Prioridad: el `colorId` del evento; luego el `colorId` exacto de la paleta del calendario; luego el más cercano por RGB (`server/googleCalendarApi.ts`).

### Carga

- `loading` sin `loadError` muestra la cabecera con el título real + placeholders (2 círculos, las píldoras `‹ Today ›` y Day/Week) y `CalendarDaySkeleton`.
- Una semana que no está en la caché (`isWeekLoading`) muestra `CalendarDaySkeleton` o `CalendarWeekSkeleton` (con la cabecera real de 7 días) según el modo. Ambos hacen scroll con `initialScrollTop` (`src/services/calendarLayout.ts`, compartido con Day / Week).

## Datos (`src/hooks/useGoogleCalendar.ts`)

- Carga la semana que contiene la fecha mostrada y guarda cada semana cargada en una caché en memoria. Las semanas en caché se muestran al instante y se recargan en segundo plano.
- La caché se vacía al cerrar sesión y con 401. Un 403 cae en el error genérico.
- Llama a `/api/calendar/*` (cliente en `src/services/calendarApi.ts`).

## Servidor (`server/calendarPlugin.ts`)

- Plugin de Vite (dev y preview) con el OAuth de Google en Node. Las credenciales salen de `.env` sin `VITE_`.
- **Solo localhost:** toda ruta, `/status` incluida, responde 403 si el peer no es loopback y el `Host` no es `localhost`. Con el servidor en loopback (spec 26) no hay estado `local-only` en el cliente.
- `GET /api/calendar/status` devuelve `{ configured, email, tasksGranted }`.
- El cierre de sesión es un POST con efectos: exige `isSameOriginPost` (ver el núcleo de `CLAUDE.md`).
- El refresh token se persiste cifrado (AES-256-GCM, clave desde `CALENDAR_TOKEN_SECRET`) en el `.calendar-token` ignorado por git (`server/calendarTokenStore.ts`). Así el calendario sobrevive a los reinicios.
- El mismo plugin, el mismo login y el mismo token sirven a Google Tasks (ver [tareas.md](tareas.md)). Scopes y OAuth en `server/googleOAuth.ts`.
