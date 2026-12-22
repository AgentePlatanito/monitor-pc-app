import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardData } from '../types/dashboard';
import { fetchSensorTree, parseSensorTree } from '../services/sensorApi';

export interface SensorDataState {
  data: DashboardData | null;
  status: 'loading' | 'connected' | 'disconnected';
  refresh: () => void;
}

/**
 * @param intervalMs Polling interval in ms, or `null` for manual mode (no
 * automatic polling — the caller must invoke `refresh()` to fetch).
 * @param enabled When `false`, polling is paused: no fetch or interval runs and
 * `refresh()` is a no-op. The last `data` and `status` are kept in memory, so
 * re-enabling paints them right away and fetches immediately. Nothing is
 * persisted: after a page reload the first fetch starts from `loading`.
 */
export function useSensorData(intervalMs: number | null, enabled: boolean): SensorDataState {
  const [state, setState] = useState<Omit<SensorDataState, 'refresh'>>({
    data: null,
    status: 'loading',
  });
  const dataRef = useRef<DashboardData | null>(null);
  const pollRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function poll() {
      try {
        const tree = await fetchSensorTree();
        const data = parseSensorTree(tree);
        if (cancelled) return;
        dataRef.current = data;
        setState({ data, status: 'connected' });
      } catch (error) {
        if (cancelled) return;
        console.error('Sensor API fetch failed:', error);
        setState({ data: dataRef.current, status: dataRef.current ? 'disconnected' : 'loading' });
      }
    }

    pollRef.current = poll;
    poll();

    const intervalId = intervalMs === null ? null : setInterval(poll, intervalMs);

    // Pausing only stops fetching; `data`, `status` and `dataRef` survive.
    return () => {
      cancelled = true;
      if (intervalId !== null) clearInterval(intervalId);
      pollRef.current = async () => {};
    };
  }, [intervalMs, enabled]);

  const refresh = useCallback(() => {
    pollRef.current();
  }, []);

  return { ...state, refresh };
}
