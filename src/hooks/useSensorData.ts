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
 */
export function useSensorData(intervalMs: number | null): SensorDataState {
  const [state, setState] = useState<Omit<SensorDataState, 'refresh'>>({
    data: null,
    status: 'loading',
  });
  const dataRef = useRef<DashboardData | null>(null);
  const pollRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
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
  }, [intervalMs]);

  const refresh = useCallback(() => {
    pollRef.current();
  }, []);

  return { ...state, refresh };
}
