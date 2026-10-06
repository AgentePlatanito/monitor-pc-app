import { CloudSun, Drop, Wind, CloudRain, Thermometer } from '@phosphor-icons/react';
import type { WeatherState } from '../types/weather';
import { describeWeather } from '../constants/weatherCodes';

interface WeatherCardProps {
  weather: WeatherState;
}

function WeatherCard({ weather }: WeatherCardProps) {
  const { data } = weather;

  if (weather.status === 'loading' || !data) {
    return <div className="card module-weather skeleton-card" />;
  }

  const { label, Icon } = describeWeather(data.weatherCode, data.isDay);

  return (
    <div className="card module-weather">
      <div className="header">
        <CloudSun />
        Local Weather
      </div>
      <div className="weather-content">
        <div className="weather-main">
          <Icon weight="fill" className="weather-icon" />
          <div className="weather-temp">{Math.round(data.temperatureC)} °C</div>
          <div className="weather-desc">{label}</div>
          <div className="stat-label weather-location">{import.meta.env.VITE_WEATHER_LOCATION_NAME}</div>
        </div>
        <div className="weather-extra-grid">
          <div className="weather-stat">
            <Drop weight="fill" className="weather-stat-icon weather-stat-icon--humidity" />
            <span>{Math.round(data.humidityPercent)}% Hum</span>
          </div>
          <div className="weather-stat">
            <Wind className="weather-stat-icon weather-stat-icon--wind" />
            <span>{Math.round(data.windSpeedKmh)} km/h</span>
          </div>
          <div className="weather-stat">
            <CloudRain weight="fill" className="weather-stat-icon weather-stat-icon--rain" />
            <span>{Math.round(data.precipitationProbabilityPercent)}% Rain</span>
          </div>
          <div className="weather-stat">
            <Thermometer className="weather-stat-icon weather-stat-icon--feels" />
            <span>Feels {Math.round(data.apparentTemperatureC)}°C</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WeatherCard;
