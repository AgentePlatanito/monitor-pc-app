import type { LauncherListDto, RunningAppsDto } from '../types/launcher';

// Same-origin routes served by server/launcherPlugin.ts. /list answers anyone
// (canLaunch tells whether this browser runs on the PC); /launch and /running
// only answer localhost.
const API_BASE = '/api/apps';

export class LauncherHttpError extends Error {
  readonly status: number;
  /** 409 'missing' | 'invalid', 404 'unknown-id' | 'target-missing'. */
  readonly reason: string | null;

  constructor(status: number, reason: string | null) {
    super(`Launcher API responded ${status}`);
    this.name = 'LauncherHttpError';
    this.status = status;
    this.reason = reason;
  }
}

/** PNG of the program's own Windows icon, for entries with `autoIcon`. */
export function appIconUrl(id: string): string {
  return `${API_BASE}/icon/${encodeURIComponent(id)}`;
}

export async function fetchLauncherList(): Promise<LauncherListDto> {
  const response = await fetch(`${API_BASE}/list`, { cache: 'no-store' });
  if (!response.ok) throw new LauncherHttpError(response.status, null);
  return (await response.json()) as LauncherListDto;
}

/** Ids of the programs open on the PC; throws LauncherHttpError otherwise. */
export async function fetchRunningApps(): Promise<string[]> {
  const response = await fetch(`${API_BASE}/running`, { cache: 'no-store' });
  if (!response.ok) throw new LauncherHttpError(response.status, null);
  return ((await response.json()) as RunningAppsDto).running;
}

/** Resolves once `start` returned; throws LauncherHttpError otherwise. */
export async function launchAppRequest(id: string): Promise<void> {
  const response = await fetch(`${API_BASE}/launch`, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { reason?: unknown } | null;
    throw new LauncherHttpError(response.status, typeof body?.reason === 'string' ? body.reason : null);
  }
}
