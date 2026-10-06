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
 * @param enabled When `false`, polling is paused: no fetch or interval runs,
 * and the last data is discarded so the next fetch starts from `loading`.
 */
export function useSensorData(intervalMs: number | null, enabled: boolean): SensorDataState {
  const [state, setState] = useState<Omit<SensorDataState, 'refresh'>>({
    data: null,
    status: 'loading',
  });
  const dataRef = useRef<DashboardData | null>(null);
  const pollRef = useRef<() => Promise<void>>(async () => {});

  // Pausing discards the last data so resuming starts from `loading`.
  // Runs in cleanup (enabled → disabled) rather than in the effect body.
  useEffect(() => {
    if (!enabled) return;
    return () => {
      dataRef.current = null;
      pollRef.current = async () => {};
      setState({ data: null, status: 'loading' });
    };
  }, [enabled]);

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

    if (intervalMs === null) {
      return () => {
        cancelled = true;
      };
    }

    const intervalId = setInterval(poll, intervalMs);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [intervalMs, enabled]);

  const refresh = useCallback(() => {
    pollRef.current();
  }, []);

  return { ...state, refresh };
}
