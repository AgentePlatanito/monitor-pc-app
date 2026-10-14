import type { WeatherData } from '../types/weather';
import { describeWeather } from '../constants/weatherCodes';

interface WeatherInlineProps {
  data: WeatherData;
}

// Current conditions inside the clock card: icon, temperature and
// "{label} - {location}". The mini-stats row is rendered by ClockCard (Home only).
function WeatherInline({ data }: WeatherInlineProps) {
  const { label, Icon } = describeWeather(data.weatherCode, data.isDay);

  return (
    <div className="weather-integrated">
      <Icon weight="fill" className="weather-icon-small" />
      <div>
        <div className="weather-temp-small">{Math.round(data.temperatureC)}°C</div>
        <div className="weather-desc-small">
          {label} - {import.meta.env.VITE_WEATHER_LOCATION_NAME}
        </div>
      </div>
    </div>
  );
}

export default WeatherInline;
