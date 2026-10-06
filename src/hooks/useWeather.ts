import { useEffect, useRef, useState } from 'react';
import type { WeatherData, WeatherState } from '../types/weather';
import { fetchWeather } from '../services/weatherApi';

// Open-Meteo refreshes current conditions every ~15 minutes.
const WEATHER_POLL_INTERVAL_MS = 900_000;

export function useWeather(): WeatherState {
  const [state, setState] = useState<WeatherState>({
    data: null,
    status: 'loading',
  });
  const dataRef = useRef<WeatherData | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const data = await fetchWeather();
        if (cancelled) return;
        dataRef.current = data;
        setState({ data, status: 'connected' });
      } catch (error) {
        if (cancelled) return;
        console.error('Weather API fetch failed:', error);
        setState({ data: dataRef.current, status: dataRef.current ? 'disconnected' : 'loading' });
      }
    }

    poll();
    const intervalId = setInterval(poll, WEATHER_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, []);

  return state;
}
