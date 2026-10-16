# 13 — Integración de Google Calendar con login de Google

**Estado:** Aprobado
**Depende de:** SPEC 12
**Fecha:** 2026-10-14

**Objetivo:** Reemplazar los eventos mock de `CalendarCard` por los de los calendarios visibles de la cuenta personal de Google, leídos por el servidor de Vite y entregados solo a navegadores que iniciaron sesión con Google con el email permitido.

## Por qué existe este spec

- El SPEC 12 dejó la card maquetada con `getMockCalendarEvents(weekStart)` y difirió la integración real a este spec.
- El dashboard se sirve a toda la LAN (`vite preview --host`). Los eventos son privados: nadie en la red debe verlos sin probar con Google que es el dueño.
- Google no permite el login con redirect a una IP de la LAN por `http` (solo `localhost` o dominios públicos con `https`). Por eso hay **dos caminos de login**:
  - En la PC (`localhost`), login con redirect que además autoriza el calendario.
  - En otros dispositivos, el **flujo de dispositivo** (código + `google.com/device`), que solo verifica la identidad.
- Con datos reales aparecen casos que el mock no generaba: eventos de todo el día, superposiciones y eventos que cruzan medianoche.

## Alcance

**Incluido:**

- **Plugin de Vite `server/calendarPlugin.ts`** (mismo patrón que `server/ptzPlugin.ts`):
  - Se registra en `configureServer` y `configurePreviewServer`. Funciona igual con `npm run dev` y con `npm run serve`.
  - Lee las credenciales con `loadEnv` (sin prefijo `VITE_`). Nunca llegan al bundle.
  - Sin dependencias npm nuevas: `fetch` + `node:crypto`.
- **Variables de entorno (`.env.example`, solo servidor, vacías):**
  - `GOOGLE_WEB_CLIENT_ID=` y `GOOGLE_WEB_CLIENT_SECRET=`: cliente OAuth "Web application". Redirect URIs `http://localhost:5173/api/calendar/auth/callback` y `http://localhost:4173/api/calendar/auth/callback`.
  - `GOOGLE_DEVICE_CLIENT_ID=` y `GOOGLE_DEVICE_CLIENT_SECRET=`: cliente OAuth "TVs and Limited Input devices", para el flujo de dispositivo.
  - `GOOGLE_ALLOWED_EMAIL=`: único email que puede ver los eventos.
  - `CALENDAR_SESSION_SECRET=`: secreto de al menos 32 caracteres para firmar las cookies de sesión.
  - Si falta cualquiera de las 6, el plugin queda en modo "no configurado" (ver `/status`). La app no se rompe.
- **Acceso al calendario (lado servidor):**
  - Scopes del login en localhost: `openid email https://www.googleapis.com/auth/calendar.readonly`, con `access_type=offline`, `prompt=consent`, PKCE S256, `state` y `login_hint=GOOGLE_ALLOWED_EMAIL`.
  - El **refresh token vive solo en memoria** del proceso de Node. Nada en disco. Al reiniciar la app hay que volver a conectar el calendario desde la PC.
  - El access token se cachea en memoria hasta 60s antes de vencer y se renueva con el refresh token.
  - Si Google responde `invalid_grant` al renovar, el servidor olvida el token y vuelve a "calendario no conectado".
  - Un nuevo login en localhost reemplaza el token anterior.
  - Solo se guarda el token si el email del `id_token` coincide con `GOOGLE_ALLOWED_EMAIL` (sin distinguir mayúsculas), con `email_verified: true` y si el scope otorgado incluye `calendar.readonly`.
- **Sesión del navegador:**
  - Cookie `lgm_cal_session` = `base64url(JSON { email, exp })` + `.` + HMAC-SHA256 con `CALENDAR_SESSION_SECRET`.
  - Flags: `HttpOnly`, `SameSite=Lax`, `Path=/api/calendar`, `Max-Age` de 30 días. Sin `Secure` porque la LAN es `http`.
  - Es válida si la firma coincide (`timingSafeEqual`), `exp` no venció y `email` sigue siendo igual a `GOOGLE_ALLOWED_EMAIL`.
  - Sobrevive reinicios del servidor (la firma depende del secreto del `.env`, no de memoria).
  - La cookie es por origen: `localhost` y la IP de la LAN son sesiones distintas.
- **Rutas (todas bajo `/api/calendar`):**

  | Método y ruta | Quién | Qué hace |
  | --- | --- | --- |
  | `GET /status` | Cualquiera | `200 { configured, email, calendarConnected, canConnect }`. `email` es el de la sesión válida o `null`. `canConnect` es `true` si el request viene de loopback y el `Host` es `localhost`. |
  | `GET /auth/start` | Solo `canConnect` | `302` a Google con los scopes de arriba. Guarda `state` → `{ codeVerifier, port }` en memoria por 10 min. Fuera de localhost: `403`. |
  | `GET /auth/callback` | Solo `canConnect` | Valida `state` y canjea el `code`. Si todo está bien: guarda el token, setea la cookie y hace `302 /`. Si falla: `302 /?calendarAuth=denied\|scope\|error` sin guardar nada. |
  | `POST /device/start` | Cualquiera | Pide un código a `https://oauth2.googleapis.com/device/code` con scope `openid email`. Guarda `device_code` en memoria bajo un `flowId` aleatorio y responde `{ flowId, userCode, verificationUrl, expiresAt, intervalSec }`. Máximo 5 flujos pendientes: el más viejo se descarta. |
  | `POST /device/poll` | Cualquiera | Body `{ flowId }`. Consulta el token una vez y responde `{ status: 'pending' \| 'denied' \| 'expired' \| 'ok', intervalSec?, email? }`. En `ok` setea la cookie. Un email distinto del permitido da `denied`. Con `slow_down` se devuelve `pending` con un `intervalSec` mayor. |
  | `POST /signout` | Cualquiera | Borra la cookie de ese navegador (`Max-Age=0`). `204`. |
  | `GET /events?start=ISO&end=ISO` | Sesión válida | `200 CalendarEventDto[]`. Sin sesión: `401`. Sin token: `409 { error: 'Calendar not connected' }`. Rango inválido o mayor a 14 días: `400`. Falla de Google o de red: `502 { error }`. No configurado: `503`. |

- **Lectura de eventos (`server/googleCalendarApi.ts`):**
  - `calendarList.list` y se quedan solo los calendarios con `selected: true` (los visibles en Google Calendar, incluidos los suscritos).
  - `events.list` por calendario en paralelo, con `timeMin`/`timeMax` del request, `singleEvents=true`, `orderBy=startTime` y `maxResults=250`. No se pagina.
  - Si falla un calendario, se registra `[calendar]` en consola y se omite. Solo es `502` si falla `calendarList` o fallan todos los calendarios.
  - **Sin filtros:** se muestra todo lo que devuelve la API, incluidos los rechazados, working location y out of office. Los cancelados ya los excluye la API.
  - Duplicados (mismo evento en 2 calendarios): se deduplican por `iCalUID` + inicio. Gana el primero de la lista, con `primary` primero.
  - Título vacío → `"(No title)"`.
- **Colores:**
  - `CalendarColor` pasa a los 11 nombres de Google: `lavender`, `sage`, `grape`, `flamingo`, `banana`, `tangerine`, `peacock`, `graphite`, `blueberry`, `basil` y `tomato`.
  - Si el evento trae `colorId` (`'1'`…`'11'`), se mapea en el servidor a su nombre, en ese orden.
  - Sin `colorId`, toma el `backgroundColor` del calendario, aproximado al más cercano de los 11 por distancia RGB contra los hex de referencia de Google.
  - En `src/index.css` se agregan las 6 variables `--cal-*` que faltan, y en `src/App.css` las 6 clases `.bg-*`, con el mismo estilo neón de las 5 actuales.
- **Cliente:**
  - `src/services/calendarApi.ts`: wrappers `fetch` de las rutas. Convierte cada DTO a `CalendarEvent`. Las fechas `YYYY-MM-DD` de todo el día se parsean como medianoche **local**, no con `new Date(str)`, que es UTC.
  - `src/hooks/useGoogleCalendar.ts`: estado de sesión, flujo de dispositivo, carga y refresco.
  - Se borra `src/services/calendarMock.ts`.
- **Estados de la card (todos los textos en inglés):**

  | Estado | Cuándo | Qué muestra el cuerpo de la card |
  | --- | --- | --- |
  | `loading` | Primer `/status` o primera carga de eventos. | Spinner/texto "Loading…" |
  | `not-configured` | `configured: false`. | "Google Calendar is not configured" + "Fill the GOOGLE_* variables in .env" |
  | `signed-out` | Sin sesión válida. | Botón "Sign in with Google". En localhost redirige a `/auth/start`. En la LAN arranca el flujo de dispositivo. |
  | `device-pending` | Flujo de dispositivo en curso. | "Go to {verificationUrl} and enter" + `userCode` grande + botón "Cancel". Hace poll cada `intervalSec`. Al vencer vuelve a `signed-out` con aviso "Code expired". |
  | `needs-connection` | Sesión válida pero `calendarConnected: false` (p. ej. tras reiniciar la app). | Localhost: botón "Connect Google Calendar" (→ `/auth/start`). LAN: "Open the dashboard on the PC (localhost) to connect Google Calendar". |
  | `ready` | Sesión y calendario conectados. | Vistas Day/Week con eventos reales. |

  - Avisos de una sola vez (`calendarAuth=denied|scope|error` del callback, o `denied` del poll): "This Google account isn't allowed", "Calendar permission wasn't granted" y "Sign-in failed". El parámetro se quita de la URL con `history.replaceState`.
  - Error al refrescar con eventos previos: se mantienen los últimos eventos y aparece un badge "Offline" en el header de la card (mismo estilo que `.disconnected-badge`). Se reintenta en el próximo ciclo o con el botón.
  - Error sin eventos previos: "Couldn't load events" en el cuerpo.
  - Un `401` o `409` durante un refresco lleva a `signed-out` o `needs-connection`.
- **Header de la card en `ready`:**
  - A la izquierda del toggle Day/Week, en este orden: email de la sesión en texto chico, badge "Offline" si aplica, botón de refresco (`ArrowClockwise`, gira y queda deshabilitado mientras carga) y botón "Sign out" (`SignOut`).
  - "Sign out" llama a `/signout` y pasa a `signed-out`. Solo afecta a ese navegador.
- **Refresco:**
  - Al montar la card (cada vez que se entra a Home, porque la card se remonta) y después cada **1 hora** (`CALENDAR_REFRESH_INTERVAL_MS = 3_600_000`).
  - Botón manual.
  - Se piden los eventos de la semana actual (lunes 00:00 al lunes siguiente 00:00, hora local).
- **Casos de layout con datos reales (`src/services/calendarLayout.ts`, funciones puras):**
  - **Todo el día:**
    - Day: franja `.cal-allday` arriba de `.cal-body`, fuera del scroll, con chips de los eventos de todo el día que cubren hoy. Si no hay, no se renderiza.
    - Week: fila `.week-allday` entre el header y las columnas, con un chip por cada día que cubre el evento (sin barras que crucen columnas). Si no hay, no se renderiza.
  - **Cruzan medianoche:** cada evento con hora se recorta al día que se dibuja: `[max(start, día 00:00), min(end, día+1 00:00))`. En Week aparece en cada día que toca, con la hora de inicio recortada (p. ej. "00:00 Night shift").
  - **Superposiciones (Day):**
    - Los eventos que se pisan forman un grupo (transitivo).
    - Dentro del grupo, cada evento va a la primera columna libre, ordenados por inicio y, a igual inicio, el más largo primero.
    - `left = columna / columnas` y `width = 1 / columnas` dentro del área de eventos.
  - **Alto mínimo** visual de un evento en Day: 20px. El cálculo de superposición usa los tiempos reales.
  - **Línea de hora actual (`.cal-now-line`):** solo en Day, a `(h + m/60) × 60px`. Se actualiza cada minuto.
- **Tick de tiempo en la card:**
  - `now` se actualiza cada 60s. Al cambiar de día se recalculan el título del mes, el "today" de Week y los eventos de Day. Si cambia la semana, se piden los eventos de la nueva.
  - El scroll inicial de Day (hora actual − 1) ocurre **solo al montar** la vista, no en cada tick.
- **Documentación:**
  - `README.md`: sección "Google Calendar" con los pasos en Google Cloud:
    - Crear el proyecto y habilitar la Google Calendar API.
    - Pantalla de consentimiento External, con el scope `calendar.readonly` y publicada en "In production".
    - Crear los 2 clientes OAuth con los redirect URIs y completar las 6 variables. El secreto se genera con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
    - El flujo de uso: conectar en la PC tras cada arranque y loguear cada dispositivo de la LAN.
  - `CLAUDE.md`: actualizar el párrafo del Calendar card (ya no es mock) y mencionar `server/calendarPlugin.ts`.

**No incluido (fuera de este spec):**

- Bloquear con login toda la app: sensores, Pomodoro, cámara, `/api/ptz` y el proxy de go2rtc siguen sin login.
- Botón "Disconnect calendar" o revocar el token en Google desde la app.
- Persistir el refresh token en disco o en `.env`.
- Invalidar sesiones del lado servidor (lista de sesiones, logout global). La única forma es rotar `CALENDAR_SESSION_SECRET`.
- HTTPS en la LAN.
- Crear, editar o borrar eventos, y ver el detalle de un evento al hacer clic.
- Navegar a otros días o semanas.
- Elegir calendarios desde la app (se usa la visibilidad de Google Calendar).
- Filtrar rechazados, working location u out of office.
- Paginación de `events.list` (más de 250 eventos por calendario en una semana).
- Barras de eventos de varios días que crucen columnas en Week.
- Código QR para el flujo de dispositivo.
- Push notifications o webhooks de Google (`events.watch`).
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

```ts
// src/types/calendar.ts — CAMBIA
export type CalendarColor =
  | 'lavender' | 'sage' | 'grape' | 'flamingo' | 'banana' | 'tangerine'
  | 'peacock' | 'graphite' | 'blueberry' | 'basil' | 'tomato';

export interface CalendarEvent {
  id: string;      // `${calendarId}|${eventId}`
  title: string;
  start: Date;     // hora local
  end: Date;       // hora local, exclusivo. Puede cruzar medianoche
  allDay: boolean; // true: start/end en medianoche local
  color: CalendarColor;
}

export type CalendarViewMode = 'day' | 'week';

export type CalendarStatus =
  | 'loading' | 'not-configured' | 'signed-out'
  | 'device-pending' | 'needs-connection' | 'ready';

export type CalendarNotice = 'denied' | 'scope' | 'error' | 'expired';
```

```ts
// DTO de GET /api/calendar/events (server/googleCalendarApi.ts lo produce,
// src/services/calendarApi.ts lo consume)
interface CalendarEventDto {
  id: string;
  title: string;
  start: string;   // ISO con offset (con hora) o 'YYYY-MM-DD' (todo el día)
  end: string;     // exclusivo, mismo formato
  allDay: boolean;
  color: CalendarColor;
}

// GET /api/calendar/status
interface CalendarStatusDto {
  configured: boolean;
  email: string | null;      // sesión válida de este navegador
  calendarConnected: boolean;
  canConnect: boolean;       // loopback + Host localhost
}
```

```ts
// src/hooks/useGoogleCalendar.ts — NUEVO
export function useGoogleCalendar(weekStart: Date): {
  status: CalendarStatus;
  email: string | null;
  canConnect: boolean;
  deviceCode: { userCode: string; verificationUrl: string; expiresAt: number } | null;
  events: CalendarEvent[];
  isRefreshing: boolean;
  isOffline: boolean;        // falló el último refresco y hay eventos previos
  loadError: boolean;        // falló la carga y no hay eventos previos
  notice: CalendarNotice | null;
  signIn: () => void;        // localhost: redirect a /auth/start. LAN: flujo de dispositivo
  cancelDeviceFlow: () => void;
  refresh: () => void;
  signOut: () => void;
};
```

```ts
// src/services/calendarLayout.ts — NUEVO (funciones puras)
export interface PositionedEvent {
  event: CalendarEvent;
  top: number;         // px
  height: number;      // px, sin el mínimo visual
  column: number;
  columnCount: number;
  clippedStart: Date;
}
export function layoutDayEvents(events: CalendarEvent[], day: Date): PositionedEvent[];
export function eventsForDay(events: CalendarEvent[], day: Date): { allDay: CalendarEvent[]; timed: CalendarEvent[] };
```

```ts
// src/constants/calendar.ts — NUEVO
export const CALENDAR_REFRESH_INTERVAL_MS = 3_600_000;
export const CALENDAR_NOW_TICK_MS = 60_000;
export const HOUR_HEIGHT_PX = 60;          // se mueve desde CalendarCard
export const MIN_EVENT_HEIGHT_PX = 20;
```

Estado en memoria del servidor (`server/calendarPlugin.ts`), nada en disco:

```ts
let calendarToken: { refreshToken: string; accessToken: string | null; accessTokenExpiresAt: number } | null;
const pendingAuthStates: Map<string, { codeVerifier: string; port: string; expiresAt: number }>;
const pendingDeviceFlows: Map<string, { deviceCode: string; expiresAt: number; intervalSec: number }>; // máx 5
```

Archivos de servidor nuevos: `server/calendarPlugin.ts` (rutas), `server/calendarSession.ts` (firmar y verificar la cookie), `server/googleOAuth.ts` (PKCE, URL de auth, canje de code, flujo de dispositivo, refresh, decodificar `id_token`), `server/googleCalendarApi.ts` (calendarList, events, colores, DTO).

Clases CSS nuevas en `src/App.css`: `.bg-lavender`, `.bg-banana`, `.bg-tangerine`, `.bg-graphite`, `.bg-blueberry`, `.bg-basil`, `.cal-allday`, `.week-allday`, `.allday-chip`, `.cal-now-line`, `.cal-account`, `.cal-email`, `.cal-icon-btn`, `.cal-offline-badge`, `.cal-state` (contenedor de los estados no `ready`), `.cal-device-code`.

## Plan de implementación

1. **Plugin base y sesión.**
   - Agregar las 6 variables vacías a `.env.example`.
   - Crear `server/calendarSession.ts` (firmar/verificar) y `server/calendarPlugin.ts` con `GET /status` y `POST /signout`.
   - Registrarlo en `vite.config.ts`.
   - Prueba: `curl http://localhost:5173/api/calendar/status` devuelve `configured: false` sin variables y `true` con ellas, y `canConnect: true` solo desde localhost.
2. **Login en localhost.**
   - `server/googleOAuth.ts` con PKCE, URL de auth, canje de code, decodificación del `id_token` y refresh.
   - Rutas `/auth/start` y `/auth/callback`, y token en memoria.
   - Prueba: en `http://localhost:5173/api/calendar/auth/start` se completa el login y `/status` devuelve el email y `calendarConnected: true`. Con otra cuenta vuelve a `/?calendarAuth=denied` y no conecta nada.
3. **Flujo de dispositivo.**
   - `/device/start` y `/device/poll`, con el mapa de flujos pendientes.
   - Prueba: desde otro dispositivo, con `curl` o la consola, el código se aprueba en `google.com/device` y el poll devuelve `ok` con `Set-Cookie`.
4. **Eventos en el servidor.**
   - `server/googleCalendarApi.ts` con calendarList filtrado por `selected`, events en paralelo, colores, dedupe y DTO.
   - Ruta `/events` con los códigos de error de la tabla.
   - Prueba: con la cookie, `/events` de la semana devuelve los eventos reales. Sin cookie, `401`.
5. **Tipos y colores en el cliente.**
   - Extender `CalendarColor` y `CalendarEvent.allDay`, y agregar las 6 `--cal-*` y `.bg-*`.
   - Crear `src/constants/calendar.ts`.
   - El mock agrega `allDay: false` para seguir compilando.
   - Prueba: `npm run build` pasa y la card se ve igual.
6. **Hook y estados de la card.**
   - `src/services/calendarApi.ts` y `useGoogleCalendar` con los estados, el flujo de dispositivo, el refresco por hora y el manual.
   - `CalendarCard` renderiza cada estado, el header con email, Offline, refresco y Sign out, y los avisos de `calendarAuth`.
   - Borrar `calendarMock.ts`.
   - Prueba: desde la PC y desde la LAN se llega a `ready` y se ven los eventos reales.
7. **Recorte por día y superposiciones.**
   - `src/services/calendarLayout.ts` con `eventsForDay` y `layoutDayEvents`.
   - Day usa columnas y alto mínimo, y Week usa el recorte por día.
   - Prueba: 2 eventos solapados se ven lado a lado, y uno de 22:00 a 02:00 aparece en los 2 días.
8. **Todo el día.** Franja `.cal-allday` en Day y fila `.week-allday` en Week. Prueba: un evento de todo el día de 3 días aparece como chip en cada uno.
9. **Tiempo vivo.**
   - Tick de 60s para `now` y línea `.cal-now-line`.
   - Al cambiar de día se recalcula todo, y al cambiar de semana se recarga.
   - El scroll inicial de Day pasa a ocurrir solo al montar.
   - Prueba: la línea baja con el reloj y el scroll no salta cada minuto.
10. **Documentación.** Sección "Google Calendar" en `README.md` y actualizar `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] Ningún `GOOGLE_*` ni `CALENDAR_SESSION_SECRET` aparece en `dist/` después de `npm run build`.
- [ ] No existe `src/services/calendarMock.ts` y no hay archivos de token en disco después de conectar.
- [ ] Con alguna de las 6 variables vacía, la card muestra "Google Calendar is not configured" y el resto de la app funciona.
- [ ] En `http://localhost:4173`, sin sesión, la card muestra "Sign in with Google". Al completar el login con el email permitido, se ven los eventos reales de la semana.
- [ ] Loguearse con otra cuenta de Google (en localhost o por código) muestra "This Google account isn't allowed" y no muestra eventos.
- [ ] Destildar el permiso de calendario en la pantalla de consentimiento muestra "Calendar permission wasn't granted".
- [ ] Desde otro dispositivo de la LAN (`http://<ip-pc>:4173`), "Sign in with Google" muestra un código y `google.com/device`. Al aprobarlo desde el celular, la card pasa a mostrar los eventos sin recargar.
- [ ] Desde la LAN, sin sesión, `GET /api/calendar/events?...` responde `401` y no devuelve eventos.
- [ ] Desde la LAN, `GET /api/calendar/auth/start` responde `403`.
- [ ] Después de reiniciar la app (`stop-all.bat` + `start-all.bat`), un navegador ya logueado muestra "Connect Google Calendar" en localhost y "Open the dashboard on the PC…" en la LAN. Al conectar en la PC, la LAN muestra eventos al refrescar.
- [ ] La sesión de un navegador sigue válida después de reiniciar la app (no pide Sign in de nuevo).
- [ ] "Sign out" vuelve a "Sign in with Google" en ese navegador y otro navegador logueado sigue viendo eventos.
- [ ] El header muestra el email logueado.
- [ ] La cookie `lgm_cal_session` tiene `HttpOnly` y `SameSite=Lax` (DevTools → Application → Cookies).
- [ ] Se muestran los eventos de todos los calendarios visibles en Google Calendar. Ocultar uno en Google Calendar lo saca de la card en el próximo refresco.
- [ ] Un evento con color "Banana" en Google se ve con `.bg-banana`. Un evento sin color propio toma el color más cercano al de su calendario.
- [ ] La pestaña Network muestra una carga al entrar a Home y otra al pasar 1 hora con Home abierto. El botón de refresco dispara una carga y gira mientras dura.
- [ ] Con la red cortada, refrescar mantiene los eventos y muestra el badge "Offline". Al volver la red y refrescar, el badge desaparece.
- [ ] En Day, 2 eventos que se solapan se dibujan lado a lado, cada uno con la mitad del ancho.
- [ ] Un evento de 22:00 a 02:00 aparece en Day hasta las 24:00 y en Week en los 2 días ("22:00 …" y "00:00 …").
- [ ] Un evento de todo el día aparece en la franja de arriba de Day (si cubre hoy) y como chip en cada día que cubre en Week. Sin eventos de todo el día, la franja no ocupa espacio.
- [ ] En Day hay una línea a la hora actual que avanza cada minuto. El scroll del cuerpo no se mueve solo con cada tick.
- [ ] Con la app abierta en Home pasada la medianoche, en 1 minuto el "today" de Week y los eventos de Day pasan al día nuevo.
- [ ] A 1920×720 y 1400×720, el header de la card (título, email, Offline, refresco, Sign out y toggle) entra sin recortar.
- [ ] System, Focus y Camera funcionan igual que antes, sin login.

## Decisiones tomadas y descartadas

- **Sí: el servidor de Vite tiene el acceso al calendario y lo entrega solo a sesiones válidas.** Decisión explícita del usuario ("que en la red local no puedan ver los eventos a menos que hayan iniciado sesión con Google"). Sigue el patrón de `ptzPlugin`: los secretos quedan en Node.
- **No: login de Google directo en el navegador (Google Identity Services).** Google no acepta orígenes `http` con IP de LAN, y el token de calendario quedaría en el navegador.
- **No: service account ni URL iCal secreta.** El usuario eligió OAuth. La service account no ve los colores de la lista del usuario, y el ICS no trae colores y obliga a expandir RRULE.
- **Sí: dos caminos de login (redirect en localhost y flujo de dispositivo en la LAN).** Es la única forma de loguear dispositivos por `http://<ip>` sin HTTPS. Google no habilita `calendar.readonly` en el flujo de dispositivo, así que ese flujo solo prueba identidad.
- **Sí: dos clientes OAuth (Web y TV/Limited Input).** El flujo de dispositivo exige un cliente de ese tipo.
- **Sí: solo `GOOGLE_ALLOWED_EMAIL` ve eventos.** Decisión explícita del usuario. Con "cualquier cuenta Google", cualquier invitado vería el calendario.
- **Sí: refresh token solo en memoria.** Decisión explícita del usuario: al arrancar la app hay que volver a iniciar sesión en la PC. Nada que robar en disco.
- **No: token en archivo o en `.env`.** Lo descartó el usuario.
- **Sí: cookie de sesión firmada de 30 días que sobrevive reinicios.** Decisión explícita del usuario. Se firma con `CALENDAR_SESSION_SECRET` del `.env` para no depender de memoria.
- **No: sesiones en memoria hasta reiniciar el server.** El usuario prefirió 30 días.
- **Sí: el login bloquea solo la card de calendario.** Decisión explícita del usuario. Bloquear toda la app (incluido `/api/ptz` y go2rtc) es otro spec.
- **Sí: calendarios visibles (`selected: true`).** Decisión explícita del usuario. La visibilidad se controla desde Google Calendar.
- **Sí: 11 colores de Google y el color del calendario aproximado al más cercano.** Decisión explícita del usuario. Mantiene la paleta neón del mockup.
- **No: hex real inline.** Rompería la paleta del mockup.
- **Sí: todo el día, superposiciones en columnas, cruce de medianoche y línea de hora actual.** Decisión explícita del usuario. El SPEC 12 los difirió a este spec.
- **Sí: refresco al montar, cada 1 hora y con botón manual.** Decisión explícita del usuario.
- **Sí: últimos eventos + badge "Offline" si falla un refresco.** Decisión explícita del usuario. Mismo criterio que "Disconnected" en System.
- **Sí: "Sign out" de ese navegador y email visible.** Decisión explícita del usuario.
- **No: "Disconnect calendar".** No lo eligió el usuario. Reiniciar la app ya olvida el token.
- **Sí: sin filtros de eventos.** Decisión explícita del usuario (confirmada): se ven rechazados, working location y out of office.
- **Sí: sin dependencias npm (`fetch` + `node:crypto`).** Mismo criterio que el cliente ONVIF propio. El `id_token` llega directo del token endpoint por TLS, así que alcanza con decodificarlo y validar `aud`, `iss`, `email` y `email_verified`.
- **Sí: `prompt=consent` en cada conexión desde localhost.** Sin él, Google no vuelve a entregar refresh token, y como el token vive en memoria, hace falta uno nuevo en cada arranque.
- **Sí: semana actual con rango calculado en el cliente.** La zona horaria es la del navegador, que es la que dibuja.
- **No: paginar `events.list`.** 250 eventos por calendario en una semana alcanza para una cuenta personal.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Con la pantalla de consentimiento en "Testing", Google vence el refresh token a los 7 días. | El README indica publicarla en "In production" (para uso personal no hace falta verificación; aparece el aviso "Google hasn't verified this app"). Si vence, `invalid_grant` → "Connect Google Calendar". |
| La cookie viaja por `http` en la LAN y alguien en la red podría copiarla. | Mismo nivel que el resto del dashboard en la LAN. `HttpOnly` evita robo por JS. Rotar `CALENDAR_SESSION_SECRET` invalida todas las sesiones. HTTPS va en otro spec. |
| Si se abre la PC por `127.0.0.1` en lugar de `localhost`, el redirect no coincide con el registrado. | `canConnect` exige `Host` `localhost`. Desde `127.0.0.1` se usa el flujo de dispositivo y la card indica conectar desde `localhost`. |
| `vite preview` en otro puerto que no sea 4173 o 5173 rompe el redirect. | Los 2 puertos fijos se documentan como redirect URIs. El puerto del redirect se toma del `Host`. |
| Un `Host` falso desde la LAN para hacerse pasar por localhost. | `canConnect` también exige que la IP remota sea loopback. |
| Abuso de `/device/start` desde la LAN (muchos flujos). | Máximo 5 flujos pendientes en memoria. El más viejo se descarta. |
| Muchos eventos superpuestos dejan columnas muy angostas. | Aceptado. El título se recorta con `text-overflow: ellipsis`. |
| El header de la card (email + Offline + 2 botones + toggle) no entra a 1400px. | El email se oculta por debajo de 1600px. Hay criterio de aceptación a 1400×720. |
| Al reiniciar la app sin entrar desde la PC, los dispositivos de la LAN quedan en "needs-connection". | Comportamiento elegido (token solo en memoria). El mensaje dice exactamente qué hacer. |
| La API de Google cambia los colores de referencia. | La aproximación es solo para calendarios sin `colorId` en el evento y no rompe nada si cambia. |

## Lo que **no** está en este spec

- Login para toda la app (sensores, Pomodoro, cámara, PTZ, go2rtc).
- Desconectar o revocar el calendario desde la app.
- Persistir el token del calendario.
- Logout global o invalidación de sesiones en el servidor.
- HTTPS en la LAN.
- Crear, editar o ver el detalle de eventos.
- Navegar entre días o semanas.
- Elegir calendarios o filtrar eventos desde la app.
- Paginación de eventos y barras multi-día en Week.
- QR del flujo de dispositivo y webhooks de Google.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
