import { useEffect, useRef, useState } from 'react';
import { LAUNCHER_RUNNING_AFTER_LAUNCH_MS, LAUNCHER_RUNNING_POLL_MS } from '../constants/launcher';
import { fetchRunningApps } from '../services/launcherApi';

const NONE: ReadonlySet<string> = new Set();

function sameIds(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

/**
 * Ids of the dock programs open on the PC (spec 19), for the dot under their
 * icon. Only when `enabled` (canLaunch: /api/apps/running answers 403 on the
 * LAN). Asked on mount, every LAUNCHER_RUNNING_POLL_MS while the tab is
 * visible, when the window gets focus back and LAUNCHER_RUNNING_AFTER_LAUNCH_MS
 * after each launch (`launchCount` changes). Never while the tab is hidden. A
 * failure keeps the last state.
 */
export function useRunningApps(enabled: boolean, launchCount: number): ReadonlySet<string> {
  const [running, setRunning] = useState<ReadonlySet<string>>(NONE);
  const loadRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let latestRequest = 0;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    const load = () => {
      if (document.visibilityState !== 'visible') return;
      const request = ++latestRequest;
      fetchRunningApps()
        .then((ids) => {
          if (cancelled || request !== latestRequest) return;
          const next = new Set(ids);
          // Same ids: keep the old set so the dock does not re-render
          setRunning((current) => (sameIds(current, next) ? current : next));
        })
        .catch(() => {
          // Keep the last state
        });
    };

    const startPolling = () => {
      clearInterval(intervalId);
      intervalId = setInterval(load, LAUNCHER_RUNNING_POLL_MS);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        load();
        startPolling();
      } else {
        clearInterval(intervalId);
      }
    };

    loadRef.current = load;
    load();
    if (document.visibilityState === 'visible') startPolling();
    window.addEventListener('focus', load);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      loadRef.current = () => {};
      clearInterval(intervalId);
      window.removeEventListener('focus', load);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled]);

  // A launched program takes a moment to show up in tasklist
  useEffect(() => {
    if (!enabled || launchCount === 0) return;
    const timeoutId = setTimeout(() => loadRef.current(), LAUNCHER_RUNNING_AFTER_LAUNCH_MS);
    return () => clearTimeout(timeoutId);
  }, [enabled, launchCount]);

  return enabled ? running : NONE;
}
