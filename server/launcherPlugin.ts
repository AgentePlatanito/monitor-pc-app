// Vite plugin behind the app dock (specs 18 and 19). Registered for both `vite` (dev)
// and `vite preview`. The program list lives in launcher.config.json, read
// again on every request (server/launcherConfig.ts):
//
//   GET  /api/apps/list    LauncherListDto; never includes target, args or
//                          process. Folders travel with their apps.
//   POST /api/apps/launch  { id } (JSON, ≤ 4 KB) → 204 once `start` returns.
//   GET  /api/apps/icon/<id>  PNG of the target's own Windows icon for entries
//                          without icon/image (autoIcon).
//                          404 unknown id / no auto icon / missing file,
//                          502 extraction failed. ETag + no-cache.
//   GET  /api/apps/running RunningAppsDto { running: ids } of the programs open
//                          on the PC (never folders; server/runningApps.ts).
//                          Config missing or invalid →
//                          { running: [] }, tasklist failed → 502 { error }.
//
// Every route is localhost only (isLocalRequest, 403 otherwise; spec 26).
// /launch errors: 403 non-local request or not a same-origin JSON POST
// (another site open in the PC's browser), 400 invalid body,
// 409 { reason: 'missing' | 'invalid' } config absent or invalid,
// 404 { reason: 'unknown-id' | 'target-missing' }, 502 { error } launch failed.
// The browser only sends the id: nothing it sends is ever executed.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { getAppIcon, type AppIcon } from './appIconExtractor.ts';
import {
  ABSOLUTE_PATH_PATTERN,
  allApps,
  isLauncherFolder,
  readLauncherConfig,
  type LauncherApp,
  type LauncherItem,
} from './launcherConfig.ts';
import { isLocalRequest, isSameOriginPost } from './localRequest.ts';
import { getRunningAppIds } from './runningApps.ts';

// Mirrors src/types/launcher.ts.
interface LauncherAppDto {
  kind: 'app';
  id: string;
  name: string;
  icon?: string;
  image?: string;
  autoIcon?: true;
  color?: string;
}

interface LauncherFolderDto {
  kind: 'folder';
  id: string;
  name: string;
  icon?: string;
  image?: string;
  color?: string;
  apps: LauncherAppDto[];
}

type LauncherItemDto = LauncherAppDto | LauncherFolderDto;

interface RunningAppsDto {
  running: string[];
}

type LauncherListDto =
  | { status: 'ok'; groups: LauncherItemDto[][] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };

const MAX_BODY_BYTES = 4 * 1024;

const ROUTES: Record<string, string> = {
  list: 'GET',
  launch: 'POST',
  running: 'GET',
};

// Same helper as calendarPlugin.ts.
function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

class InvalidBodyError extends Error {}

/** Reads a JSON object body of at most MAX_BODY_BYTES; throws InvalidBodyError otherwise. */
function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) tooLarge = true;
      else chunks.push(chunk);
    });
    req.on('error', () => reject(new InvalidBodyError('Body could not be read')));
    req.on('end', () => {
      if (tooLarge) {
        reject(new InvalidBodyError('Body too large'));
        return;
      }
      try {
        const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error();
        resolve(body as Record<string, unknown>);
      } catch {
        reject(new InvalidBodyError('Body must be a JSON object'));
      }
    });
  });
}

function appDto({ id, name, icon, image, color }: LauncherApp): LauncherAppDto {
  return { kind: 'app', id, name, icon, image, autoIcon: icon || image ? undefined : true, color };
}

function itemDto(item: LauncherItem): LauncherItemDto {
  if (!isLauncherFolder(item)) return appDto(item);
  const { id, name, icon, image, color, apps } = item;
  return { kind: 'folder', id, name, icon, image, color, apps: apps.map(appDto) };
}

function listDto(): LauncherListDto {
  const config = readLauncherConfig();
  if (config.status !== 'ok') return config;
  return { status: 'ok', groups: config.groups.map((group) => group.map(itemDto)) };
}

// cmd.exe does not understand the backslash escapes Node adds to quoted
// arguments, so the command line is built by hand and passed verbatim:
// `/s /c "start "" "target" "arg"…"` (/s strips only the outer quotes).
function quoteForCmd(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/** Opens the app through `start`, detached so it outlives the server. Resolves with cmd's exit code. */
function launch(app: LauncherApp): Promise<number> {
  const command = `"start "" ${[app.target, ...app.args].map(quoteForCmd).join(' ')}"`;
  return new Promise((resolve, reject) => {
    const child = spawn('cmd.exe', ['/d', '/s', '/c', command], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      windowsVerbatimArguments: true,
    });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
    child.unref();
  });
}

async function handleLaunch(req: IncomingMessage, res: ServerResponse) {
  let id: string;
  try {
    const body = await readJsonBody(req);
    if (typeof body.id !== 'string' || body.id === '') throw new InvalidBodyError('Invalid id');
    id = body.id;
  } catch (error) {
    if (error instanceof InvalidBodyError) {
      sendJson(res, 400, { error: error.message });
      return;
    }
    throw error;
  }

  const config = readLauncherConfig();
  if (config.status !== 'ok') {
    sendJson(res, 409, { error: `launcher.config.json is ${config.status}`, reason: config.status });
    return;
  }
  const app = allApps(config.groups).find((entry) => entry.id === id);
  if (!app) {
    sendJson(res, 404, { error: 'Unknown app', reason: 'unknown-id' });
    return;
  }
  // `start` with a missing file opens a Windows error dialog instead of failing.
  if (ABSOLUTE_PATH_PATTERN.test(app.target) && !existsSync(app.target)) {
    sendJson(res, 404, { error: 'File not found', reason: 'target-missing' });
    return;
  }

  try {
    const code = await launch(app);
    if (code !== 0) {
      console.error(`[launcher] ${app.id}: cmd.exe exited with code ${code}`);
      sendJson(res, 502, { error: `cmd.exe exited with code ${code}` });
      return;
    }
  } catch (error) {
    const message = (error as Error).message;
    console.error(`[launcher] ${app.id}: ${message}`);
    sendJson(res, 502, { error: message });
    return;
  }
  res.statusCode = 204;
  res.end();
}

async function handleIcon(req: IncomingMessage, res: ServerResponse, id: string) {
  const config = readLauncherConfig();
  const app = config.status === 'ok' ? allApps(config.groups).find((entry) => entry.id === id) : undefined;
  if (!app || app.icon || app.image) {
    sendJson(res, 404, { error: 'No icon for this app' });
    return;
  }

  let icon: AppIcon;
  try {
    icon = await getAppIcon(app.target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      sendJson(res, 404, { error: 'File not found' });
      return;
    }
    console.error(`[launcher] ${app.id}: no icon for ${app.target}: ${(error as Error).message}`);
    sendJson(res, 502, { error: 'Icon could not be read' });
    return;
  }

  // no-cache: the browser revalidates, and gets the new icon after an update.
  const etag = `"${icon.key}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'no-cache');
  if (req.headers['if-none-match'] === etag) {
    res.statusCode = 304;
    res.end();
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/png');
  res.end(icon.png);
}

async function handleRunning(res: ServerResponse) {
  const config = readLauncherConfig();
  if (config.status !== 'ok') {
    sendJson(res, 200, { running: [] } satisfies RunningAppsDto);
    return;
  }
  try {
    sendJson(res, 200, { running: await getRunningAppIds(allApps(config.groups)) } satisfies RunningAppsDto);
  } catch (error) {
    const message = (error as Error).message;
    console.error(`[launcher] could not list the running programs: ${message}`);
    sendJson(res, 502, { error: message });
  }
}

export function launcherPlugin(): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
    const match = /^\/api\/apps\/(.+?)\/?$/.exec(pathname);
    if (!match) {
      next();
      return;
    }
    const route = match[1];
    const iconMatch = /^icon\/([^/]+)$/.exec(route);
    if (iconMatch) {
      if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }
      if (!isLocalRequest(req)) {
        sendJson(res, 403, { error: 'Only available on the PC' });
        return;
      }
      void handleIcon(req, res, decodeURIComponent(iconMatch[1]));
      return;
    }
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
    if (route === 'list' || route === 'running') {
      // Which programs the PC has (and is using) is never shown outside it
      if (!isLocalRequest(req)) sendJson(res, 403, { error: 'Only available on the PC' });
      else if (route === 'list') sendJson(res, 200, listDto());
      else void handleRunning(res);
      return;
    }
    if (!isLocalRequest(req)) {
      sendJson(res, 403, { error: 'Apps can only be opened on the PC' });
      return;
    }
    if (!isSameOriginPost(req)) {
      sendJson(res, 403, { error: 'Apps can only be opened from the dashboard' });
      return;
    }
    void handleLaunch(req, res);
  };

  return {
    name: 'app-launcher',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
