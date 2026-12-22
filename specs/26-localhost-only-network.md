# 26 — Dashboard solo en localhost: sin exposición a la LAN

**Estado:** Implementado
**Depende de:** SPEC 08, SPEC 09, SPEC 13, SPEC 15, SPEC 17, SPEC 18, SPEC 19, SPEC 25
**Fecha:** 2026-12-22

**Objetivo:** Hacer que el dashboard, sus rutas de servidor y el video de la cámara solo sean accesibles desde un navegador en la propia PC (`http://localhost`), sin nada escuchando en la LAN.

## Por qué existe este spec

La auditoría del proyecto (§3.1, "Exposición sin autenticación de Cámara y Lista de Apps en LAN") detectó que, por `host: true` en `vite.config.ts`, cualquier dispositivo de la misma red Wi-Fi/LAN alcanza el servidor en `0.0.0.0:4173` / `0.0.0.0:5173`:

1. `/api/ptz/move`, `/stop` y `/home` solo exigen `isSameOriginPost`. Esa función devuelve `true` cuando la petición no trae `Sec-Fetch-Site` ni `Origin`, que es lo normal en `curl` o en un script de Python. Cualquier equipo de la red puede mover la cámara físicamente.
2. `readJsonBody` de `server/ptzPlugin.ts` concatena chunks sin límite. Un cuerpo enorme puede agotar la RAM del proceso Node.
3. `/api/apps/list` y `/api/apps/icon/<id>` responden a cualquier IP y revelan qué programas tiene la PC.
4. El proxy `/go2rtc/api/webrtc` responde a la LAN, y go2rtc escucha el media WebRTC en `:8555` en todas las interfaces. Cualquiera puede ver el video.
5. La documentación (`docs/setup/sensores.md`, `docs/setup/camara.md`, `.env.example`, README) recomienda usar la IP de la PC y abrir los puertos 8085 y 8555 en el firewall.

El uso real es un dashboard en una pantalla del propio PC. No hace falta acceso desde otros dispositivos. Por eso se cierra todo a loopback y se quita la UI que solo existía para el caso LAN.

## Alcance

**Incluido:**

- **Bind a loopback (`vite.config.ts`):**
  - `server.host: '127.0.0.1'` y `preview.host: '127.0.0.1'` en lugar de `host: true`.
  - Los puertos siguen siendo 5173 (dev) y 4173 (preview).
  - Se actualiza el comentario del archivo (ya no dice "expose on the local network").
- **Guard global (`server/localhostOnlyPlugin.ts`, nuevo):**
  - Un plugin `localhostOnlyPlugin()` que va **primero** en el array `plugins` y monta su middleware en `configureServer` y en `configurePreviewServer`, antes de los middlewares internos de Vite (estáticos y proxy `/go2rtc`).
  - Para cada petición HTTP:
    - Peer no loopback (`req.socket.remoteAddress` fuera de `127.0.0.1`, `::1`, `::ffff:127.0.0.1`) → `403` texto plano `Only available on this PC`.
    - `Host` con hostname `127.0.0.1` → `308` con `Location: http://localhost:<puerto><url original>` (misma ruta y query).
    - `Host` con hostname distinto de `localhost` → `403` texto plano `Only available on http://localhost`.
    - En otro caso → `next()`.
  - Reutiliza `isLoopbackAddress` y `hostname` de `server/localRequest.ts`, que pasan a exportarse.
- **Guards por ruta (defensa en profundidad):**
  - `server/ptzPlugin.ts`:
    - `isLocalRequest` antes de `isSameOriginPost` → `403 { error: 'Camera control is only available on the PC' }`.
    - `readJsonBody` con `MAX_BODY_BYTES = 1024`. Si se supera, deja de leer y responde `413 { error: 'Body too large' }`.
  - `server/launcherPlugin.ts`:
    - `/api/apps/list` y `/api/apps/icon/<id>` exigen `isLocalRequest` → `403 { error: 'Only available on the PC' }`, igual que `/running` y `/launch`.
  - `server/calendarPlugin.ts`:
    - `/api/calendar/status` deja de ser la excepción y exige `isLocalRequest` como el resto de rutas (`403`).
  - `server/localRequest.ts`: se actualiza el comentario de cabecera (todas las rutas son localhost; el PTZ ya no responde a la LAN).
- **go2rtc solo en loopback (`go2rtc.yaml`):**
  - `webrtc.listen: "127.0.0.1:8555"`.
  - Se actualizan los comentarios (ya no dice "open to the LAN").
  - Si con eso el navegador de la PC no negocia ICE, se añade `webrtc.candidates: ["127.0.0.1:8555"]` (ver Riesgos).
- **Quitar la UI y los DTO pensados para la LAN:**
  - Launcher:
    - `LauncherListDto` (`server/launcherPlugin.ts` y `src/types/launcher.ts`) pierde `canLaunch`: queda `{ status: 'ok'; groups: LauncherItemDto[][] }`.
    - `src/components/AppDock.tsx`: se quitan `LAN_TOOLTIP`, la prop `canLaunch` de `AppButton` y la condición `disabled={!canLaunch || …}` (queda `disabled={isPending}`). El tooltip es siempre `app.name`.
    - `useRunningApps` se habilita con `list?.status === 'ok'`. Se actualiza su comentario.
    - Se actualizan los comentarios de `src/services/launcherApi.ts` y `src/hooks/useRunningApps.ts`.
  - Calendar y Tasks:
    - `CalendarStatusDto` (`src/services/calendarApi.ts` y el `sendJson` de `/status`) pierde `isLocal`. `email` y `tasksGranted` dejan de condicionarse a `isLocal`.
    - Se quita el estado `'local-only'` de `src/types/calendar.ts` y `src/types/tasks.ts`.
    - Se quitan las ramas `!session.isLocal` y `error.status === 403 → 'local-only'` de `src/hooks/useGoogleCalendar.ts` y `src/hooks/useGoogleTasks.ts`. Un `403` cae en el manejo de error genérico que ya existe.
    - Se quita el `case 'local-only'` de `CalendarCard.tsx` y `TasksCard.tsx` ("… is only available on the PC").
  - Notes:
    - Se quita `'local-only'` de `NotesStatus` (`src/types/notes.ts`), la rama `403 → 'local-only'` de `src/hooks/useNotionNotes.ts` y el `case 'local-only'` de `NotesCard.tsx`.
  - Se ajustan los comentarios de `src/services/calendarApi.ts`, `tasksApi.ts` y `notesApi.ts` ("403 not localhost") si dejan de describir el comportamiento real.
  - Los imports que queden sin uso (por ejemplo `Lock` de Phosphor) se eliminan.
- **Documentación:**
  - `CLAUDE.md`, regla "POST same-origin": quitar "El PTZ responde a la LAN, pero solo same-origin" y añadir que el servidor escucha solo en `127.0.0.1` y redirige `127.0.0.1` → `localhost`.
  - `CLAUDE.md`, regla "Rutas solo localhost": pasa a cubrir todas las rutas (`localhostOnlyPlugin` global + guards por ruta, incluidos PTZ y la lista e íconos de apps).
  - README:
    - El diagrama Mermaid ya no muestra rutas abiertas a la LAN.
    - La nota "🔒 Solo localhost" (sin la excepción de `/api/calendar/status`).
    - El checklist de cámara pierde "Para verla desde la LAN: abrir el puerto 8555".
    - La sección "Seguridad y privacidad" dice que todo escucha solo en loopback y quita "Sin control de acceso a la cámara en la LAN" y "No expongas el puerto fuera de tu red".
  - `docs/setup/camara.md`:
    - Se quita la sección de abrir 8555 en el firewall y el aviso "Sin control de acceso".
    - Se añade cómo listar y borrar reglas de entrada antiguas para 8555 (PowerShell como administrador: `Get-NetFirewallPortFilter | Where-Object LocalPort -eq 8555 | Get-NetFirewallRule` y `Remove-NetFirewallRule`).
  - `docs/setup/sensores.md`:
    - `VITE_SENSOR_API_URL` siempre `http://localhost:8085/data.json`.
    - Se quita la indicación de usar la IP de la PC y abrir 8085.
    - Se añade un aviso: el web server de LHM escucha en todas las interfaces, así que no hay que abrir 8085 en el firewall. Se incluyen los mismos comandos para borrar una regla antigua de 8085.
  - `docs/setup/google.md`, `docs/setup/notion.md` y `docs/setup/app-dock.md`: se quitan las menciones a "otro dispositivo de la LAN" y al mensaje "only available on the PC". Se indica que `http://127.0.0.1:<puerto>` redirige a `localhost`.
  - `docs/setup/monitor-bat.md`: se actualiza la nota "Se usa `localhost` y no la IP…".
  - `docs/architecture/camara.md`: diagrama (`:8555` solo loopback), `webrtc.listen`, la sección del PTZ (solo localhost, límite de 1 KB) y la de riesgos.
  - `docs/architecture/app-dock.md`: sin `canLaunch` ni el estado LAN. `/list` e `/icon` son solo localhost.
  - `docs/architecture/calendario.md`: `/status` ya no es excepción, y se quitan el estado `local-only` y el campo `isLocal`.
  - `docs/architecture/tareas.md` y `docs/architecture/notas.md`: se quita el estado `local-only` si aparece.
  - `.env.example`: el comentario de `VITE_SENSOR_API_URL` ya no sugiere usar la IP de la PC.
- **Índice:** fila del spec 26 en `specs/README.md`.

**Fuera de alcance (para specs futuros):**

- Acceso desde la LAN con autenticación (PIN en `.env` + cookie `HttpOnly; SameSite=Strict`). Si llega, es otro spec.
- Una variable opt-in para volver a exponer el dashboard en la LAN.
- Proxy `/api/sensors` en servidor con autodescubrimiento de sensores (auditoría §3.2).
- Cambiar la escucha del web server de LibreHardwareMonitor o crear reglas de firewall desde `monitor.ps1`. LHM se cubre solo con documentación.
- Borrar automáticamente reglas de firewall antiguas.
- Endurecer `isSameOriginPost` para peticiones sin `Origin` ni `Sec-Fetch-Site`. Con todo en loopback, quien las envía ya es un proceso de la PC.
- Extraer `server/httpUtils.ts` o unificar los `readJsonBody` (auditoría §5).
- El resto de hallazgos de la auditoría (Notion, `useAnimatedNumber`, barras de System, accesibilidad, etc.).

## Modelo de datos

No hay estructuras nuevas. Cambian tres tipos existentes.

```ts
// server/launcherPlugin.ts y src/types/launcher.ts
type LauncherListDto =
  | { status: 'ok'; groups: LauncherItemDto[][] } // sin canLaunch
  | /* resto de variantes sin cambios */;

// src/services/calendarApi.ts — GET /api/calendar/status
interface CalendarStatusDto {
  configured: boolean;
  email: string | null;    // ya no depende de isLocal
  tasksGranted: boolean;
  // isLocal: eliminado
}

// src/types/calendar.ts, src/types/tasks.ts, src/types/notes.ts
// Se elimina el miembro 'local-only' de cada unión de estado.
```

Convenciones:

- Respuestas del guard global: texto plano (`Content-Type: text/plain; charset=utf-8`). No pasan por las rutas JSON.
- Redirección: `308` (conserva el método y el cuerpo) hacia `http://localhost:<puerto>`. El puerto se toma del `Host` original.

## Archivos

- **Nuevos:**
  - `server/localhostOnlyPlugin.ts`: guard global (403 / 308).
  - `specs/26-localhost-only-network.md` (este archivo).
- **Modificados:**
  - `vite.config.ts`: `host: '127.0.0.1'` en `server` y `preview`; `localhostOnlyPlugin()` primero en `plugins`.
  - `server/localRequest.ts`: exportar `isLoopbackAddress` y `hostname`; comentario de cabecera.
  - `server/ptzPlugin.ts`: `isLocalRequest` y `MAX_BODY_BYTES = 1024` con `413`.
  - `server/launcherPlugin.ts`: `/list` e `/icon` solo localhost; `listDto` sin `canLaunch`.
  - `server/calendarPlugin.ts`: `/status` solo localhost y sin `isLocal`.
  - `go2rtc.yaml`: `webrtc.listen: "127.0.0.1:8555"` y comentarios.
  - `src/types/launcher.ts`, `src/types/calendar.ts`, `src/types/tasks.ts`, `src/types/notes.ts`.
  - `src/services/calendarApi.ts`, `src/services/launcherApi.ts`, `src/services/tasksApi.ts`, `src/services/notesApi.ts` (comentarios y tipos).
  - `src/hooks/useGoogleCalendar.ts`, `src/hooks/useGoogleTasks.ts`, `src/hooks/useNotionNotes.ts`, `src/hooks/useRunningApps.ts`.
  - `src/components/AppDock.tsx`, `src/components/CalendarCard.tsx`, `src/components/TasksCard.tsx`, `src/components/NotesCard.tsx`.
  - `CLAUDE.md`, `README.md`, `.env.example`.
  - `docs/setup/camara.md`, `docs/setup/sensores.md`, `docs/setup/google.md`, `docs/setup/notion.md`, `docs/setup/app-dock.md`, `docs/setup/monitor-bat.md`.
  - `docs/architecture/camara.md`, `docs/architecture/app-dock.md`, `docs/architecture/calendario.md`, `docs/architecture/tareas.md`, `docs/architecture/notas.md`.
  - `specs/README.md`: fila del spec 26.
- **Sin cambios:** `scripts/start-go2rtc.mjs`, `server/notesPlugin.ts` y `server/tasksRoutes.ts` (ya son solo localhost).
- **Modificados durante la implementación (no previstos en el spec):**
  - `scripts/monitor.ps1`: arrancaba `vite preview --host`, y el flag de la línea de comandos pisa `preview.host` de `vite.config.ts` (el 4173 seguía en `::`). Se quita `--host`; el resto del script no cambia (ya abre `http://localhost:4173` y comprueba los puertos con `Get-NetTCPConnection`, que también ve sockets en `127.0.0.1`).
  - `src/App.css`: se eliminan las reglas muertas `.app-btn:disabled:not(.is-pending)` (solo existían para `canLaunch: false`) y `.cal-state-icon` (solo la usaba el ícono `Lock` de los estados `local-only`).
  - `src/components/AppFolder.tsx`: comentarios que hablaban de programas deshabilitados desde la LAN.
  - `go2rtc.yaml`: se aplicó la mitigación prevista, `webrtc.candidates: ["127.0.0.1:8555"]`. Sin ella go2rtc ofrecía como candidatos ICE las IPs de la LAN, donde ya no escucha, y Camera no conectaba.

## Plan de implementación

1. **Bind a loopback.** Cambiar `host: true` por `host: '127.0.0.1'` en `server` y `preview` de `vite.config.ts`. Prueba manual: `npm run dev` y `npm run preview` imprimen solo `http://127.0.0.1:<puerto>`; desde otro dispositivo de la red, `http://<IP-de-la-PC>:4173` no conecta.
2. **Guard global.** Exportar `isLoopbackAddress` y `hostname` de `server/localRequest.ts`, crear `server/localhostOnlyPlugin.ts` y registrarlo primero en `plugins`. Prueba manual: `http://127.0.0.1:4173/?x=1` redirige a `http://localhost:4173/?x=1`; `curl -H "Host: evil.test" http://127.0.0.1:4173/` responde `403`.
3. **PTZ.** Añadir `isLocalRequest` y el límite de 1 KB a `server/ptzPlugin.ts`. Prueba manual: los botones PTZ de Camera siguen moviendo la cámara; un POST de 2 KB con `curl` a `http://localhost:4173/api/ptz/move` responde `413`.
4. **Launcher solo localhost y sin `canLaunch`.** Guardar `/list` e `/icon` con `isLocalRequest`, quitar `canLaunch` del DTO, de `src/types/launcher.ts`, de `AppDock.tsx` y de `useRunningApps`. Prueba manual: el App dock lanza programas y muestra el indicador de abierto como antes.
5. **Calendar `/status` y estado `local-only` de Calendar y Tasks.** Guardar `/status`, quitar `isLocal` del DTO y eliminar `'local-only'` de los tipos, hooks y cards de Calendar y Tasks. Prueba manual: Home muestra el calendario y Tasks las tres listas con la sesión de Google existente.
6. **Estado `local-only` de Notes.** Eliminar `'local-only'` de `NotesStatus`, `useNotionNotes.ts` y `NotesCard.tsx`, junto con los imports sin uso. Prueba manual: Notes carga, crea y edita notas.
7. **go2rtc en loopback.** `webrtc.listen: "127.0.0.1:8555"` en `go2rtc.yaml`. Prueba manual: reiniciar go2rtc (`scripts\monitor.bat restart`) y la vista Camera muestra video y audio. Si ICE no conecta, añadir `webrtc.candidates: ["127.0.0.1:8555"]` y repetir.
8. **Documentación de arquitectura y `CLAUDE.md`.** Actualizar `CLAUDE.md` y las guías de `docs/architecture/` listadas en Archivos.
9. **Documentación de instalación.** Actualizar el README, `.env.example` y las guías de `docs/setup/` listadas, incluidos los comandos para borrar reglas antiguas de firewall de 8555 y 8085. Añadir la fila del spec 26 a `specs/README.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores ni warnings.
- [ ] `package.json` no suma dependencias.
- [ ] Con `scripts\monitor.bat start` corriendo, `Get-NetTCPConnection -State Listen -LocalPort 4173,8555,1984,8554` solo muestra `LocalAddress` `127.0.0.1`.
- [ ] Con `npm run dev` corriendo, `Get-NetTCPConnection -State Listen -LocalPort 5173` solo muestra `127.0.0.1`.
- [ ] Desde otro dispositivo de la red, `http://<IP-de-la-PC>:4173` no conecta.
- [ ] Abrir `http://127.0.0.1:4173/` en la PC termina en `http://localhost:4173/` y el dashboard funciona entero (Calendar, Tasks, Notes, App dock, Camera).
- [ ] `curl -i -H "Host: example.com" http://127.0.0.1:4173/` responde `403`.
- [ ] `curl -i -H "Host: example.com" http://127.0.0.1:4173/go2rtc/api/webrtc` responde `403` (el guard global cubre el proxy).
- [ ] `curl -i -X POST -H "Host: example.com" http://127.0.0.1:4173/api/ptz/stop` responde `403`.
- [ ] Un POST a `http://localhost:4173/api/ptz/move` con un cuerpo JSON de más de 1024 bytes responde `413` y la cámara no se mueve.
- [ ] En Camera, los botones y atajos PTZ siguen moviendo la cámara, y el video y el audio se reproducen.
- [ ] `GET /api/apps/list` y `GET /api/apps/icon/<id>` con un `Host` distinto de `localhost` responden `403` (probado con `curl -H "Host: …"` o llamando al handler sin pasar por el guard global).
- [ ] `GET http://localhost:4173/api/calendar/status` devuelve `{ configured, email, tasksGranted }` sin el campo `isLocal`.
- [ ] `GET http://localhost:4173/api/apps/list` devuelve `{ status: 'ok', groups }` sin el campo `canLaunch`.
- [ ] Una búsqueda de `local-only`, `canLaunch`, `LAN_TOOLTIP` e `isLocal:` en `src/` y `server/` no devuelve resultados.
- [ ] Una búsqueda de `only available on the PC` en `src/` no devuelve resultados.
- [ ] Una búsqueda de `host: true` en `vite.config.ts` no devuelve resultados.
- [ ] `go2rtc.yaml` no contiene ninguna directiva `listen` sin IP (`":…"`).
- [ ] El App dock lanza un programa y muestra su indicador de abierto.
- [ ] Ningún archivo de `README.md`, `docs/` ni `.env.example` recomienda abrir los puertos 4173, 5173, 8085 u 8555 en el firewall ni usar la IP de la PC para abrir el dashboard.
- [ ] `docs/setup/camara.md` y `docs/setup/sensores.md` incluyen los comandos para listar y borrar reglas de entrada antiguas de 8555 y 8085.
- [ ] `CLAUDE.md` sigue en ≤ 8 KB y no menciona que el PTZ responda a la LAN.
- [ ] `specs/README.md` tiene la fila del spec 26.

## Decisiones tomadas y descartadas

- **Sí: bind a `127.0.0.1` explícito.** Elección del usuario. Es determinista. Chrome y Edge resuelven `localhost` y caen a `127.0.0.1` si `::1` no responde. El redirect URI de Google sigue siendo `localhost`.
- **No: `host: 'localhost'` (default de Vite).** Node resuelve `localhost` según el SO (`::1` o `127.0.0.1`), y eso es menos predecible.
- **Sí: redirigir `127.0.0.1` → `localhost` con `308`.** Elección del usuario. Deja un único origen, así que `localStorage` (Pomodoro, orden de notas, refresh rate) no se parte entre dos orígenes, y las rutas que exigen `Host: localhost` funcionan. `[::1]` no aplica porque el servidor no escucha en IPv6.
- **No: aceptar `127.0.0.1` como `Host` local en `isLocalRequest`.** Partiría `localStorage` en dos orígenes.
- **Sí: guard global más guards por ruta.** Elección del usuario. El global cubre estáticos y el proxy `/go2rtc`. Los guards por ruta protegen si algún día alguien vuelve a abrir el host. El chequeo de `Host` también corta el DNS rebinding.
- **Sí: quitar la UI y los campos pensados para la LAN (`canLaunch`, `isLocal`, `'local-only'`).** Elección del usuario. Con el servidor en loopback esas ramas son código muerto. Un `403` inesperado cae en el error genérico de cada card.
- **No: opt-in para volver a la LAN (`MONITOR_LAN=1`).** Elección del usuario. Obligaría a mantener las dos rutas de código. El acceso remoto, si llega, irá en otro spec y con autenticación.
- **Sí: `webrtc.listen` de go2rtc en `127.0.0.1:8555`.** Elección del usuario. Ya no hay navegadores remotos que necesiten el puerto.
- **Sí: límite de 1 KB y `413` en el PTZ.** Elección del usuario. Un cuerpo de PTZ real ocupa unas decenas de bytes. Usa el mismo patrón `MAX_BODY_BYTES` que Notes, Tasks y el launcher.
- **Sí: LibreHardwareMonitor solo con documentación.** Elección del usuario. El puerto 8085 lo abre LHM, no la app. La guía deja `VITE_SENSOR_API_URL` en `localhost` y advierte que no se abra el firewall.
- **No: regla de firewall desde `monitor.ps1`.** Exige elevación y toca el sistema fuera del proyecto.
- **No: proxy `/api/sensors` en este spec.** Es un cambio grande (autodescubrimiento, DTO) que merece su propio spec (auditoría §3.2).
- **Sí: comandos en la documentación para borrar reglas antiguas de firewall (8555, 8085).** Elección del usuario. No se toca el sistema automáticamente.
- **No: endurecer `isSameOriginPost` para peticiones sin `Origin`.** Con el servidor en loopback, quien envía esas peticiones ya es un proceso local con acceso a la PC.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Con `webrtc.listen: "127.0.0.1:8555"`, go2rtc no ofrece un candidato ICE que el navegador acepte y Camera queda en `connecting` / `offline` | El paso 7 lo prueba de forma aislada. Si falla, se añade `webrtc.candidates: ["127.0.0.1:8555"]`. El resto de pasos no depende de este. |
| Un middleware de plugin no corre antes del proxy `/go2rtc` de Vite y el guard global no cubre el proxy | Los middlewares montados directamente en `configureServer` / `configurePreviewServer` corren antes que los internos de Vite. Un criterio de aceptación prueba el `403` en `/go2rtc/api/webrtc`. |
| Un marcador o acceso directo antiguo apunta a `http://<IP-de-la-PC>:4173` | Deja de conectar. `monitor.bat` ya usa `http://localhost:4173`. La documentación lo indica. |
| Quedan reglas de firewall antiguas para 8555 u 8085 | Con 8555 en loopback no hay nada que alcanzar. Para 8085 (LHM sigue en todas las interfaces), la guía incluye los comandos para borrar la regla. |
| El `Host` de la redirección trae un puerto distinto al esperado (por ejemplo, Vite cambia de puerto porque 5173 está ocupado) | La redirección toma el puerto del `Host` de la petición, no uno fijo. |

## Lo que **no** está en este spec

- Acceso desde la LAN con PIN, token o cookie.
- Variable para volver a exponer el dashboard en la red.
- Proxy `/api/sensors` y autodescubrimiento de sensores de LHM.
- Cambios en la configuración de LibreHardwareMonitor o reglas de firewall automáticas.
- `server/httpUtils.ts` y la unificación de `readJsonBody`.
- El resto de hallazgos de la auditoría (Notion, `useAnimatedNumber`, barras de System, accesibilidad, CSS, tests).
- Tests automatizados.

Cada uno de estos, si llega, va en su propio spec.
