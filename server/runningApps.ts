// Which dock programs are open on the PC (spec 19), for the dot under their
// icon. Detection is by process image name, from `tasklist /fo csv /nh`
// (~100 ms, no PowerShell per query). Each program's name is, in order:
// `process` → the basename of an absolute .exe `target` → the .exe an absolute
// .lnk `target` points to → none (no indicator).
//
// .lnk targets are read through WScript.Shell by a short-lived PowerShell
// (paths in an environment variable, -EncodedCommand, like appIconExtractor.ts)
// and cached in memory by path + modification time.
//
// The dashboard's own browser (the Chrome / Edge --app window monitor.bat opens
// with --user-data-dir in .browser-profile) does not count: its processes are
// classified once per PID with Get-CimInstance Win32_Process, only while no
// other process of that name is already known to be a normal browser. A PID's
// class is forgotten when it disappears from tasklist.
//
// The process snapshot is cached RUNNING_CACHE_MS and shared by concurrent
// requests (one tasklist in flight).

import { execFile, spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { basename } from 'node:path';
import { ABSOLUTE_PATH_PATTERN, type LauncherApp } from './launcherConfig.ts';

const RUNNING_CACHE_MS = 2_000;
const TASKLIST_TIMEOUT_MS = 10_000;
const POWERSHELL_TIMEOUT_MS = 20_000;
const BROWSER_IMAGES = ['chrome.exe', 'msedge.exe'];
const DASHBOARD_PROFILE = '.browser-profile';

// Prints "pid<TAB>parentPid<TAB>commandLine" for every Chrome / Edge process.
const BROWSER_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe' OR Name = 'msedge.exe'" |
  ForEach-Object { "$($_.ProcessId)\`t$($_.ParentProcessId)\`t$($_.CommandLine)" }
`;

// Prints one line per path of RUNNING_LNK_PATHS (newline-separated): the
// shortcut's TargetPath, empty when it has none or cannot be read.
const LNK_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$shell = New-Object -ComObject WScript.Shell
foreach ($path in ($env:RUNNING_LNK_PATHS -split "\`n")) {
  try { $shell.CreateShortcut($path).TargetPath } catch { '' }
}
`;

interface ProcessEntry {
  name: string; // lowercase image name
  pid: number;
}

/** PID → true when the process belongs to the dashboard's browser. */
const browserClass = new Map<number, boolean>();
/** `path|mtime` (lowercase path) → lowercase .exe name the shortcut opens, or null. */
const lnkTargets = new Map<string, string | null>();
const lnkInFlight = new Map<string, Promise<string | null>>();

let snapshotCache: { at: number; names: Set<string> } | null = null;
let snapshotInFlight: Promise<Set<string>> | null = null;

function runPowerShell(script: string, env: Record<string, string> = {}): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ...env } },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    const timeoutId = setTimeout(() => child.kill(), POWERSHELL_TIMEOUT_MS);
    child.on('error', (error) => {
      clearTimeout(timeoutId);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timeoutId);
      if (code === 0) resolvePromise(stdout);
      else reject(new Error(stderr.trim() || `powershell.exe exited with code ${code}`));
    });
  });
}

function runTasklist(): Promise<ProcessEntry[]> {
  return new Promise((resolvePromise, reject) => {
    execFile(
      'tasklist.exe',
      ['/fo', 'csv', '/nh'],
      { windowsHide: true, timeout: TASKLIST_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }
        // "chrome.exe","1234","Console","1","123.456 K"
        const entries: ProcessEntry[] = [];
        for (const line of stdout.split(/\r?\n/)) {
          const match = /^"([^"]+)","(\d+)"/.exec(line);
          if (match) entries.push({ name: match[1].toLowerCase(), pid: Number(match[2]) });
        }
        if (entries.length === 0) reject(new Error('tasklist returned no processes'));
        else resolvePromise(entries);
      },
    );
  });
}

/** Classifies every Chrome / Edge PID: dashboard = .browser-profile in its command line or a dashboard parent. */
async function classifyBrowsers(): Promise<void> {
  const output = await runPowerShell(BROWSER_SCRIPT);
  const parents = new Map<number, number>();
  const dashboard = new Set<number>();
  for (const line of output.split(/\r?\n/)) {
    const [pid, parentPid, ...commandLine] = line.split('\t');
    if (!/^\d+$/.test(pid ?? '')) continue;
    parents.set(Number(pid), Number(parentPid));
    // Elevated processes hide their command line: they count as normal browsers.
    if (commandLine.join('\t').toLowerCase().includes(DASHBOARD_PROFILE)) dashboard.add(Number(pid));
  }
  // Child processes (renderers, GPU, …) belong to their root's profile.
  const isDashboard = (pid: number, depth = 0): boolean => {
    if (dashboard.has(pid) || browserClass.get(pid) === true) return true;
    const parent = parents.get(pid);
    return parent !== undefined && parent !== pid && depth < 16 && isDashboard(parent, depth + 1);
  };
  for (const pid of parents.keys()) browserClass.set(pid, isDashboard(pid));
}

/** Lowercase names of the running processes, the dashboard's browser excluded. */
async function takeSnapshot(): Promise<Set<string>> {
  const entries = await runTasklist();

  const alive = new Set(entries.map((entry) => entry.pid));
  for (const pid of browserClass.keys()) {
    if (!alive.has(pid)) browserClass.delete(pid);
  }

  const names = new Set<string>();
  const browserPids = new Map<string, number[]>();
  for (const { name, pid } of entries) {
    if (BROWSER_IMAGES.includes(name)) browserPids.set(name, [...(browserPids.get(name) ?? []), pid]);
    else names.add(name);
  }

  // A browser is open as soon as one of its PIDs is known to be a normal one;
  // otherwise the PIDs not classified yet are asked about (one PowerShell).
  const isOpen = (pids: number[]) => pids.some((pid) => browserClass.get(pid) === false);
  const needsClassifying = [...browserPids.values()].some(
    (pids) => !isOpen(pids) && pids.some((pid) => !browserClass.has(pid)),
  );
  let classified = true;
  if (needsClassifying) {
    try {
      await classifyBrowsers();
    } catch (error) {
      classified = false;
      console.error(`[launcher] could not read the browsers' command lines: ${(error as Error).message}`);
    }
  }
  for (const [name, pids] of browserPids) {
    // Without a classification an unknown PID counts as a normal browser.
    if (isOpen(pids) || (!classified && pids.some((pid) => !browserClass.has(pid)))) names.add(name);
  }
  return names;
}

function getSnapshot(): Promise<Set<string>> {
  if (snapshotCache && Date.now() - snapshotCache.at < RUNNING_CACHE_MS) {
    return Promise.resolve(snapshotCache.names);
  }
  if (!snapshotInFlight) {
    snapshotInFlight = takeSnapshot()
      .then((names) => {
        snapshotCache = { at: Date.now(), names };
        return names;
      })
      .finally(() => {
        snapshotInFlight = null;
      });
  }
  return snapshotInFlight;
}

function exeName(path: string): string | null {
  const name = basename(path.replace(/\\/g, '/')).toLowerCase();
  return name.endsWith('.exe') ? name : null;
}

function lnkKey(path: string): string | null {
  try {
    return `${path.toLowerCase()}|${statSync(path).mtimeMs}`;
  } catch {
    return null; // missing shortcut: no indicator
  }
}

/** Resolves the given shortcuts (one PowerShell for all of them) into lnkTargets. */
function resolveShortcuts(paths: Map<string, string>): void {
  const keys = [...paths.keys()];
  const batch = runPowerShell(LNK_SCRIPT, { RUNNING_LNK_PATHS: [...paths.values()].join('\n') }).then(
    (output) => output.split(/\r?\n/),
  );
  keys.forEach((key, index) => {
    const pending = batch
      .then((lines) => {
        const target = lines[index]?.trim() ?? '';
        const name = target ? exeName(target) : null;
        lnkTargets.set(key, name);
        return name;
      })
      .catch((error: unknown) => {
        // Not cached: tried again on the next query.
        console.error(`[launcher] could not read shortcut ${paths.get(key)}: ${(error as Error).message}`);
        return null;
      })
      .finally(() => lnkInFlight.delete(key));
    lnkInFlight.set(key, pending);
  });
}

/** Lowercase process name of each app (by id), or null when it has none. */
async function processNames(apps: LauncherApp[]): Promise<Map<string, string | null>> {
  const names = new Map<string, string | null>();
  const shortcuts = new Map<string, string>(); // key → path, not resolved yet
  const shortcutOf = new Map<string, string>(); // app id → key

  for (const app of apps) {
    if (app.process) {
      names.set(app.id, app.process.toLowerCase());
    } else if (ABSOLUTE_PATH_PATTERN.test(app.target) && /\.exe$/i.test(app.target)) {
      names.set(app.id, exeName(app.target));
    } else if (ABSOLUTE_PATH_PATTERN.test(app.target) && /\.lnk$/i.test(app.target)) {
      const key = lnkKey(app.target);
      if (!key) {
        names.set(app.id, null);
        continue;
      }
      shortcutOf.set(app.id, key);
      if (!lnkTargets.has(key) && !lnkInFlight.has(key)) shortcuts.set(key, app.target);
    } else {
      names.set(app.id, null); // URL, protocol or PATH command: needs `process`
    }
  }

  if (shortcuts.size > 0) resolveShortcuts(shortcuts);
  for (const [id, key] of shortcutOf) {
    names.set(id, lnkTargets.has(key) ? (lnkTargets.get(key) ?? null) : ((await lnkInFlight.get(key)) ?? null));
  }
  return names;
}

/**
 * Ids of the given programs whose process is running. Rejects when tasklist
 * fails (the route answers 502).
 */
export async function getRunningAppIds(apps: LauncherApp[]): Promise<string[]> {
  const [running, names] = await Promise.all([getSnapshot(), processNames(apps)]);
  return apps.filter((app) => {
    const name = names.get(app.id);
    return name != null && running.has(name);
  }).map((app) => app.id);
}
