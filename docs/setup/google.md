# Google Calendar y Google Tasks

La card de calendario de **Home** lee los eventos de los calendarios **visibles** en tu Google Calendar (incluidos los suscritos). El modo **Tasks** lee y escribe tus listas de Google Tasks. Las dos usan el mismo login: el servidor de Vite (`server/calendarPlugin.ts`) guarda el acceso; el navegador nunca ve las credenciales. Es opcional: sin configurar, las dos cards lo indican y el resto de la app funciona igual.

**Solo funciona en la PC.** El login, los eventos y las tareas solo están disponibles abriendo `http://localhost:4173` (o `:5173` con `npm run dev`). Desde otro dispositivo de la LAN, o desde `http://127.0.0.1`, las cards muestran *"Google Calendar is only available on the PC"* / *"Google Tasks is only available on the PC"*.

Detalle técnico: [docs/architecture/calendario.md](../architecture/calendario.md) y [docs/architecture/tareas.md](../architecture/tareas.md).

## 1. Google Cloud

1. Crea un proyecto en [Google Cloud Console](https://console.cloud.google.com/) y habilita la **Google Calendar API** y la **Google Tasks API**.
2. Configura la pantalla de consentimiento como **External**, agrega los scopes `.../auth/calendar.readonly` y `.../auth/tasks`, y publícala en **In production**. Con "Testing", Google vence el acceso a los 7 días. Para uso personal no hace falta verificarla: al iniciar sesión aparece el aviso "Google hasn't verified this app", que puedes saltar.
3. Crea un cliente OAuth de tipo **Web application** con estos redirect URIs:
   - `http://localhost:5173/api/calendar/auth/callback`
   - `http://localhost:4173/api/calendar/auth/callback`

## 2. Variables en `.env`

```env
GOOGLE_WEB_CLIENT_ID=...
GOOGLE_WEB_CLIENT_SECRET=...
GOOGLE_ALLOWED_EMAIL=tu-cuenta@gmail.com
CALENDAR_TOKEN_SECRET=...
```

- `GOOGLE_ALLOWED_EMAIL` es la única cuenta que puede iniciar sesión.
- `CALENDAR_TOKEN_SECRET` cifra el token guardado y debe tener al menos 32 caracteres. Genera uno con:

  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

Si falta alguna, la card del calendario muestra "Google Calendar is not configured", la de Tasks "Google is not configured", y el resto de la app funciona igual. Tasks no necesita variables propias.

## 3. Uso

- En la PC, abre `http://localhost:4173` y pulsa **Sign in with Google** con la cuenta de `GOOGLE_ALLOWED_EMAIL`. Otra cuenta se rechaza.
- El acceso queda guardado en `.calendar-token`, en la raíz del proyecto (cifrado con `CALENDAR_TOKEN_SECRET` e ignorado por git). **Sobrevive reinicios:** después de `scripts\monitor.bat restart` (o `stop` + `start`) no hay que volver a iniciar sesión.
- Para desconectar: botón **Sign out** en la card, o borrar `.calendar-token`. Si cambias `CALENDAR_TOKEN_SECRET` o revocas el acceso desde tu cuenta de Google, la card vuelve a pedir login.
- Los eventos se recargan al entrar a Home, cada hora y con el botón de refresco.

## 4. Google Tasks

- En Google Tasks, las 3 listas se deben llamar **"Debo 🔴"**, **"Debería 🟡"** y **"Podría 🟢"** (sin importar mayúsculas, tildes, emojis ni espacios: "deberia" también vale). Una lista que no existe muestra *"List 'Podría 🟢' not found in Google Tasks"* en su columna; la app no la crea.
- El permiso de Tasks es opcional en el login: si ya habías conectado el calendario antes de agregar Tasks, o destildas el permiso en la pantalla de Google, el calendario sigue funcionando y la card de Tasks muestra **Reconnect Google**. Pulsarlo e iniciar sesión **una vez** más da acceso a los dos, y al volver la app abre en Tasks.
- **Sign out** (en cualquiera de las dos cards) desconecta el calendario y Tasks, porque comparten el token.
- Las tareas se recargan al entrar a Tasks, cada 5 minutos, con el botón de refresco y después de cada cambio. No hay UI optimista: mientras Google responde, los controles quedan deshabilitados; si falla, aparece un aviso unos segundos.
