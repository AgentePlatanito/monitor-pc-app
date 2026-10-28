// Vite plugin exposing Google Calendar over same-origin routes (spec 13).
// Registered for both `vite` (dev) and `vite preview` (what start-all.bat
// uses). Google credentials come from .env via loadEnv and stay in this Node
// process. Everything is localhost only: a LAN browser just gets a message.
//
//   GET  /api/calendar/status         { configured, isLocal, email, tasksGranted } (anyone)
//   GET  /api/calendar/auth/start     302 to Google (calendar + optional tasks consent);
//        ?return=tasks makes a successful callback land on /?view=tasks
//   GET  /api/calendar/auth/callback  stores the token, 302 / (or /?view=tasks)
//   POST /api/calendar/signout        forgets the token (memory + file), 204
//   GET  /api/calendar/events?start=ISO&end=ISO  CalendarEventDto[]:
//        401 not signed in, 400 bad range (> 14 days),
//        502 Google / network failure, 503 not configured
// Every route but /status answers 403 to non-local requests.
// /api/tasks/* (spec 15) is routed to tasksRoutes.ts with the same token.
//
// The refresh token is kept in memory and in .calendar-token (encrypted, see
// calendarTokenStore.ts), so the calendar stays connected across restarts.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { deleteToken, loadToken, saveToken } from './calendarTokenStore.ts';
import {
  CALENDAR_SCOPE,
  TASKS_SCOPE,
  buildAuthUrl,
  createPkcePair,
  decodeIdToken,
  exchangeCode,
  GoogleOAuthError,
  hasScope,
  randomToken,
  refreshAccessToken,
} from './googleOAuth.ts';
import { fetchVisibleEvents } from './googleCalendarApi.ts';
import { handleTasksRequest, type TasksRouteContext } from './tasksRoutes.ts';

const MIN_TOKEN_SECRET_LENGTH = 32;
const AUTH_STATE_TTL_MS = 10 * 60 * 1000;
const CALLBACK_PATH = '/api/calendar/auth/callback';
const ACCESS_TOKEN_MARGIN_MS = 60_000; // renew 60s before Google's expiry
const MAX_EVENTS_RANGE_MS = 14 * 24 * 60 * 60 * 1000;

class CalendarNotConnectedError extends Error {}

type AuthFailure = 'denied' | 'scope' | 'error';
type AuthReturn = 'home' | 'tasks';

interface CalendarToken {
  email: string;
  refreshToken: string;
  scope: string | undefined; // granted scopes; undefined = saved before spec 15
  accessToken: string | null;
  accessTokenExpiresAt: number; // epoch ms
}

interface PendingAuthState {
  codeVerifier: string;
  port: string;
  returnTo: AuthReturn;
  expiresAt: number;
}

interface CalendarConfig {
  webClientId: string;
  webClientSecret: string;
  allowedEmail: string;
  tokenSecret: string;
}

function readConfig(env: Record<string, string>): CalendarConfig | null {
  const config: CalendarConfig = {
    webClientId: env.GOOGLE_WEB_CLIENT_ID?.trim() ?? '',
    webClientSecret: env.GOOGLE_WEB_CLIENT_SECRET?.trim() ?? '',
    allowedEmail: env.GOOGLE_ALLOWED_EMAIL?.trim() ?? '',
    tokenSecret: env.CALENDAR_TOKEN_SECRET?.trim() ?? '',
  };
  if (Object.values(config).some((value) => value === '')) return null;
  if (config.tokenSecret.length < MIN_TOKEN_SECRET_LENGTH) {
    console.warn(
      `[calendar] CALENDAR_TOKEN_SECRET must have at least ${MIN_TOKEN_SECRET_LENGTH} characters; calendar disabled`,
    );
    return null;
  }
  return config;
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function sendNoContent(res: ServerResponse) {
  res.statusCode = 204;
  res.end();
}

function redirect(res: ServerResponse, location: string) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}

function isLoopbackAddress(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function hostname(req: IncomingMessage): string {
  const host = req.headers.host ?? '';
  // "[::1]:5173" keeps its brackets; "localhost:5173" drops the port.
  return host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
}

// The redirect URI port follows the Host header (5173 dev, 4173 preview).
function hostPort(req: IncomingMessage): string {
  const portMatch = /:(\d+)$/.exec(req.headers.host ?? '');
  return portMatch ? portMatch[1] : '80';
}

// Google only accepts the http redirect on localhost, and a spoofed Host from
// the LAN is rejected by also requiring a loopback peer.
function isLocalRequest(req: IncomingMessage): boolean {
  return isLoopbackAddress(req.socket.remoteAddress) && hostname(req).toLowerCase() === 'localhost';
}

const ROUTES: Record<string, string> = {
  status: 'GET',
  'auth/start': 'GET',
  'auth/callback': 'GET',
  signout: 'POST',
  events: 'GET',
};

export function calendarPlugin(env: Record<string, string>): Plugin {
  const config = readConfig(env);
  const pendingAuthStates = new Map<string, PendingAuthState>();

  let calendarToken: CalendarToken | null = null;

  // Picks up the token saved by a previous run. Called when a server starts,
  // not at config load, so `vite build` never touches the file.
  function restoreToken() {
    if (!config || calendarToken) return;
    const stored = loadToken(config.tokenSecret, config.allowedEmail);
    if (stored) {
      calendarToken = {
        email: stored.email,
        refreshToken: stored.refreshToken,
        scope: stored.scope,
        accessToken: null,
        accessTokenExpiresAt: 0,
      };
    }
  }

  function forgetToken() {
    calendarToken = null;
    deleteToken();
  }

  function pruneAuthStates(now = Date.now()) {
    for (const [state, pending] of pendingAuthStates) {
      if (pending.expiresAt <= now) pendingAuthStates.delete(state);
    }
  }

  function startAuth(cfg: CalendarConfig, req: IncomingMessage, res: ServerResponse) {
    pruneAuthStates();
    const port = hostPort(req);
    const query = new URL(req.url ?? '', 'http://localhost').searchParams;
    const returnTo: AuthReturn = query.get('return') === 'tasks' ? 'tasks' : 'home';
    const state = randomToken();
    const { codeVerifier, codeChallenge } = createPkcePair();
    pendingAuthStates.set(state, { codeVerifier, port, returnTo, expiresAt: Date.now() + AUTH_STATE_TTL_MS });
    redirect(
      res,
      buildAuthUrl({
        clientId: cfg.webClientId,
        redirectUri: `http://localhost:${port}${CALLBACK_PATH}`,
        state,
        codeChallenge,
        loginHint: cfg.allowedEmail,
      }),
    );
  }

  // Stores the token (memory + file) on success and returns where to land;
  // nothing is stored on failure.
  async function completeAuth(cfg: CalendarConfig, query: URLSearchParams): Promise<AuthFailure | AuthReturn> {
    const state = query.get('state') ?? '';
    const pending = pendingAuthStates.get(state);
    pendingAuthStates.delete(state);
    if (!pending || pending.expiresAt <= Date.now()) return 'error';

    const code = query.get('code');
    if (!code) {
      console.warn(`[calendar] sign-in cancelled or failed: ${query.get('error') ?? 'no code'}`);
      return 'error';
    }

    const token = await exchangeCode({
      clientId: cfg.webClientId,
      clientSecret: cfg.webClientSecret,
      code,
      codeVerifier: pending.codeVerifier,
      redirectUri: `http://localhost:${pending.port}${CALLBACK_PATH}`,
    });
    if (!token.id_token) return 'error';

    const identity = decodeIdToken(token.id_token, cfg.webClientId);
    if (!identity.emailVerified || identity.email.toLowerCase() !== cfg.allowedEmail.toLowerCase()) {
      console.warn(`[calendar] sign-in rejected for ${identity.email}`);
      return 'denied';
    }
    if (!hasScope(token.scope, CALENDAR_SCOPE)) return 'scope';
    if (!token.refresh_token) {
      console.error('[calendar] Google returned no refresh token');
      return 'error';
    }

    // A new login replaces the previous token. The Tasks scope is optional:
    // whatever Google granted is kept so /status can report tasksGranted.
    const scope = token.scope ?? '';
    calendarToken = {
      email: identity.email,
      refreshToken: token.refresh_token,
      scope,
      accessToken: token.access_token,
      accessTokenExpiresAt: Date.now() + token.expires_in * 1000,
    };
    try {
      saveToken(
        { email: identity.email, refreshToken: token.refresh_token, savedAt: Date.now(), scope },
        cfg.tokenSecret,
      );
    } catch (error) {
      // Still connected until the next restart.
      console.error(`[calendar] could not save .calendar-token: ${(error as Error).message}`);
    }
    return pending.returnTo;
  }

  async function handleCallback(cfg: CalendarConfig, req: IncomingMessage, res: ServerResponse) {
    const query = new URL(req.url ?? '', 'http://localhost').searchParams;
    let result: AuthFailure | AuthReturn;
    try {
      result = await completeAuth(cfg, query);
    } catch (error) {
      console.error(`[calendar] sign-in failed: ${(error as Error).message}`);
      result = 'error';
    }
    if (result === 'home') redirect(res, '/');
    else if (result === 'tasks') redirect(res, '/?view=tasks');
    else redirect(res, `/?calendarAuth=${result}`);
  }

  function tasksGranted(): boolean {
    return calendarToken !== null && hasScope(calendarToken.scope, TASKS_SCOPE);
  }

  // Concurrent /events requests share a single refresh.
  let pendingRefresh: Promise<string> | null = null;

  async function getAccessToken(cfg: CalendarConfig): Promise<string> {
    const token = calendarToken;
    if (!token) throw new CalendarNotConnectedError();
    if (token.accessToken && token.accessTokenExpiresAt - ACCESS_TOKEN_MARGIN_MS > Date.now()) {
      return token.accessToken;
    }

    pendingRefresh ??= refreshAccessToken({
      clientId: cfg.webClientId,
      clientSecret: cfg.webClientSecret,
      refreshToken: token.refreshToken,
    })
      .then((refreshed) => {
        // A new login may have replaced the token meanwhile.
        if (calendarToken === token) {
          token.accessToken = refreshed.access_token;
          token.accessTokenExpiresAt = Date.now() + refreshed.expires_in * 1000;
        }
        return refreshed.access_token;
      })
      .catch((error: unknown) => {
        if (error instanceof GoogleOAuthError && error.code === 'invalid_grant') {
          console.warn('[calendar] refresh token rejected (invalid_grant); calendar disconnected');
          if (calendarToken === token) forgetToken();
          throw new CalendarNotConnectedError();
        }
        throw error;
      })
      .finally(() => {
        pendingRefresh = null;
      });
    return pendingRefresh;
  }

  function parseRange(req: IncomingMessage): { timeMin: string; timeMax: string } | null {
    const query = new URL(req.url ?? '', 'http://localhost').searchParams;
    const start = Date.parse(query.get('start') ?? '');
    const end = Date.parse(query.get('end') ?? '');
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start || end - start > MAX_EVENTS_RANGE_MS) {
      return null;
    }
    return { timeMin: new Date(start).toISOString(), timeMax: new Date(end).toISOString() };
  }

  async function handleEvents(cfg: CalendarConfig, req: IncomingMessage, res: ServerResponse) {
    if (!calendarToken) {
      sendJson(res, 401, { error: 'Not signed in' });
      return;
    }
    const range = parseRange(req);
    if (!range) {
      sendJson(res, 400, { error: 'Invalid range' });
      return;
    }

    try {
      const accessToken = await getAccessToken(cfg);
      sendJson(res, 200, await fetchVisibleEvents(accessToken, range.timeMin, range.timeMax));
    } catch (error) {
      if (error instanceof CalendarNotConnectedError) {
        sendJson(res, 401, { error: 'Not signed in' });
        return;
      }
      const message = (error as Error).message;
      console.error(`[calendar] events failed: ${message}`);
      sendJson(res, 502, { error: message });
    }
  }

  function handle(route: string, req: IncomingMessage, res: ServerResponse) {
    const isLocal = isLocalRequest(req);
    if (route === 'status') {
      sendJson(res, 200, {
        configured: config !== null,
        isLocal,
        email: isLocal ? (calendarToken?.email ?? null) : null,
        tasksGranted: isLocal && tasksGranted(),
      });
      return;
    }
    if (!isLocal) {
      sendJson(res, 403, { error: 'Calendar is only available on localhost' });
      return;
    }
    if (!config) {
      sendJson(res, 503, { error: 'Calendar not configured' });
      return;
    }
    switch (route) {
      case 'auth/start':
        startAuth(config, req, res);
        return;
      case 'auth/callback':
        void handleCallback(config, req, res);
        return;
      case 'events':
        void handleEvents(config, req, res);
        return;
      case 'signout':
        forgetToken();
        sendNoContent(res);
        return;
    }
  }

  const tasksContext: TasksRouteContext = {
    isLocalRequest,
    isConfigured: config !== null,
    isSignedIn: () => calendarToken !== null,
    tasksGranted,
    getAccessToken: async () => {
      if (!config) return null;
      try {
        return await getAccessToken(config);
      } catch (error) {
        if (error instanceof CalendarNotConnectedError) return null;
        throw error;
      }
    },
  };

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
    const tasksMatch = /^\/api\/tasks\/(.+?)\/?$/.exec(pathname);
    if (tasksMatch) {
      handleTasksRequest(tasksMatch[1], req, res, tasksContext);
      return;
    }
    const match = /^\/api\/calendar\/(.+?)\/?$/.exec(pathname);
    if (!match) {
      next();
      return;
    }
    const route = match[1];
    const method = ROUTES[route];
    if (!method) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (req.method !== method) {
      res.setHeader('Allow', method);
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }
    handle(route, req, res);
  };

  return {
    name: 'google-calendar',
    configureServer(server) {
      restoreToken();
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      restoreToken();
      server.middlewares.use(middleware);
    },
  };
}
