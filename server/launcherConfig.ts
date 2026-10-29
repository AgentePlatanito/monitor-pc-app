// Reads and validates launcher.config.json (spec 18), the list of programs the
// app dock can open. The file is read again on every call so edits show up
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
}

export type LauncherConfigResult =
  | { status: 'ok'; groups: LauncherApp[][] }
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

function parseApp(entry: unknown, where: string, seenIds: Set<string>): LauncherApp {
  if (!isRecord(entry)) throw new ConfigError(`${where}: must be an object`);

  const id = requireText(entry, 'id', where);
  if (!ID_PATTERN.test(id)) throw new ConfigError(`${where}: "id" must be kebab-case (a-z, 0-9, -)`);
  if (seenIds.has(id)) throw new ConfigError(`${where}: duplicate "id" "${id}"`);
  seenIds.add(id);

  const app: LauncherApp = {
    id,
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

  const hasIcon = entry.icon !== undefined;
  const hasImage = entry.image !== undefined;
  if (hasIcon && hasImage) throw new ConfigError(`${where}: "icon" and "image" are mutually exclusive`);
  // Neither: the real Windows icon of the target file (server/appIconExtractor.ts).
  if (!hasIcon && !hasImage && !ABSOLUTE_PATH_PATTERN.test(app.target)) {
    throw new ConfigError(`${where}: needs "icon" or "image" (the program's own icon is only read from an absolute "target" path)`);
  }

  if (hasIcon) {
    if (typeof entry.icon !== 'string' || !ICON_PATTERN.test(entry.icon)) {
      throw new ConfigError(`${where}: "icon" must be a kebab-case Phosphor name`);
    }
    app.icon = entry.icon;
  } else if (hasImage) {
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
    app.image = image;
  }

  if (entry.color !== undefined) {
    if (typeof entry.color !== 'string' || !COLOR_PATTERN.test(entry.color)) {
      throw new ConfigError(`${where}: "color" must be #rgb or #rrggbb`);
    }
    app.color = entry.color;
  }

  return app;
}

function parseConfig(raw: unknown): LauncherApp[][] {
  if (!isRecord(raw)) throw new ConfigError('the file must contain a JSON object');
  if (raw.version !== CONFIG_VERSION) throw new ConfigError(`"version" must be ${CONFIG_VERSION}`);
  if (!Array.isArray(raw.groups)) throw new ConfigError('"groups" must be an array of arrays');

  const seenIds = new Set<string>();
  const groups: LauncherApp[][] = [];
  raw.groups.forEach((group: unknown, groupIndex) => {
    if (!Array.isArray(group)) throw new ConfigError(`groups[${groupIndex}]: must be an array`);
    const apps = group.map((entry: unknown, index) => parseApp(entry, `groups[${groupIndex}][${index}]`, seenIds));
    if (apps.length > 0) groups.push(apps);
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
