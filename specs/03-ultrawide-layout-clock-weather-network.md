# 03 — Layout ultrawide 1920×720 con Reloj, Clima y Red

**Estado:** Done
**Depende de:** SPEC 01, SPEC 02
**Fecha:** 2026-10-06

**Objetivo:** Rediseñar el dashboard al layout 4×2 de `resources/liquid_glass_dashboard_2.html`, optimizado para 1920×720, agregando las cards de Fecha y hora, Clima local (Open-Meteo) y Red (LibreHardwareMonitor).

## Alcance

**Incluido:**
- Nuevo grid de 4 columnas × 2 filas (`320px 1fr 1fr 320px`) con estas posiciones, igual que el mockup:
  - Columna 1: Date & Time (fila 1) y Local Weather (fila 2).
  - Columnas 2-3, fila 1: CPU y GPU.
  - Columnas 2-3, fila 2: Storage y Power & Cooling.
  - Columna 4: RAM (fila 1) y Network (fila 2).
- Optimización para un viewport de 1920×720: header + grid caben en 720px de alto total, sin scroll vertical ni horizontal.
- En pantallas desktop más altas que 720px (desde 1400px de ancho), el grid 4×2 no se estira: su alto máximo es 672px (720px menos los 48px del header), igual que el `max-height` del mockup, y queda centrado verticalmente.
- Se conserva el header actual (`FullscreenToggle`, badge de desconexión, `RefreshRateControl`) arriba del grid, compactado para que reste el mínimo alto posible.
- Responsive:
  - El layout 4×2 aplica desde 1400px de ancho.
  - Entre 640px y 1399px, las 8 cards se reacomodan en 2 columnas con scroll vertical.
  - Por debajo de 640px se muestra 1 columna.
  - En ningún caso hay scroll horizontal.
- Se elimina el media query de celular en horizontal (`orientation: landscape and max-height: 500px`). En ese caso aplica el reflow normal.
- **Card Date & Time** (`ClockCard`): hora en formato 24h (`HH:MM:SS`) y fecha larga en inglés (`en-US`, ej. "Tuesday, October 6, 2026"). Se actualiza cada segundo. Es 100% del lado del cliente, sin API.
- **Card Local Weather** (`WeatherCard`) con datos de Open-Meteo:
  - Ícono del clima, temperatura en °C, descripción en inglés y nombre de la ubicación.
  - Humedad %, viento en km/h y probabilidad de lluvia %.
  - Coordenadas y nombre de la ubicación fijos en `.env`.
  - Polling independiente cada 15 minutos.
  - El ícono distingue día/noche con `is_day`: luna en vez de sol para cielo despejado o parcialmente nublado de noche.
  - Antes del primer fetch exitoso se muestra un skeleton solo en esa card.
  - Si un fetch falla, se conserva el último dato válido.
- **Card Network** (`NetworkCard`), con datos de LibreHardwareMonitor:
  - Download en Mbps, Upload en Mbps y Network Utilization en %. Reemplaza el "Latency (Ping)" del mockup.
  - El título es el nombre de la NIC que reporta LHM (ej. "Ethernet").
  - La NIC se configura vía `.env` (`VITE_NETWORK_NIC_ID`).
- **Card Storage**:
  - Se renombra `StorageNetCard` → `StorageCard`, porque la red ya tiene su propia card.
  - El título sigue siendo el nombre del disco.
  - Read y Write se muestran en MB/s (`R: 145 MB/s` / `W: 32 MB/s`, como el mockup).
- **Parseo de throughput con unidad**: los sensores de tipo `Throughput` se leen interpretando el sufijo del `Value` de LHM (`B/s`, `KB/s`, `MB/s`, `GB/s`) y se normalizan a bytes/s antes de convertir. Hoy `findSensorValue` descarta el sufijo, así que un `"1.2 MB/s"` se lee como `1.2`.
- **Card GPU**: el GPU Fan pasa de la caja `fan-row` a una fila compacta inline (ícono + "GPU Fan" + RPM a la derecha), como en el mockup, para que la card quepa en el alto disponible.
- Ajuste de tamaños al mockup en el layout 4×2: gauge `130×75px`, donut `200×200px`, padding de card `20px 24px` y headers de card en posición absoluta.
- El skeleton de carga de sensores cubre las 6 cards que dependen de LHM (CPU, GPU, RAM, Storage, Power, Network). Clock no usa skeleton. Weather tiene el suyo propio.

**No incluido (fuera de este spec):**
- Latencia/ping real (ICMP o RTT HTTP): se descartó en favor de Network Utilization %.
- Geolocalización del navegador o selector de ubicación en la UI: la ubicación es fija en `.env`.
- Pronóstico extendido (horas o días siguientes): solo se muestran las condiciones actuales.
- Selección automática de la NIC con más tráfico, o soporte para varias NICs o varios discos a la vez.
- Configuración de idioma o formato de hora (12h/24h): queda fijo en inglés y 24h, como el mockup.
- Layout compacto especial para celular en horizontal (se elimina).
- Cambios en `PowerCoolCard`, `RamCard` y `CpuCard` más allá de los ajustes de tamaño/CSS del nuevo layout.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

Cambios en `src/types/dashboard.ts`:

```ts
export interface StorageMetrics {
  driveName: string;      // /nvme/1 (HardwareId)
  temperatureC: number;   // /nvme/1/temperature/0
  readRateMBs: number;    // CAMBIA (antes readRateKBs) — /nvme/1/throughput/54, normalizado a MB/s
  writeRateMBs: number;   // CAMBIA (antes writeRateKBs) — /nvme/1/throughput/55, normalizado a MB/s
}

export interface NetworkMetrics {          // NUEVO
  nicName: string;             // Text del nodo con HardwareId = VITE_NETWORK_NIC_ID
  downloadMbps: number;        // {nic}/throughput/8 "Download Speed", bytes/s × 8 / 1e6
  uploadMbps: number;          // {nic}/throughput/7 "Upload Speed", bytes/s × 8 / 1e6
  utilizationPercent: number;  // {nic}/load/1 "Network Utilization"
}

export interface DashboardData {
  cpu: CpuMetrics;
  gpu: GpuMetrics;
  ram: RamMetrics;
  storage: StorageMetrics;
  network: NetworkMetrics;     // NUEVO
  powerCool: PowerCoolMetrics;
}
```

Nuevo `src/types/weather.ts`:

```ts
export interface WeatherData {
  temperatureC: number;                    // current.temperature_2m
  humidityPercent: number;                 // current.relative_humidity_2m
  windSpeedKmh: number;                    // current.wind_speed_10m (km/h, default de Open-Meteo)
  precipitationProbabilityPercent: number; // hourly.precipitation_probability[0]
  weatherCode: number;                     // current.weather_code (WMO)
  isDay: boolean;                          // current.is_day === 1
}

export interface WeatherState {
  data: WeatherData | null;                // null solo antes del primer fetch exitoso
  status: 'loading' | 'connected' | 'disconnected';
}
```

Los estados de `WeatherState` siguen la misma semántica que `SensorDataState` (spec 02).

Request a Open-Meteo (sin API key):

```
GET https://api.open-meteo.com/v1/forecast
  ?latitude={VITE_WEATHER_LAT}&longitude={VITE_WEATHER_LON}
  &current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day
  &hourly=precipitation_probability&forecast_hours=1&timezone=auto
```

Mapeo de código WMO a presentación en `src/constants/weatherCodes.ts`. Una función `describeWeather(code, isDay)` devuelve `{ label: string; Icon: PhosphorIcon }`. Agrupación:
- 0 → Clear.
- 1-2 → Mostly Sunny / Partly Cloudy.
- 3 → Overcast.
- 45-48 → Fog.
- 51-57 → Drizzle.
- 61-67 y 80-82 → Rain.
- 71-77 y 85-86 → Snow.
- 95-99 → Thunderstorm.
- Si `isDay === false`, los códigos 0-2 usan íconos de luna.

Nuevas variables de entorno, agregadas a `.env.example` (versionado), a `.env` (no versionado) y a `ImportMetaEnv` en `src/vite-env.d.ts`:

```
VITE_NETWORK_NIC_ID=/nic/%7B67FF63AB-4AB4-464A-BABB-F5E98067CD88%7D
VITE_WEATHER_LAT=-11.94
VITE_WEATHER_LON=-77.06
VITE_WEATHER_LOCATION_NAME=Comas, Lima
```

`VITE_NETWORK_NIC_ID` es el `HardwareId` literal tal como aparece en `data.json`, con `%7B`/`%7D` incluidos, sin decodificar.

## Plan de implementación

1. **Variables de entorno.**
   - Agregar las 4 variables nuevas a `.env.example` y a `.env`.
   - Tiparlas en `src/vite-env.d.ts`.
   - El dashboard sigue funcionando igual porque nada las consume todavía.
2. **Parseo de throughput.**
   - Agregar en `src/services/sensorApi.ts` una función `findSensorBytesPerSecond(tree, sensorId)`. Lee el número y el sufijo del `Value` (`B/s`, `KB/s`, `MB/s`, `GB/s`) y devuelve bytes/s.
   - Si el sufijo no se reconoce, lanza un error (igual que `findSensorValue`).
3. **Storage en MB/s.**
   - Cambiar `StorageMetrics` a `readRateMBs`/`writeRateMBs`, calculados con `findSensorBytesPerSecond`.
   - Renombrar `StorageNetCard.tsx` → `StorageCard.tsx`, con el formato `R: X MB/s` / `W: X MB/s` del mockup.
   - Actualizar el import en `App.tsx`.
4. **Datos de red.**
   - Agregar `NetworkMetrics` y `DashboardData.network`.
   - Extender `parseSensorTree` usando `VITE_NETWORK_NIC_ID`: nombre con `findHardwareName`, throughput/7 y /8 con `findSensorBytesPerSecond` → Mbps, y load/1 con `findSensorValue`.
5. **NetworkCard.**
   - Crear `src/components/NetworkCard.tsx` con tres filas `net-stat-box` (ícono en caja de color + label + valor con `useAnimatedNumber`): Download (`--cpu-color`), Upload (`--ram-color`) y Utilization (`--gpu-color`).
   - Renderizarla en `App.tsx`.
6. **ClockCard.**
   - Crear `src/components/ClockCard.tsx` con estado local actualizado cada 1000ms vía `setInterval` en un `useEffect`, con limpieza al desmontar.
   - Formato 24h y fecha `en-US` larga.
   - Renderizarla en `App.tsx`, tanto en el estado `loading` como en el estado con datos.
7. **Servicio de clima.**
   - Crear `src/types/weather.ts`.
   - Crear `src/services/weatherApi.ts`: `fetchWeather()` arma la URL de Open-Meteo con las variables de entorno y mapea la respuesta a `WeatherData`.
   - Crear `src/constants/weatherCodes.ts` con `describeWeather`.
8. **Hook de clima.**
   - Crear `src/hooks/useWeather.ts`: polling cada 15 minutos (`900_000` ms), fetch inmediato al montar y estados `loading`/`connected`/`disconnected` con retención del último dato.
   - Si falla, loguea con `console.error`, igual que `useSensorData`.
9. **WeatherCard.**
   - Crear `src/components/WeatherCard.tsx` con el bloque centrado (ícono con glow, temperatura, descripción, ubicación) y la grilla inferior `weather-extra-grid` (humedad, viento, lluvia).
   - Si `status === 'loading'`, se muestra el skeleton de esa card.
   - Renderizarla en `App.tsx` desde `useWeather()`, independiente del estado de sensores.
10. **GPU Fan compacto.** En `GpuCard.tsx`, reemplazar la caja `fan-row` por la fila compacta inline del mockup.
11. **Layout 4×2.**
    - Reescribir el grid en `src/App.css`: base de 1 columna, 2 columnas desde 640px y 4×2 (`320px 1fr 1fr 320px`) desde 1400px, con las posiciones `grid-column`/`grid-row` de las 8 clases `.module-*`.
    - Subir el `max-width` de `.dashboard` a 1920px.
    - Eliminar el media query de landscape `max-height: 500px` y sus overrides.
12. **Ajuste a 720px de alto.**
    - Desde 1400px, `html, body, #root` se fijan a `100dvh` con `overflow: hidden`, `.dashboard` usa `flex: 1; min-height: 0` y `.card` usa `min-height: 0`.
    - Compactar `.app-header` (padding vertical reducido, objetivo ≤ 48px de alto).
    - Aplicar los tamaños del mockup: gauge 130×75, donut 200, padding de card `20px 24px`, tipografías de reloj/clima/red.
    - Agregar los estilos nuevos: `.clock-time`, `.clock-date`, `.weather-*`, `.net-*`.
    - Limitar `.dashboard` a `max-height: 672px` desde 1400px, centrado verticalmente, para que en pantallas más altas las cards mantengan el tamaño del layout de 1920×720.
13. **Skeleton.** Actualizar `SKELETON_MODULES` en `App.tsx` a las 6 cards de sensores (agregar `module-network`).

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] En un viewport de 1920×720, el dashboard muestra las 8 cards en 4 columnas × 2 filas con las posiciones del mockup, y la página no tiene scroll vertical ni horizontal.
- [ ] En 1920×720, ningún contenido de las cards queda recortado (todo el texto, gauges, donut y barras se ven completos).
- [ ] En un viewport desktop más alto (ej. 2000×1300 o 2560×1440), el grid 4×2 mantiene el alto de 1920×720, queda centrado verticalmente, sin scroll y sin cards estiradas.
- [ ] En 1920×720, el header (fullscreen, badge, refresh rate) se ve arriba del grid y ambos caben dentro de los 720px.
- [ ] Con un ancho entre 640px y 1399px, las cards se muestran en 2 columnas. Con menos de 640px, en 1 columna. En ambos casos no hay scroll horizontal.
- [ ] El media query `orientation: landscape and max-height: 500px` ya no existe en `src/App.css`.
- [ ] La card Date & Time muestra la hora en formato `HH:MM:SS` de 24h, se actualiza cada segundo y muestra la fecha en inglés (ej. "Tuesday, October 6, 2026").
- [ ] La card Local Weather muestra temperatura, descripción, ubicación (`VITE_WEATHER_LOCATION_NAME`), humedad, viento y probabilidad de lluvia, obtenidos de Open-Meteo con las coordenadas de `.env`.
- [ ] La card Local Weather hace un fetch al montar y luego uno cada 15 minutos (verificable en la pestaña Network de DevTools).
- [ ] De noche (`is_day = 0`) con cielo despejado, el ícono del clima es una luna, no un sol.
- [ ] Si Open-Meteo falla después de un fetch exitoso, la card de clima conserva el último dato. Antes del primer éxito, muestra un skeleton propio sin afectar a las demás cards.
- [ ] La card Network tiene como título el nombre de la NIC configurada en `VITE_NETWORK_NIC_ID` y muestra Download y Upload en Mbps y Utilization en %.
- [ ] La card Storage muestra Read y Write en MB/s.
- [ ] Un sensor de throughput con `Value` `"1.2 MB/s"` se interpreta como 1.2 MB/s (no como 1.2 KB/s ni 1.2 bytes/s).
- [ ] `src/components/StorageNetCard.tsx` ya no existe y fue reemplazado por `src/components/StorageCard.tsx`.
- [ ] El GPU Fan se muestra como fila compacta inline dentro de la card GPU, sin la caja `fan-row`.
- [ ] Antes del primer fetch exitoso de sensores se muestran 6 skeletons (CPU, GPU, RAM, Storage, Power, Network). Clock se muestra funcionando y Weather sigue su propio estado.
- [ ] `.env.example` contiene `VITE_NETWORK_NIC_ID`, `VITE_WEATHER_LAT`, `VITE_WEATHER_LON` y `VITE_WEATHER_LOCATION_NAME`, y están tipadas en `src/vite-env.d.ts`.

## Decisiones tomadas y descartadas

- **Sí: Open-Meteo como API de clima.** Es gratis, no pide API key y tiene CORS abierto, así que no hay secretos expuestos en el bundle.
- **No: OpenWeatherMap.** Requiere registro y una key que quedaría visible en el frontend.
- **Sí: ubicación fija en `.env` (lat/lon + nombre).** El monitor está en un lugar fijo y así no se piden permisos ni hace falta reverse geocoding.
- **No: geolocalización del navegador.** Puede fallar en modo kiosk/PWA y el nombre del lugar requeriría otra API.
- **Sí: Network Utilization % en lugar de ping.** LHM no expone latencia, y este dato sale del mismo árbol sin lógica extra. Decisión explícita del usuario.
- **No: medir RTT HTTP como "ping".** Sería una aproximación engañosa y agregaría más requests.
- **Sí: mantener el header arriba del grid.** Decisión explícita del usuario. Se compacta para que header + grid quepan en 720px de alto total.
- **No: overlay flotante, ni mover los controles dentro de la card del reloj.**
- **Sí: 4×2 desde 1400px + reflow a 2 o 1 columna.** Se optimiza para 1920×720 sin romper otros tamaños de pantalla.
- **No: layout fijo solo para 1920×720.**
- **Sí: eliminar el layout compacto de celular en horizontal.** Decisión explícita del usuario. Mantener una versión comprimida de 8 cards no aporta para el caso de uso principal.
- **Sí: NIC configurable vía `VITE_NETWORK_NIC_ID`.** Hay 8 NICs en `data.json`, y la correcta puede cambiar sin tocar código.
- **No: NIC hardcodeada, ni autodetección por tráfico.** La autodetección haría que el título y los datos salten entre interfaces.
- **Sí: títulos de Storage y Network con el nombre del hardware que reporta LHM.** Mantiene el criterio actual de Storage (spec 02).
- **No: títulos fijos "SSD Storage" / "Network Connection" del mockup.**
- **Sí: unidades fijas como el mockup (red en Mbps, disco en MB/s), normalizando el sufijo de LHM.** Corrige además el bug latente de `findSensorValue`, que ignora la unidad en sensores de throughput.
- **No: unidad automática según la magnitud.**
- **Sí: clima cada 15 minutos con retención del último dato.** Open-Meteo actualiza las condiciones actuales cada ~15 minutos, así que un polling más frecuente no aporta. Usa el mismo patrón de estados que `useSensorData`.
- **Sí: ícono día/noche con `is_day`.** Evita mostrar un sol a medianoche.
- **Sí: renombrar `StorageNetCard` → `StorageCard`.** La red tiene ahora su propia card, así que el nombre anterior sería engañoso.
- **Sí: GPU Fan como fila compacta.** Sigue al mockup y es necesario para que la card GPU quepa en ~330px de alto.
- **Sí: alto máximo de 672px para el grid 4×2, centrado verticalmente.** En monitores más altos las cards se estiraban y el contenido quedaba flotando. Sigue el `max-height: 720px` del mockup.
- **No: escalar las cards a todo el alto disponible.** Deforma la proporción del diseño, que está pensado para 1920×720.
- **Sí: entre 640px y 1399px, CPU y GPU ocupan las 2 columnas.** A media columna, el gauge y las barras no caben en anchos chicos (~300px). Se mantiene el comportamiento previo a este spec.
- **Sí: Read/Write de Storage con 1 decimal.** Con enteros, una tasa normal de 0.47 MB/s se vería como "0".
- **Sí: ícono del GPU Fan estático en la fila compacta.** Sigue al mockup. El ventilador animado se mantiene solo en Power & Cooling.
- **Sí: el código WMO 1 se muestra como "Mostly Sunny" también de noche.** De noche solo cambia el ícono a luna; cambiar el label queda para un spec futuro.
- **Sí: `body` con `width: 100%` en vez de `100vw`.** En Windows, `100vw` incluye el ancho del scrollbar y generaba scroll horizontal en los layouts de 2 y 1 columna.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| El factor de los sufijos de LHM (`KB/s`, `MB/s`) puede ser 1024 o 1000, según la versión de LHM. | Usar 1024 (convención de LHM) y validarlo durante la implementación comparando con el Administrador de tareas. El factor queda como constante en `sensorApi.ts`. |
| `VITE_NETWORK_NIC_ID` mal copiado (por ejemplo, con `{}` decodificados en vez de `%7B`/`%7D`) hace que `findHardwareName` lance error, y todo el fetch de sensores pasa a `disconnected`. | Documentar en `.env.example` que el valor es el `HardwareId` literal de `data.json`. Loguear el `HardwareId` no encontrado (`findHardwareName` ya lo incluye en el mensaje). |
| Con 720px de alto y el header arriba, cada fila del grid queda en ~310-320px. La card GPU (gauge + 2 barras + fan) y la de clima son las más justas. | Se aplican los tamaños del mockup y la fila compacta del GPU Fan. El criterio de "nada recortado en 1920×720" se verifica visualmente con DevTools en ese tamaño exacto. |
| Open-Meteo caído o sin internet en la red local. | La card de clima conserva el último dato o queda en skeleton. El resto del dashboard (que habla con LHM por LAN) no se ve afectado. |
| `backdrop-filter` en 8 cards a 1920px de ancho puede costar rendimiento en hardware modesto. | Ya está en uso en 5 cards sin problemas reportados. Si aparece jank, se evalúa en un spec aparte. |
