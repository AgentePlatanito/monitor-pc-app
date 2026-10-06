import type { WeatherData } from '../types/weather';

const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';

interface OpenMeteoResponse {
  current: {
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    weather_code: number;
    wind_speed_10m: number;
    is_day: number;
  };
  hourly: {
    precipitation_probability: number[];
  };
}

function buildWeatherUrl(): string {
  const params = new URLSearchParams({
    latitude: import.meta.env.VITE_WEATHER_LAT,
    longitude: import.meta.env.VITE_WEATHER_LON,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
    hourly: 'precipitation_probability',
    forecast_hours: '1',
    timezone: 'auto',
  });
  return `${OPEN_METEO_URL}?${params}`;
}

export async function fetchWeather(): Promise<WeatherData> {
  const response = await fetch(buildWeatherUrl());
  if (!response.ok) {
    throw new Error(`Weather API responded with status ${response.status}`);
  }
  const { current, hourly } = (await response.json()) as OpenMeteoResponse;
  const precipitationProbability = hourly.precipitation_probability[0];
  if (precipitationProbability === undefined) {
    throw new Error('Weather API returned no hourly precipitation probability');
  }

  return {
    temperatureC: current.temperature_2m,
    apparentTemperatureC: current.apparent_temperature,
    humidityPercent: current.relative_humidity_2m,
    windSpeedKmh: current.wind_speed_10m,
    precipitationProbabilityPercent: precipitationProbability,
    weatherCode: current.weather_code,
    isDay: current.is_day === 1,
  };
}
