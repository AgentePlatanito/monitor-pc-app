// Vite plugin exposing the camera PTZ over same-origin routes (specs 09, 10).
// Registered for both `vite` (dev) and `vite preview` (what start-all.bat
// uses). Credentials come from .env via loadEnv and stay in this Node process.
//
//   POST /api/ptz/move  { "direction": "up" | "down" | "left" | "right" }
//   POST /api/ptz/stop
//   POST /api/ptz/home  go to the "default" preset set in the EZVIZ app (token 1)
//
// Only answers the PC itself (isLocalRequest) and only same-origin POSTs
// (isSameOriginPost: another site open in a browser can't move the camera);
// 403 otherwise. Bodies are capped at MAX_BODY_BYTES (1 KB): 413 past it.
// 204 on success, 400 bad direction, 502 { error } camera failure,
// 503 { error: "PTZ not configured" } when CAMERA_IP / code are missing.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { isLocalRequest, isSameOriginPost } from './localRequest.ts';
import { createOnvifClient, OnvifError, type OnvifClient } from './onvifClient.ts';

export const PTZ_SPEED = 0.5; // fixed ONVIF velocity (0..1)
export const PTZ_WATCHDOG_MS = 3000; // automatic Stop without heartbeat
export const ONVIF_REQUEST_TIMEOUT_MS = 5000;
// The EZVIZ app's "default" preset. Its name stays in the EZVIZ cloud: over
// ONVIF the camera only exposes it as an unnamed preset with this token.
export const PTZ_CENTER_PRESET_TOKEN = '1';

// A real PTZ body is a few dozen bytes ({"direction":"left"}).
const MAX_BODY_BYTES = 1024;

const ONVIF_USERNAME = 'admin';
const DEFAULT_ONVIF_PORT = 80;

type PtzDirection = 'up' | 'down' | 'left' | 'right';

const DIRECTION_VECTORS: Record<PtzDirection, [pan: number, tilt: number]> = {
  up: [0, PTZ_SPEED],
  down: [0, -PTZ_SPEED],
  left: [-PTZ_SPEED, 0],
  right: [PTZ_SPEED, 0],
};

function isPtzDirection(value: unknown): value is PtzDirection {
  return typeof value === 'string' && Object.hasOwn(DIRECTION_VECTORS, value);
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function sendNoContent(res: ServerResponse) {
  res.statusCode = 204;
  res.end();
}

class BodyTooLargeError extends Error {}

/** Parsed JSON body (null when it isn't valid JSON); throws BodyTooLargeError past MAX_BODY_BYTES. */
async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  let tooLarge = false;
  // Past the limit nothing more is kept in memory; the rest is drained so the
  // 413 reaches the client on a clean connection.
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) tooLarge = true;
    else chunks.push(chunk as Buffer);
  }
  if (tooLarge) throw new BodyTooLargeError();
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof OnvifError ? error.message : 'Unexpected PTZ error';
}

function createClientFromEnv(env: Record<string, string>): OnvifClient | null {
  const host = env.CAMERA_IP?.trim();
  const password = env.CAMERA_VERIFICATION_CODE?.trim();
  const portText = env.CAMERA_ONVIF_PORT?.trim();
  const port = portText ? Number(portText) : DEFAULT_ONVIF_PORT;
  if (!host || !password || !Number.isInteger(port) || port <= 0) return null;

  return createOnvifClient({
    host,
    port,
    username: ONVIF_USERNAME,
    password,
    timeoutMs: ONVIF_REQUEST_TIMEOUT_MS,
  });
}

export function ptzPlugin(env: Record<string, string>): Plugin {
  const client = createClientFromEnv(env);
  let watchdog: NodeJS.Timeout | null = null;

  function clearWatchdog() {
    if (watchdog) clearTimeout(watchdog);
    watchdog = null;
  }

  // Each move re-arms the timer; if neither a move nor a stop arrives in
  // PTZ_WATCHDOG_MS (lost pointerup, closed tab, network drop) we stop it.
  function armWatchdog(ptz: OnvifClient) {
    clearWatchdog();
    watchdog = setTimeout(() => {
      watchdog = null;
      ptz.stop().catch((error: unknown) => {
        console.error(`[ptz] watchdog stop failed: ${errorMessage(error)}`);
      });
    }, PTZ_WATCHDOG_MS);
  }

  // Before going to the center: drop the watchdog and, if a move was still
  // running (watchdog armed), stop it first.
  async function stopActiveMove(ptz: OnvifClient) {
    const wasMoving = watchdog !== null;
    clearWatchdog();
    if (!wasMoving) return;
    await ptz.stop().catch((error: unknown) => {
      console.error(`[ptz] stop before center failed: ${errorMessage(error)}`);
    });
  }

  // No Home position fallback: the camera accepts GotoHomePosition without moving.
  async function goToCenter(ptz: OnvifClient) {
    await stopActiveMove(ptz);
    await ptz.gotoPreset(PTZ_CENTER_PRESET_TOKEN);
  }

  async function handle(route: string, req: IncomingMessage, res: ServerResponse) {
    if (!client) {
      sendJson(res, 503, { error: 'PTZ not configured' });
      return;
    }

    try {
      switch (route) {
        case 'move': {
          const body = await readJsonBody(req);
          const direction = (body as { direction?: unknown } | null)?.direction;
          if (!isPtzDirection(direction)) {
            sendJson(res, 400, { error: 'Invalid direction' });
            return;
          }
          armWatchdog(client);
          const [pan, tilt] = DIRECTION_VECTORS[direction];
          await client.continuousMove(pan, tilt);
          break;
        }
        case 'stop':
          clearWatchdog();
          await client.stop();
          break;
        case 'home':
          await goToCenter(client);
          break;
      }
      sendNoContent(res);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        sendJson(res, 413, { error: 'Body too large' });
        return;
      }
      const message = errorMessage(error);
      console.error(`[ptz] ${route} failed: ${message}`);
      sendJson(res, 502, { error: message });
    }
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
    const match = /^\/api\/ptz\/(move|stop|home)\/?$/.exec(pathname);
    if (!match) {
      next();
      return;
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }
    if (!isLocalRequest(req)) {
      sendJson(res, 403, { error: 'Camera control is only available on the PC' });
      return;
    }
    if (!isSameOriginPost(req)) {
      sendJson(res, 403, { error: 'Only the dashboard can move the camera' });
      return;
    }
    void handle(match[1], req, res);
  };

  return {
    name: 'ptz-onvif',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
