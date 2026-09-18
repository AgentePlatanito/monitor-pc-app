import { useEffect, useRef, useState } from 'react';
import type { DashboardData } from '../types/dashboard';
import { fetchSensorTree, parseSensorTree } from '../services/sensorApi';

const POLL_INTERVAL_MS = 1000;

export interface SensorDataState {
  data: DashboardData | null;
  status: 'loading' | 'connected' | 'disconnected';
}

export function useSensorData(): SensorDataState {
  const [state, setState] = useState<SensorDataState>({
    data: null,
    status: 'loading',
  });
  const dataRef = useRef<DashboardData | null>(null);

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

    poll();
    const intervalId = setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, []);

  return state;
}
