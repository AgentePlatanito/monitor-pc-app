import { useEffect, useState, type ReactNode } from 'react';
import { CloudRain, Drop, Thermometer, Wind } from '@phosphor-icons/react';
import WeatherInline from './WeatherInline';
import type { AppView } from '../App';
import type { WeatherState } from '../types/weather';

const TICK_INTERVAL_MS = 1000;

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
};

function formatTime(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

interface ClockCardProps {
  view: AppView; // only decides whether the weather mini-stats show; sizes come from CSS per mode
  weather: WeatherState;
  systemControls?: ReactNode; // System mode: disconnected badge + refresh rate, pinned to the bottom
}

// Time + date with the current weather built in. Laid out per mode via
// `.dashboard[data-mode]` in App.css.
function ClockCard({ view, weather, systemControls }: ClockCardProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const intervalId = setInterval(() => setNow(new Date()), TICK_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, []);

  // Weather only renders once there is data: hidden while the first fetch
  // loads or if it never succeeded
  const { data } = weather;

  return (
    <div className="card module-clock">
      <div className="clock-wrapper">
        <div className="time-date-container">
          <div className="clock-time">{formatTime(now)}</div>
          <div className="clock-date">{now.toLocaleDateString('en-US', DATE_FORMAT)}</div>
        </div>

        {data && <WeatherInline data={data} />}

        {data && view === 'home' && (
          <div className="weather-mini-stats">
            <span>
              <Drop weight="fill" className="weather-mini-icon--humidity" />
              {Math.round(data.humidityPercent)}%
            </span>
            <span>
              <Wind className="weather-mini-icon--wind" />
              {Math.round(data.windSpeedKmh)} km/h
            </span>
            <span>
              <CloudRain weight="fill" className="weather-mini-icon--rain" />
              {Math.round(data.precipitationProbabilityPercent)}%
            </span>
            <span>
              <Thermometer className="weather-mini-icon--feels" />
              {Math.round(data.apparentTemperatureC)}°C
            </span>
          </div>
        )}

        {systemControls && <div className="clock-system-controls">{systemControls}</div>}
      </div>
    </div>
  );
}

export default ClockCard;
