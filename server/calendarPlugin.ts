// Vite plugin exposing Google Calendar over same-origin routes (spec 13).
// Registered for both `vite` (dev) and `vite preview` (what start-all.bat
// uses). Google credentials come from .env via loadEnv and stay in this Node
// process; the browser only ever gets a signed session cookie.
//
//   GET  /api/calendar/status         { configured, email, calendarConnected, canConnect }
//   GET  /api/calendar/auth/start     localhost only: 302 to Google (calendar consent)
//   GET  /api/calendar/auth/callback  localhost only: stores the token, sets the cookie, 302 /
//   POST /api/calendar/device/start   device flow for LAN browsers (identity only)
//   POST /api/calendar/device/poll    { flowId } -> { status, intervalSec?, email? }, cookie on "ok"
//   POST /api/calendar/signout        clears this browser's session cookie (204)
//   GET  /api/calendar/events?start=ISO&end=ISO  CalendarEventDto[] for a valid session:
//        401 no session, 409 calendar not connected, 400 bad range (> 14 days),
//        502 Google / network failure, 503 not configured
//
// The calendar refresh token lives only in this process's memory: nothing is
// written to disk, so after a restart the calendar is connected again from the PC.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import {
  SESSION_COOKIE_NAME,
  clearedSessionCookie,
  createSessionValue,
  readCookie,
  sessionCookie,
  verifySessionValue,
} from './calendarSession.ts';
import {
  CALENDAR_SCOPE,
  buildAuthUrl,
  createPkcePair,
  decodeIdToken,
  exchangeCode,
  GoogleOAuthError,
  hasScope,
  pollDeviceToken,
  randomToken,
  refreshAccessToken,
  requestDeviceCode,
} from './googleOAuth.ts';
import { fetchVisibleEvents } from './googleCalendarApi.ts';

const MIN_SESSION_SECRET_LENGTH = 32;
const AUTH_STATE_TTL_MS = 10 * 60 * 1000;
const CALLBACK_PATH = '/api/calendar/auth/callback';
const MAX_PENDING_DEVICE_FLOWS = 5;
const SLOW_DOWN_EXTRA_SEC = 5;
const ACCESS_TOKEN_MARGIN_MS = 60_000; // renew 60s before Google's expiry
const MAX_EVENTS_RANGE_MS = 14 * 24 * 60 * 60 * 1000;

class CalendarNotConnectedError extends Error {}

type AuthFailure = 'denied' | 'scope' | 'error';

interface PendingDeviceFlow {
  deviceCode: string;
  expiresAt: number; // epoch ms
  intervalSec: number;
}

type DevicePollResult =
  | { status: 'pending'; intervalSec: number }
  | { status: 'denied' | 'expired' }
  | { status: 'ok'; email: string };

interface CalendarToken {
  refreshToken: string;
  accessToken: string | null;
  accessTokenExpiresAt: number; // epoch ms
}

interface PendingAuthState {
  codeVerifier: string;
  port: string;
  expiresAt: number;
}

interface CalendarConfig {
  webClientId: string;
  webClientSecret: string;
  deviceClientId: string;
  deviceClientSecret: string;
  allowedEmail: string;
  sessionSecret: string;
}

function readConfig(env: Record<string, string>): CalendarConfig | null {
  const config: CalendarConfig = {
    webClientId: env.GOOGLE_WEB_CLIENT_ID?.trim() ?? '',
    webClientSecret: env.GOOGLE_WEB_CLIENT_SECRET?.trim() ?? '',
    deviceClientId: env.GOOGLE_DEVICE_CLIENT_ID?.trim() ?? '',
    deviceClientSecret: env.GOOGLE_DEVICE_CLIENT_SECRET?.trim() ?? '',
    allowedEmail: env.GOOGLE_ALLOWED_EMAIL?.trim() ?? '',
    sessionSecret: env.CALENDAR_SESSION_SECRET?.trim() ?? '',
  };
  if (Object.values(config).some((value) => value === '')) return null;
  if (config.sessionSecret.length < MIN_SESSION_SECRET_LENGTH) {
    console.warn(
      `[calendar] CALENDAR_SESSION_SECRET must have at least ${MIN_SESSION_SECRET_LENGTH} characters; calendar disabled`,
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

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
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
function canConnect(req: IncomingMessage): boolean {
  return isLoopbackAddress(req.socket.remoteAddress) && hostname(req).toLowerCase() === 'localhost';
}

const ROUTES: Record<string, string> = {
  status: 'GET',
  'auth/start': 'GET',
  'auth/callback': 'GET',
  'device/start': 'POST',
  'device/poll': 'POST',
  signout: 'POST',
  events: 'GET',
};

export function calendarPlugin(env: Record<string, string>): Plugin {
  const config = readConfig(env);
  let calendarToken: CalendarToken | null = null;
  const pendingAuthStates = new Map<string, PendingAuthState>();
  // Insertion order = age, so the first key is the oldest flow.
  const pendingDeviceFlows = new Map<string, PendingDeviceFlow>();

  function pruneAuthStates(now = Date.now()) {
    for (const [state, pending] of pendingAuthStates) {
      if (pending.expiresAt <= now) pendingAuthStates.delete(state);
    }
  }

  function sessionEmail(req: IncomingMessage): string | null {
    if (!config) return null;
    const value = readCookie(req, SESSION_COOKIE_NAME);
    if (!value) return null;
    return verifySessionValue(value, config.sessionSecret, config.allowedEmail);
  }

  function startAuth(cfg: CalendarConfig, req: IncomingMessage, res: ServerResponse) {
    pruneAuthStates();
    const port = hostPort(req);
    const state = randomToken();
    const { codeVerifier, codeChallenge } = createPkcePair();
    pendingAuthStates.set(state, { codeVerifier, port, expiresAt: Date.now() + AUTH_STATE_TTL_MS });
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

  // Resolves to the session email on success; nothing is stored on failure.
  async function completeAuth(cfg: CalendarConfig, query: URLSearchParams): Promise<string | AuthFailure> {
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

    // A new localhost login replaces the previous token.
    calendarToken = {
      refreshToken: token.refresh_token,
      accessToken: token.access_token,
      accessTokenExpiresAt: Date.now() + token.expires_in * 1000,
    };
    return identity.email;
  }

  async function handleCallback(cfg: CalendarConfig, req: IncomingMessage, res: ServerResponse) {
    const query = new URL(req.url ?? '', 'http://localhost').searchParams;
    let result: string;
    try {
      result = await completeAuth(cfg, query);
    } catch (error) {
      console.error(`[calendar] sign-in failed: ${(error as Error).message}`);
      result = 'error';
    }
    if (result === 'denied' || result === 'scope' || result === 'error') {
      redirect(res, `/?calendarAuth=${result}`);
      return;
    }
    res.setHeader('Set-Cookie', sessionCookie(createSessionValue(result, cfg.sessionSecret)));
    redirect(res, '/');
  }

  async function startDeviceFlow(cfg: CalendarConfig, res: ServerResponse) {
    const now = Date.now();
    for (const [flowId, flow] of pendingDeviceFlows) {
      if (flow.expiresAt <= now) pendingDeviceFlows.delete(flowId);
    }

    let device;
    try {
      device = await requestDeviceCode(cfg.deviceClientId);
    } catch (error) {
      console.error(`[calendar] device code request failed: ${(error as Error).message}`);
      sendJson(res, 502, { error: 'Could not start Google sign-in' });
      return;
    }

    while (pendingDeviceFlows.size >= MAX_PENDING_DEVICE_FLOWS) {
      const oldest = pendingDeviceFlows.keys().next().value as string;
      pendingDeviceFlows.delete(oldest);
    }
    const flowId = randomToken();
    const expiresAt = Date.now() + device.expires_in * 1000;
    pendingDeviceFlows.set(flowId, { deviceCode: device.device_code, expiresAt, intervalSec: device.interval });
    sendJson(res, 200, {
      flowId,
      userCode: device.user_code,
      verificationUrl: device.verification_url,
      expiresAt,
      intervalSec: device.interval,
    });
  }

  // Asks Google once. Network or unexpected OAuth errors propagate (502).
  async function pollDeviceFlow(cfg: CalendarConfig, flowId: string): Promise<DevicePollResult> {
    const flow = pendingDeviceFlows.get(flowId);
    if (!flow || flow.expiresAt <= Date.now()) {
      pendingDeviceFlows.delete(flowId);
      return { status: 'expired' };
    }

    let token;
    try {
      token = await pollDeviceToken({
        clientId: cfg.deviceClientId,
        clientSecret: cfg.deviceClientSecret,
        deviceCode: flow.deviceCode,
      });
    } catch (error) {
      switch (error instanceof GoogleOAuthError ? error.code : null) {
        case 'authorization_pending':
          return { status: 'pending', intervalSec: flow.intervalSec };
        case 'slow_down':
          flow.intervalSec += SLOW_DOWN_EXTRA_SEC;
          return { status: 'pending', intervalSec: flow.intervalSec };
        case 'access_denied':
          pendingDeviceFlows.delete(flowId);
          return { status: 'denied' };
        case 'expired_token':
          pendingDeviceFlows.delete(flowId);
          return { status: 'expired' };
        default:
          throw error;
      }
    }

    pendingDeviceFlows.delete(flowId);
    if (!token.id_token) throw new GoogleOAuthError('Google returned no id_token');
    const identity = decodeIdToken(token.id_token, cfg.deviceClientId);
    if (!identity.emailVerified || identity.email.toLowerCase() !== cfg.allowedEmail.toLowerCase()) {
      console.warn(`[calendar] device sign-in rejected for ${identity.email}`);
      return { status: 'denied' };
    }
    return { status: 'ok', email: identity.email };
  }

  async function handleDevicePoll(cfg: CalendarConfig, req: IncomingMessage, res: ServerResponse) {
    const body = await readJsonBody(req);
    const flowId = (body as { flowId?: unknown } | null)?.flowId;
    if (typeof flowId !== 'string') {
      sendJson(res, 400, { error: 'Invalid flowId' });
      return;
    }
    try {
      const result = await pollDeviceFlow(cfg, flowId);
      if (result.status === 'ok') {
        res.setHeader('Set-Cookie', sessionCookie(createSessionValue(result.email, cfg.sessionSecret)));
      }
      sendJson(res, 200, result);
    } catch (error) {
      console.error(`[calendar] device poll failed: ${(error as Error).message}`);
      sendJson(res, 502, { error: 'Google sign-in check failed' });
    }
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
        // A new localhost login may have replaced the token meanwhile.
        if (calendarToken === token) {
          token.accessToken = refreshed.access_token;
          token.accessTokenExpiresAt = Date.now() + refreshed.expires_in * 1000;
        }
        return refreshed.access_token;
      })
      .catch((error: unknown) => {
        if (error instanceof GoogleOAuthError && error.code === 'invalid_grant') {
          console.warn('[calendar] refresh token rejected (invalid_grant); calendar disconnected');
          if (calendarToken === token) calendarToken = null;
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
    if (!sessionEmail(req)) {
      sendJson(res, 401, { error: 'Not signed in' });
      return;
    }
    if (!calendarToken) {
      sendJson(res, 409, { error: 'Calendar not connected' });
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
        sendJson(res, 409, { error: 'Calendar not connected' });
        return;
      }
      const message = (error as Error).message;
      console.error(`[calendar] events failed: ${message}`);
      sendJson(res, 502, { error: message });
    }
  }

  function handle(route: string, req: IncomingMessage, res: ServerResponse) {
    switch (route) {
      case 'status':
        sendJson(res, 200, {
          configured: config !== null,
          email: sessionEmail(req),
          calendarConnected: calendarToken !== null,
          canConnect: canConnect(req),
        });
        return;
      case 'auth/start':
      case 'auth/callback':
        if (!config) {
          sendJson(res, 503, { error: 'Calendar not configured' });
          return;
        }
        if (!canConnect(req)) {
          sendJson(res, 403, { error: 'Connect the calendar from localhost' });
          return;
        }
        if (route === 'auth/start') startAuth(config, req, res);
        else void handleCallback(config, req, res);
        return;
      case 'device/start':
      case 'device/poll':
        if (!config) {
          sendJson(res, 503, { error: 'Calendar not configured' });
          return;
        }
        if (route === 'device/start') void startDeviceFlow(config, res);
        else void handleDevicePoll(config, req, res);
        return;
      case 'events':
        if (!config) {
          sendJson(res, 503, { error: 'Calendar not configured' });
          return;
        }
        void handleEvents(config, req, res);
        return;
      case 'signout':
        res.setHeader('Set-Cookie', clearedSessionCookie());
        sendNoContent(res);
        return;
    }
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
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
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
