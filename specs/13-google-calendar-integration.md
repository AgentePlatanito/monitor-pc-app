# 13 — Integración de Google Calendar con login de Google

**Estado:** Implementado (revisado 2026-10-16)
**Depende de:** SPEC 12
**Fecha:** 2026-10-14

**Objetivo:** Reemplazar los eventos mock de `CalendarCard` por los de los calendarios visibles de la cuenta personal de Google. El login y los eventos solo funcionan desde la PC (`localhost`), y la sesión queda guardada en disco para que sobreviva reinicios de la app.

## Revisión 2026-10-16

La primera versión (commit `fbe8802`) no convenció al usuario:

- Había que iniciar sesión de nuevo cada vez que se corría `scripts\start-all.bat`, porque el refresh token vivía solo en memoria.
- El flujo de dispositivo para la LAN agregaba un segundo cliente OAuth, una cookie de sesión y 2 estados más en la card.

Cambios de esta revisión:

- **El login y los eventos son solo de localhost.** Desde una IP (LAN o `127.0.0.1`) la card muestra un mensaje y no hay login ni eventos.
- **El refresh token se guarda en disco**, cifrado, en un archivo ignorado por git. Al reiniciar la app el calendario sigue conectado.
- **Se elimina** el flujo de dispositivo, el cliente OAuth "TVs and Limited Input devices", la cookie `lgm_cal_session` y `server/calendarSession.ts`. La "sesión" pasa a ser el token guardado.

## Por qué existe este spec

- El SPEC 12 dejó la card maquetada con `getMockCalendarEvents(weekStart)` y difirió la integración real a este spec.
- El dashboard se sirve a toda la LAN (`vite preview --host`). Los eventos son privados: nadie en la red debe verlos.
- Google no permite el login con redirect a una IP de la LAN por `http` (solo `localhost` o dominios públicos con `https`). En lugar de un segundo camino de login para la LAN, el calendario queda limitado a la PC.
- Con datos reales aparecen casos que el mock no generaba: eventos de todo el día, superposiciones y eventos que cruzan medianoche.

## Alcance

**Incluido:**

- **Plugin de Vite `server/calendarPlugin.ts`** (mismo patrón que `server/ptzPlugin.ts`):
  - Se registra en `configureServer` y `configurePreviewServer`. Funciona igual con `npm run dev` y con `npm run serve`.
  - Lee las credenciales con `loadEnv` (sin prefijo `VITE_`). Nunca llegan al bundle.
  - Sin dependencias npm nuevas: `fetch` + `node:crypto` + `node:fs`.
- **Variables de entorno (`.env.example`, solo servidor, vacías):**
  - `GOOGLE_WEB_CLIENT_ID=` y `GOOGLE_WEB_CLIENT_SECRET=`: cliente OAuth "Web application". Redirect URIs `http://localhost:5173/api/calendar/auth/callback` y `http://localhost:4173/api/calendar/auth/callback`.
  - `GOOGLE_ALLOWED_EMAIL=`: única cuenta que puede conectarse.
  - `CALENDAR_TOKEN_SECRET=`: secreto de al menos 32 caracteres para cifrar el archivo del token.
  - Se quitan `GOOGLE_DEVICE_CLIENT_ID`, `GOOGLE_DEVICE_CLIENT_SECRET` y `CALENDAR_SESSION_SECRET`.
  - Si falta cualquiera de las 4, el plugin queda en modo "no configurado" (ver `/status`). La app no se rompe.
- **Solo localhost:**
  - Un request es **local** si la IP remota es loopback (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`) **y** el `Host` es `localhost` (con cualquier puerto).
  - Hace falta el `Host` `localhost` porque es el único redirect URI que acepta Google. Desde `http://127.0.0.1:4173` la card muestra el mismo mensaje que desde la LAN, con el link a `localhost`.
  - Todas las rutas salvo `/status` responden `403 { error: 'Calendar is only available on localhost' }` si el request no es local.
- **Token guardado (lado servidor):**
  - Scopes: `openid email https://www.googleapis.com/auth/calendar.readonly`, con `access_type=offline`, `prompt=consent`, PKCE S256, `state` y `login_hint=GOOGLE_ALLOWED_EMAIL`.
  - Solo se acepta el login si el email del `id_token` coincide con `GOOGLE_ALLOWED_EMAIL` (sin distinguir mayúsculas), con `email_verified: true` y si el scope otorgado incluye `calendar.readonly`.
  - Al aceptarlo, el refresh token se guarda en memoria **y** en el archivo `.calendar-token` en la raíz del proyecto:
    - Contenido: `JSON { v: 1, iv, tag, data }` (base64), donde `data` es `JSON { email, refreshToken, savedAt }` cifrado con AES-256-GCM.
    - La clave es `scrypt(CALENDAR_TOKEN_SECRET, 'lgm-calendar-token', 32)`.
    - Se escribe a `.calendar-token.tmp` y se renombra (escritura atómica).
    - `.calendar-token` y `.calendar-token.tmp` se agregan a `.gitignore`.
  - Al arrancar el plugin, si hay configuración, se lee el archivo:
    - Si se descifra bien y `email` coincide con `GOOGLE_ALLOWED_EMAIL`, el calendario queda conectado sin pedir login.
    - Si no existe, queda desconectado.
    - Si no se puede descifrar (secreto cambiado o archivo corrupto) o el email no coincide, se registra `[calendar]` en consola y se borra el archivo. Queda desconectado.
  - El access token vive solo en memoria, se cachea hasta 60s antes de vencer y se renueva con el refresh token.
  - Si Google responde `invalid_grant` al renovar (token revocado o vencido), se borra el token de memoria y el archivo, y la card vuelve a "Sign in with Google".
  - Un nuevo login reemplaza el token y el archivo.
- **Rutas (todas bajo `/api/calendar`):**

  | Método y ruta | Quién | Qué hace |
  | --- | --- | --- |
  | `GET /status` | Cualquiera | `200 { configured, isLocal, email }`. `email` es el de la cuenta conectada, o `null` si no hay token. Si el request no es local, `email` es siempre `null`. |
  | `GET /auth/start` | Local | `302` a Google con los scopes de arriba. Guarda `state` → `{ codeVerifier, port }` en memoria por 10 min. |
  | `GET /auth/callback` | Local | Valida `state` y canjea el `code`. Si todo está bien: guarda el token (memoria + archivo) y hace `302 /`. Si falla: `302 /?calendarAuth=denied\|scope\|error` sin guardar nada. |
  | `POST /signout` | Local | Borra el token de memoria y el archivo. `204`. |
  | `GET /events?start=ISO&end=ISO` | Local | `200 CalendarEventDto[]`. Sin token: `401`. Rango inválido o mayor a 14 días: `400`. Falla de Google o de red: `502 { error }`. No configurado: `503`. |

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
  - `src/hooks/useGoogleCalendar.ts`: estado de conexión, carga y refresco.
  - Se borra `src/services/calendarMock.ts`.
- **Estados de la card (todos los textos en inglés):**

  | Estado | Cuándo | Qué muestra el cuerpo de la card |
  | --- | --- | --- |
  | `loading` | Primer `/status` o primera carga de eventos. | Spinner/texto "Loading…" |
  | `not-configured` | `configured: false`. | "Google Calendar is not configured" + "Fill the GOOGLE_* variables in .env" |
  | `local-only` | `configured: true` e `isLocal: false`. | Ícono `Lock` + "Google Calendar is only available on the PC" + "Open http://localhost:{puerto} on the PC to see your events". Sin botones. No se pide `/events`. |
  | `signed-out` | Local y `email: null`. | Botón "Sign in with Google" (→ `/auth/start`). |
  | `ready` | Local y con cuenta conectada. | Vistas Day/Week con eventos reales. |

  - `not-configured` tiene prioridad sobre `local-only`.
  - El `{puerto}` del mensaje es `window.location.port` (o se omite si está vacío).
  - Avisos de una sola vez (`calendarAuth=denied|scope|error` del callback): "This Google account isn't allowed", "Calendar permission wasn't granted" y "Sign-in failed". El parámetro se quita de la URL con `history.replaceState`.
  - Error al refrescar con eventos previos: se mantienen los últimos eventos y aparece un badge "Offline" en el header de la card (mismo estilo que `.disconnected-badge`). Se reintenta en el próximo ciclo o con el botón.
  - Error sin eventos previos: "Couldn't load events" en el cuerpo.
  - Un `401` durante un refresco lleva a `signed-out`. Un `403` lleva a `local-only`.
- **Header de la card en `ready`:**
  - A la izquierda del toggle Day/Week, en este orden: email de la cuenta en texto chico, badge "Offline" si aplica, botón de refresco (`ArrowClockwise`, gira y queda deshabilitado mientras carga) y botón "Sign out" (`SignOut`).
  - "Sign out" llama a `/signout` y pasa a `signed-out`. Desconecta el calendario de la app (borra el archivo); hay que volver a hacer "Sign in with Google".
  - En `local-only` (como en todos los estados que no son `ready`) el header muestra solo el título.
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
    - Crear el cliente OAuth "Web application" con los 2 redirect URIs y completar las 4 variables. El secreto se genera con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
    - El flujo de uso: iniciar sesión una vez desde `http://localhost:4173` en la PC. El token queda en `.calendar-token` y sobrevive reinicios. Desde otros dispositivos el calendario no está disponible. Para desconectar: "Sign out" o borrar `.calendar-token`.
  - `CLAUDE.md`: actualizar el párrafo del Calendar card (ya no es mock, solo localhost) y mencionar `server/calendarPlugin.ts` y `.calendar-token`.

**No incluido (fuera de este spec):**

- Ver el calendario desde la LAN (con cualquier tipo de login).
- Bloquear con login toda la app: sensores, Pomodoro, cámara, `/api/ptz` y el proxy de go2rtc siguen sin login.
- Revocar el token en Google desde la app ("Sign out" solo lo borra localmente).
- Guardar el token en el Administrador de credenciales de Windows (DPAPI) u otro almacén del sistema.
- HTTPS en la LAN.
- Crear, editar o borrar eventos, y ver el detalle de un evento al hacer clic.
- Navegar a otros días o semanas.
- Elegir calendarios desde la app (se usa la visibilidad de Google Calendar).
- Filtrar rechazados, working location u out of office.
- Paginación de `events.list` (más de 250 eventos por calendario en una semana).
- Barras de eventos de varios días que crucen columnas en Week.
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
  | 'loading' | 'not-configured' | 'local-only' | 'signed-out' | 'ready';

export type CalendarNotice = 'denied' | 'scope' | 'error';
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
  isLocal: boolean;      // IP loopback + Host localhost
  email: string | null;  // cuenta conectada; siempre null si !isLocal
}
```

```ts
// src/hooks/useGoogleCalendar.ts
export function useGoogleCalendar(weekStart: Date): {
  status: CalendarStatus;
  email: string | null;
  events: CalendarEvent[];
  isRefreshing: boolean;
  isOffline: boolean;        // falló el último refresco y hay eventos previos
  loadError: boolean;        // falló la carga y no hay eventos previos
  notice: CalendarNotice | null;
  signIn: () => void;        // redirect a /api/calendar/auth/start
  refresh: () => void;
  signOut: () => void;
};
```

```ts
// src/services/calendarLayout.ts (funciones puras)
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
// src/constants/calendar.ts
export const CALENDAR_REFRESH_INTERVAL_MS = 3_600_000;
export const CALENDAR_NOW_TICK_MS = 60_000;
export const HOUR_HEIGHT_PX = 60;
export const MIN_EVENT_HEIGHT_PX = 20;
```

Estado del servidor (`server/calendarPlugin.ts`):

```ts
// En memoria; refreshToken y email también en .calendar-token (cifrado)
let calendarToken: { email: string; refreshToken: string; accessToken: string | null; accessTokenExpiresAt: number } | null;
const pendingAuthStates: Map<string, { codeVerifier: string; port: string; expiresAt: number }>;
```

Archivos de servidor:

- `server/calendarPlugin.ts` (rutas y chequeo de request local).
- `server/calendarTokenStore.ts` — **NUEVO**: `loadToken()`, `saveToken()` y `deleteToken()` del archivo `.calendar-token`, con AES-256-GCM.
- `server/googleOAuth.ts` (PKCE, URL de auth, canje de code, refresh, decodificar `id_token`). Se quitan las funciones del flujo de dispositivo.
- `server/googleCalendarApi.ts` (calendarList, events, colores, DTO). Sin cambios.
- `server/calendarSession.ts` — **SE BORRA**.

Clases CSS en `src/App.css`: `.bg-lavender`, `.bg-banana`, `.bg-tangerine`, `.bg-graphite`, `.bg-blueberry`, `.bg-basil`, `.cal-allday`, `.week-allday`, `.allday-chip`, `.cal-now-line`, `.cal-account`, `.cal-email`, `.cal-icon-btn`, `.cal-offline-badge`, `.cal-state` (contenedor de los estados no `ready`). Se quita `.cal-device-code`.

## Plan de implementación

Los pasos parten de lo ya implementado en `fbe8802`. Layout, colores, eventos del servidor y tiempo vivo no cambian.

1. **Variables y `.gitignore`.**
   - `.env.example`: dejar `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_WEB_CLIENT_SECRET`, `GOOGLE_ALLOWED_EMAIL` y `CALENDAR_TOKEN_SECRET`, con los comentarios actualizados (4 variables).
   - `.gitignore`: agregar `.calendar-token` y `.calendar-token.tmp`.
2. **Almacén del token.**
   - Crear `server/calendarTokenStore.ts` con cifrado AES-256-GCM, escritura atómica y borrado.
   - Prueba: `saveToken` y después `loadToken` devuelven lo mismo. Con otro secreto, `loadToken` devuelve `null` y borra el archivo.
3. **Plugin solo localhost.**
   - Renombrar `canConnect` a `isLocalRequest` y aplicarlo a todas las rutas salvo `/status` (`403` si no es local).
   - `/status` devuelve `{ configured, isLocal, email }`.
   - Al arrancar, cargar el token del archivo. En `/auth/callback` guardarlo, en `/signout` y en `invalid_grant` borrarlo.
   - Quitar `/device/start`, `/device/poll`, la cookie y `server/calendarSession.ts`. `/events` deja de mirar la cookie y devuelve `401` si no hay token.
   - Quitar el flujo de dispositivo de `server/googleOAuth.ts`.
   - Prueba: `curl http://localhost:4173/api/calendar/status` da `isLocal: true`. Desde otro equipo, `curl http://<ip-pc>:4173/api/calendar/events?...` da `403`.
4. **Cliente.**
   - Actualizar `CalendarStatus`, `CalendarNotice` y `CalendarStatusDto`.
   - `src/services/calendarApi.ts`: quitar `deviceStart` y `devicePoll`.
   - `useGoogleCalendar`: quitar el flujo de dispositivo y `needs-connection`, agregar `local-only` (sin pedir `/events`) y manejar `403`.
   - `CalendarCard`: renderizar `local-only`, quitar `device-pending` y `needs-connection`, y quitar `.cal-device-code` de `src/App.css`.
   - Prueba: `npm run build` y `npm run lint` pasan.
5. **Prueba de punta a punta.**
   - Login en `http://localhost:4173`, `stop-all.bat` + `start-all.bat`, y la card muestra los eventos sin pedir login.
   - Desde el celular en `http://<ip-pc>:4173`, la card muestra el mensaje de `local-only`.
6. **Documentación.** Actualizar la sección "Google Calendar" del `README.md` y el párrafo del Calendar card en `CLAUDE.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] `package.json` no tiene dependencias nuevas.
- [ ] Ningún `GOOGLE_*` ni `CALENDAR_TOKEN_SECRET` aparece en `dist/` después de `npm run build`.
- [ ] No existen `src/services/calendarMock.ts` ni `server/calendarSession.ts`, ni rutas `/device/*`.
- [ ] Con alguna de las 4 variables vacía, la card muestra "Google Calendar is not configured" y el resto de la app funciona.
- [ ] En `http://localhost:4173`, sin token, la card muestra "Sign in with Google". Al completar el login con el email permitido, se ven los eventos reales de la semana.
- [ ] **Después de `stop-all.bat` + `start-all.bat`, `http://localhost:4173` muestra los eventos sin volver a iniciar sesión.**
- [ ] Después de conectar existe `.calendar-token` en la raíz, su contenido no tiene el refresh token en texto plano y `git status` no lo muestra.
- [ ] Cambiar `CALENDAR_TOKEN_SECRET` y reiniciar: la card vuelve a "Sign in with Google" y el archivo viejo se borra.
- [ ] Loguearse con otra cuenta de Google muestra "This Google account isn't allowed", no muestra eventos y no crea ni reemplaza `.calendar-token`.
- [ ] Destildar el permiso de calendario en la pantalla de consentimiento muestra "Calendar permission wasn't granted".
- [ ] Desde otro dispositivo de la LAN (`http://<ip-pc>:4173`), la card muestra "Google Calendar is only available on the PC", sin botón de login, aunque la PC tenga el calendario conectado.
- [ ] Desde `http://127.0.0.1:4173` en la PC se ve el mismo mensaje.
- [ ] Desde la LAN, `GET /api/calendar/events?...`, `GET /api/calendar/auth/start` y `POST /api/calendar/signout` responden `403`, y `/status` devuelve `email: null`.
- [ ] "Sign out" vuelve a "Sign in with Google", borra `.calendar-token` y, tras reiniciar la app, sigue pidiendo login.
- [ ] Revocar el acceso de la app en la cuenta de Google y refrescar: la card vuelve a "Sign in with Google" y se borra `.calendar-token`.
- [ ] El header muestra el email conectado.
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
- [ ] System, Focus y Camera funcionan igual que antes, sin login, desde localhost y desde la LAN.

## Decisiones tomadas y descartadas

- **Sí: login y eventos solo en localhost.** Decisión explícita del usuario (revisión 2026-10-16): "que el login solo funcione en localhost, si entras con IP que salga un mensaje".
- **Sí: desde la LAN no se ven eventos, ni siquiera con la PC conectada.** Mantiene la regla original de que nadie en la red vea los eventos, sin necesitar un login en cada dispositivo.
- **No: flujo de dispositivo para la LAN.** Se quitó en la revisión: era un segundo cliente OAuth, una cookie y 2 estados más para un caso que el usuario no quiere.
- **Sí: el refresh token se guarda en disco (`.calendar-token`).** Decisión explícita del usuario (revisión 2026-10-16): "que en local se guarde la sesión para que permanezca", porque cada `start-all.bat` pedía login. Reemplaza la decisión anterior de token solo en memoria.
- **Sí: el archivo va cifrado con AES-256-GCM y una clave del `.env`.** Si se copia o se sube por error solo el archivo, no sirve sin el `.env`. No protege si alguien tiene ambos (ver riesgos).
- **No: Administrador de credenciales de Windows (DPAPI).** Exigiría una dependencia nativa o llamar a PowerShell. El archivo cifrado alcanza para una PC personal.
- **Sí: sin cookie de sesión.** Con todo limitado a localhost, la sesión es el token guardado: hay una sola cuenta y una sola PC. "Sign out" desconecta la app entera.
- **Sí: exigir `Host` `localhost` además de IP loopback.** El redirect URI registrado en Google es `localhost`, y la IP loopback evita que alguien de la LAN falsifique el `Host`.
- **No: login de Google directo en el navegador (Google Identity Services).** Google no acepta orígenes `http` con IP de LAN, y el token de calendario quedaría en el navegador.
- **No: service account ni URL iCal secreta.** El usuario eligió OAuth. La service account no ve los colores de la lista del usuario, y el ICS no trae colores y obliga a expandir RRULE.
- **Sí: solo `GOOGLE_ALLOWED_EMAIL` puede conectarse.** Decisión explícita del usuario.
- **Sí: el login bloquea solo la card de calendario.** Decisión explícita del usuario. Bloquear toda la app (incluido `/api/ptz` y go2rtc) es otro spec.
- **Sí: calendarios visibles (`selected: true`).** Decisión explícita del usuario. La visibilidad se controla desde Google Calendar.
- **Sí: 11 colores de Google y el color del calendario aproximado al más cercano.** Decisión explícita del usuario. Mantiene la paleta neón del mockup.
- **No: hex real inline.** Rompería la paleta del mockup.
- **Sí: todo el día, superposiciones en columnas, cruce de medianoche y línea de hora actual.** Decisión explícita del usuario. El SPEC 12 los difirió a este spec.
- **Sí: refresco al montar, cada 1 hora y con botón manual.** Decisión explícita del usuario.
- **Sí: últimos eventos + badge "Offline" si falla un refresco.** Decisión explícita del usuario. Mismo criterio que "Disconnected" en System.
- **Sí: email visible y "Sign out".** Decisión explícita del usuario. Ahora "Sign out" borra el token guardado.
- **Sí: sin filtros de eventos.** Decisión explícita del usuario (confirmada): se ven rechazados, working location y out of office.
- **Sí: sin dependencias npm (`fetch` + `node:crypto` + `node:fs`).** Mismo criterio que el cliente ONVIF propio. El `id_token` llega directo del token endpoint por TLS, así que alcanza con decodificarlo y validar `aud`, `iss`, `email` y `email_verified`.
- **Sí: `prompt=consent` en cada login.** Garantiza que Google entregue un refresh token nuevo. Con el token guardado, el login pasa a ser algo de una sola vez.
- **Sí: semana actual con rango calculado en el cliente.** La zona horaria es la del navegador, que es la que dibuja.
- **No: paginar `events.list`.** 250 eventos por calendario en una semana alcanza para una cuenta personal.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Alguien con acceso a la carpeta del proyecto copia `.calendar-token` y `.env` y lee el calendario. | Aceptado: es la PC personal del usuario. El scope es solo lectura. Revocar el acceso en la cuenta de Google (Seguridad → Apps de terceros) invalida el token. |
| `.calendar-token` termina en git. | Está en `.gitignore` y va cifrado. Hay criterio de aceptación con `git status`. |
| Con la pantalla de consentimiento en "Testing", Google vence el refresh token a los 7 días. | El README indica publicarla en "In production" (para uso personal no hace falta verificación; aparece el aviso "Google hasn't verified this app"). Si vence, `invalid_grant` → se borra el archivo y aparece "Sign in with Google". |
| Se cambia `CALENDAR_TOKEN_SECRET` y el archivo ya no se puede leer. | Se borra el archivo, se registra `[calendar]` en consola y se pide login. No rompe la app. |
| Un corte durante la escritura deja el archivo a medias. | Escritura atómica (`.tmp` + rename). Si igual queda corrupto, se trata como secreto cambiado. |
| Si se abre la PC por `127.0.0.1` en lugar de `localhost`, el redirect no coincide con el registrado. | Se trata como no local y la card indica abrir `http://localhost:{puerto}`. |
| `vite preview` en otro puerto que no sea 4173 o 5173 rompe el redirect. | Los 2 puertos fijos se documentan como redirect URIs. El puerto del redirect se toma del `Host`. |
| Un `Host` falso desde la LAN para hacerse pasar por localhost. | El request local también exige que la IP remota sea loopback. |
| Un proceso de la misma PC puede leer `/api/calendar/events` sin login. | Aceptado: ya tiene acceso al `.env` y al archivo del token. |
| Muchos eventos superpuestos dejan columnas muy angostas. | Aceptado. El título se recorta con `text-overflow: ellipsis`. |
| El header de la card (email + Offline + 2 botones + toggle) no entra a 1400px. | El email se oculta por debajo de 1600px. Hay criterio de aceptación a 1400×720. |
| La API de Google cambia los colores de referencia. | La aproximación es solo para calendarios sin `colorId` en el evento y no rompe nada si cambia. |

## Lo que **no** está en este spec

- Calendario desde la LAN.
- Login para toda la app (sensores, Pomodoro, cámara, PTZ, go2rtc).
- Revocar el token en Google desde la app.
- Guardar el token en un almacén del sistema (DPAPI).
- HTTPS en la LAN.
- Crear, editar o ver el detalle de eventos.
- Navegar entre días o semanas.
- Elegir calendarios o filtrar eventos desde la app.
- Paginación de eventos y barras multi-día en Week.
- Webhooks de Google.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
