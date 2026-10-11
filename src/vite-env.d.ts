/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SENSOR_API_URL: string;
  readonly VITE_NETWORK_NIC_ID: string;
  readonly VITE_WEATHER_LAT: string;
  readonly VITE_WEATHER_LON: string;
  readonly VITE_WEATHER_LOCATION_NAME: string;
  readonly VITE_CAMERA_NAME: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
