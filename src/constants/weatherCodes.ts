import {
  Sun,
  Moon,
  CloudSun,
  CloudMoon,
  Cloud,
  CloudFog,
  CloudRain,
  CloudSnow,
  CloudLightning,
} from '@phosphor-icons/react';
import type { Icon as PhosphorIcon } from '@phosphor-icons/react';

export interface WeatherDescription {
  label: string;
  Icon: PhosphorIcon;
}

function inRange(code: number, min: number, max: number): boolean {
  return code >= min && code <= max;
}

/** Maps a WMO weather code (as returned by Open-Meteo) to a label and icon. */
export function describeWeather(code: number, isDay: boolean): WeatherDescription {
  if (code === 0) {
    return { label: 'Clear', Icon: isDay ? Sun : Moon };
  }
  if (code === 1) {
    return { label: 'Mostly Sunny', Icon: isDay ? Sun : Moon };
  }
  if (code === 2) {
    return { label: 'Partly Cloudy', Icon: isDay ? CloudSun : CloudMoon };
  }
  if (code === 3) {
    return { label: 'Overcast', Icon: Cloud };
  }
  if (inRange(code, 45, 48)) {
    return { label: 'Fog', Icon: CloudFog };
  }
  if (inRange(code, 51, 57)) {
    return { label: 'Drizzle', Icon: CloudRain };
  }
  if (inRange(code, 61, 67) || inRange(code, 80, 82)) {
    return { label: 'Rain', Icon: CloudRain };
  }
  if (inRange(code, 71, 77) || inRange(code, 85, 86)) {
    return { label: 'Snow', Icon: CloudSnow };
  }
  if (inRange(code, 95, 99)) {
    return { label: 'Thunderstorm', Icon: CloudLightning };
  }
  return { label: 'Unknown', Icon: Cloud };
}
