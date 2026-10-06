export interface WeatherData {
  temperatureC: number; // current.temperature_2m
  apparentTemperatureC: number; // current.apparent_temperature (feels like)
  humidityPercent: number; // current.relative_humidity_2m
  windSpeedKmh: number; // current.wind_speed_10m (km/h, Open-Meteo default)
  precipitationProbabilityPercent: number; // hourly.precipitation_probability[0]
  weatherCode: number; // current.weather_code (WMO)
  isDay: boolean; // current.is_day === 1
}

export interface WeatherState {
  data: WeatherData | null; // null only before the first successful fetch
  status: 'loading' | 'connected' | 'disconnected';
}
