// Reads and validates launcher.config.json (specs 18 and 19), the list of
// programs the app dock can open, optionally grouped in one-level folders. The file is read again on every call so edits show up
// without restarting Vite. Any invalid entry makes the whole config invalid,
// with a message naming the entry (`groups[1][2]: ...`).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const CONFIG_FILE = resolve(process.cwd(), 'launcher.config.json');
const CONFIG_VERSION = 1;

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ICON_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const IMAGE_PATTERN = /\.(png|svg|webp)$/i;
const COLOR_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
// Image name of the process (spec 19): a file name only, ending in .exe.
const PROCESS_PATTERN = /^[^/\\]+\.exe$/i;
// C:\… or C:/… and UNC \\server\share.
export const ABSOLUTE_PATH_PATTERN = /^([a-z]:[\\/]|\\\\)/i;

export interface LauncherApp {
  id: string;
  name: string;
  target: string;
  args: string[];
  icon?: string;
  image?: string;
  color?: string;
  process?: string;
}

export interface LauncherFolder {
  id: string;
  name: string;
  icon?: string;
  image?: string;
  color?: string;
  apps: LauncherApp[];
}

/** A folder is the entry with `apps`. */
export type LauncherItem = LauncherApp | LauncherFolder;

export function isLauncherFolder(item: LauncherItem): item is LauncherFolder {
  return 'apps' in item;
}

/** Every program of the config, folders flattened (for /launch, /icon and /running). */
export function allApps(groups: LauncherItem[][]): LauncherApp[] {
  return groups.flat().flatMap((item) => (isLauncherFolder(item) ? item.apps : [item]));
}

export type LauncherConfigResult =
  | { status: 'ok'; groups: LauncherItem[][] }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };

class ConfigError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireText(entry: Record<string, unknown>, key: string, where: string): string {
  const value = entry[key];
  if (typeof value !== 'string' || value.trim() === '' || value.trim() !== value) {
    throw new ConfigError(`${where}: "${key}" must be a non-empty string without surrounding spaces`);
  }
  return value;
}

function parseId(entry: Record<string, unknown>, where: string, seenIds: Set<string>): string {
  const id = requireText(entry, 'id', where);
  if (!ID_PATTERN.test(id)) throw new ConfigError(`${where}: "id" must be kebab-case (a-z, 0-9, -)`);
  if (seenIds.has(id)) throw new ConfigError(`${where}: duplicate "id" "${id}"`);
  seenIds.add(id);
  return id;
}

/** Reads the optional icon / image / color of an app or folder into `item`. */
function parseLook(
  entry: Record<string, unknown>,
  where: string,
  item: { icon?: string; image?: string; color?: string },
) {
  if (entry.icon !== undefined && entry.image !== undefined) {
    throw new ConfigError(`${where}: "icon" and "image" are mutually exclusive`);
  }

  if (entry.icon !== undefined) {
    if (typeof entry.icon !== 'string' || !ICON_PATTERN.test(entry.icon)) {
      throw new ConfigError(`${where}: "icon" must be a kebab-case Phosphor name`);
    }
    item.icon = entry.icon;
  } else if (entry.image !== undefined) {
    const image = entry.image;
    if (
      typeof image !== 'string' ||
      image.includes('/') ||
      image.includes('\\') ||
      image.includes('..') ||
      !IMAGE_PATTERN.test(image)
    ) {
      throw new ConfigError(`${where}: "image" must be a .png, .svg or .webp file name in public/app-icons/`);
    }
    item.image = image;
  }

  if (entry.color !== undefined) {
    if (typeof entry.color !== 'string' || !COLOR_PATTERN.test(entry.color)) {
      throw new ConfigError(`${where}: "color" must be #rgb or #rrggbb`);
    }
    item.color = entry.color;
  }
}

function parseApp(entry: Record<string, unknown>, where: string, seenIds: Set<string>): LauncherApp {
  const app: LauncherApp = {
    id: parseId(entry, where, seenIds),
    name: requireText(entry, 'name', where),
    target: requireText(entry, 'target', where),
    args: [],
  };

  if (entry.args !== undefined) {
    if (!Array.isArray(entry.args) || !entry.args.every((arg) => typeof arg === 'string')) {
      throw new ConfigError(`${where}: "args" must be an array of strings`);
    }
    app.args = entry.args;
  }

  // Neither icon nor image: the real Windows icon of the target file (server/appIconExtractor.ts).
  if (entry.icon === undefined && entry.image === undefined && !ABSOLUTE_PATH_PATTERN.test(app.target)) {
    throw new ConfigError(`${where}: needs "icon" or "image" (the program's own icon is only read from an absolute "target" path)`);
  }
  parseLook(entry, where, app);

  if (entry.process !== undefined) {
    if (typeof entry.process !== 'string' || !PROCESS_PATTERN.test(entry.process)) {
      throw new ConfigError(`${where}: "process" must be an .exe file name (e.g. "WhatsApp.exe")`);
    }
    app.process = entry.process;
  }

  return app;
}

function parseFolder(entry: Record<string, unknown>, where: string, seenIds: Set<string>): LauncherFolder {
  for (const key of ['target', 'args', 'process']) {
    if (entry[key] !== undefined) throw new ConfigError(`${where}: a folder cannot have "${key}"`);
  }

  const id = parseId(entry, where, seenIds);
  const name = requireText(entry, 'name', where);
  // A folder has no target to read a Windows icon from.
  if (entry.icon === undefined && entry.image === undefined) {
    throw new ConfigError(`${where}: a folder needs "icon" or "image"`);
  }
  const folder: LauncherFolder = { id, name, apps: [] };
  parseLook(entry, where, folder);

  if (!Array.isArray(entry.apps) || entry.apps.length === 0) {
    throw new ConfigError(`${where}: "apps" must be a non-empty array`);
  }
  folder.apps = entry.apps.map((child: unknown, index) => {
    const childWhere = `${where}.apps[${index}]`;
    if (!isRecord(child)) throw new ConfigError(`${childWhere}: must be an object`);
    if (child.apps !== undefined) throw new ConfigError(`${childWhere}: folders cannot be nested`);
    return parseApp(child, childWhere, seenIds);
  });
  return folder;
}

function parseItem(entry: unknown, where: string, seenIds: Set<string>): LauncherItem {
  if (!isRecord(entry)) throw new ConfigError(`${where}: must be an object`);
  return entry.apps !== undefined ? parseFolder(entry, where, seenIds) : parseApp(entry, where, seenIds);
}

function parseConfig(raw: unknown): LauncherItem[][] {
  if (!isRecord(raw)) throw new ConfigError('the file must contain a JSON object');
  if (raw.version !== CONFIG_VERSION) throw new ConfigError(`"version" must be ${CONFIG_VERSION}`);
  if (!Array.isArray(raw.groups)) throw new ConfigError('"groups" must be an array of arrays');

  const seenIds = new Set<string>();
  const groups: LauncherItem[][] = [];
  raw.groups.forEach((group: unknown, groupIndex) => {
    if (!Array.isArray(group)) throw new ConfigError(`groups[${groupIndex}]: must be an array`);
    const items = group.map((entry: unknown, index) => parseItem(entry, `groups[${groupIndex}][${index}]`, seenIds));
    if (items.length > 0) groups.push(items);
  });
  return groups;
}

/** Reads launcher.config.json from the project root on every call. */
export function readLauncherConfig(): LauncherConfigResult {
  let text: string;
  try {
    text = readFileSync(CONFIG_FILE, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'missing' };
    return { status: 'invalid', error: `could not read the file: ${(error as Error).message}` };
  }

  let raw: unknown;
  try {
    // Notepad may save UTF-8 with a BOM, which JSON.parse rejects.
    raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (error) {
    return { status: 'invalid', error: `not valid JSON: ${(error as Error).message}` };
  }

  try {
    return { status: 'ok', groups: parseConfig(raw) };
  } catch (error) {
    if (error instanceof ConfigError) return { status: 'invalid', error: error.message };
    throw error;
  }
}
