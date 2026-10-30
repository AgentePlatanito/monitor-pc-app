import { useCallback, useEffect, useState } from 'react';
import { LAUNCHER_ERROR_TOAST_MS } from '../constants/launcher';
import { fetchLauncherList, LauncherHttpError, launchAppRequest } from '../services/launcherApi';
import type { LauncherAppDto, LauncherListDto } from '../types/launcher';

interface LaunchError {
  key: number; // a repeated message still restarts the toast timer
  message: string;
}

/**
 * Program list for the app dock (spec 18). Loaded on mount and again whenever
 * the window gets focus back, so edits to launcher.config.json show up without
 * reloading. A failed reload keeps the last list; null until the first load.
 * Launches run in parallel: only the clicked app is pending. `launchCount`
 * grows with every successful launch (useRunningApps checks again after it).
 */
export function useAppLauncher() {
  const [list, setList] = useState<LauncherListDto | null>(null);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<LaunchError | null>(null);
  const [launchCount, setLaunchCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let latestRequest = 0;

    const load = () => {
      const request = ++latestRequest;
      fetchLauncherList()
        .then((next) => {
          if (!cancelled && request === latestRequest) setList(next);
        })
        .catch(() => {
          // Network failure: keep showing the last list.
        });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') load();
    };

    load();
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // The failure notice closes by itself
  useEffect(() => {
    if (!error) return;
    const timeoutId = setTimeout(() => setError(null), LAUNCHER_ERROR_TOAST_MS);
    return () => clearTimeout(timeoutId);
  }, [error]);

  const launch = useCallback(async (app: LauncherAppDto) => {
    setPendingIds((ids) => new Set(ids).add(app.id));
    try {
      await launchAppRequest(app.id);
      setLaunchCount((count) => count + 1);
    } catch (launchFailure) {
      console.error(`Couldn't open ${app.name}:`, launchFailure);
      const notFound = launchFailure instanceof LauncherHttpError && launchFailure.reason === 'target-missing';
      setError({ key: Date.now(), message: `Couldn't open ${app.name}${notFound ? ' — file not found' : ''}` });
    }
    setPendingIds((ids) => {
      const next = new Set(ids);
      next.delete(app.id);
      return next;
    });
  }, []);

  return { list, pendingIds, error: error?.message ?? null, launchCount, launch };
}
