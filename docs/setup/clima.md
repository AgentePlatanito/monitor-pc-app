# Clima (Open-Meteo)

El reloj muestra el clima actual de una ubicación fija con [Open-Meteo](https://open-meteo.com/): ícono, °C, descripción y nombre del lugar. En Home suma humedad, viento, lluvia y sensación térmica. **No necesita API key ni cuenta.**

## Variables en `.env`

```env
VITE_WEATHER_LAT=40.4168
VITE_WEATHER_LON=-3.7038
VITE_WEATHER_LOCATION_NAME=Mi ciudad
```

- `VITE_WEATHER_LAT` / `VITE_WEATHER_LON`: coordenadas decimales (negativas al sur del ecuador y al oeste de Greenwich).
- `VITE_WEATHER_LOCATION_NAME`: el texto que se muestra junto al clima. Es solo una etiqueta, no se usa para buscar.

## Cómo obtener las coordenadas

- **Google Maps:** clic derecho sobre tu ciudad → el primer elemento del menú son las coordenadas (`40.4168, -3.7038`); un clic las copia.
- **Open-Meteo:** en [open-meteo.com/en/docs](https://open-meteo.com/en/docs) el buscador de ubicación rellena latitud y longitud.

Dos decimales bastan (≈1 km).

## Comportamiento

- Se consulta al cargar y cada 15 minutos, en todos los modos.
- Si una consulta falla, se mantienen los últimos datos. Sin coordenadas válidas el clima no aparece y el resto del reloj funciona igual.
- Tras cambiar `.env`, reinicia `npm run dev` o ejecuta `scripts\monitor.bat restart` (las variables `VITE_` entran en el build).
