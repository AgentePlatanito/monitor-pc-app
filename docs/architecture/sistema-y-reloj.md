# System y Clock

Guía de los sensores (vista System), del polling y de la card de reloj con el clima (specs 02, 03, 04, 11 y 27).

## Datos de sensores

- Fuente: el web server de LibreHardwareMonitor / OpenHardwareMonitor. `resources/data.json` es una respuesta de ejemplo.
- Forma: un árbol recursivo de nodos (`Text`, `Min`, `Value`, `Max`, `SensorId` / `HardwareId`, `Type`, `Children`). Toda lógica de datos debe recorrer `Children` y buscar sensores por `SensorId` / `Type`, no esperar un objeto plano de métricas.
- `src/services/sensorApi.ts`:
  - `fetchSensorTree()` pide `VITE_SENSOR_API_URL` desde el navegador (sin proxy).
  - `findSensorNode` / `findHardwareNode` recorren el árbol; `findSensorValue`, `findSensorGigabytes` y `findSensorBytesPerSecond` leen y convierten valores, y lanzan un error si el sensor no existe o la unidad no se reconoce.
  - `findSensorMax` lee el número de `Max` (el máximo observado desde que arrancó LHM, no un límite de hardware). Si el nodo no trae `Max` o no es numérico devuelve `0`. Alimenta `cpu.clockMaxMHz`, `powerCool.cpuPowerMaxW` y `powerCool.gpuPowerMaxW`.
  - `parseSensorTree()` arma `DashboardData` (`src/types/dashboard.ts`) con `SensorId` **fijos de esta PC** (`/intelcpu/0/…`, `/gpu-amd/0/…`, `/nvme/1/…`, `/lpc/nct6798d/0/fan/2`). La NIC viene de `VITE_NETWORK_NIC_ID`: el `HardwareId` literal de LHM, con `%7B` / `%7D` codificados. Otra PC con otro hardware necesita ajustar esos IDs.
  - `FAN_LABEL = 'SYS FAN 2'` es estático: LHM reporta ese header como "Fan #3" y el nombre amigable no está en el árbol.
  - La red se muestra en megabits por segundo decimales, como el Administrador de tareas.

## Polling (`src/hooks/useSensorData.ts`)

- `useSensorData(intervalMs, enabled)`. `App.tsx` pasa `enabled = view === 'system'`: fuera de System no hay fetch ni intervalo.
- Al pausar (`enabled` pasa a `false`) solo se detienen el fetch y el intervalo, y `refresh()` queda como no-op. `data`, `status` y `dataRef` se conservan en memoria (el hook vive en `App.tsx`, que no se desmonta): volver a System pinta las cards con el último dato y su último `status` y hace un fetch inmediato. No se persiste nada: tras recargar, la primera visita a System muestra los skeletons.
- `intervalMs = null` es el modo manual: sin polling automático, solo `refresh()`.
- Estados: `loading` → `connected`. Un fallo con datos previos pasa a `disconnected` y conserva los datos; sin datos sigue en `loading`.
- `RefreshRateControl.tsx` usa `REFRESH_RATE_OPTIONS` (`src/constants/refreshRate.ts`): 0.5 s, 1 s, 2 s, 3 s, 4 s y Manual. Arranca en 1 s y no se persiste.

## Módulos de System

- CPU y GPU (`CpuCard`, `GpuCard`): gauge + barras de temperatura / frecuencia o VRAM.
- RAM (`RamCard`): donut.
- Storage y Network (`StorageCard`, `NetworkCard`): lecturas tipográficas. Network tiene al pie la fila `Total transferred` (descargado + subido): `12.4 GB` por debajo de 1024 GB y `1.50 TB` desde ahí.
- Power & Cool (`PowerCoolCard`): vatios + RPM de ventilador animado.
- **Escala de barras** (`src/constants/sensorScales.ts`): Clock Speed, CPU Power y GPU Power usan `scalePercent(value, max, floor)` = `value / Math.max(max, floor) * 100`, limitado a 0–100, con el `Max` de LHM y un piso (`CPU_CLOCK_FLOOR_MHZ = 5000`, `CPU_POWER_FLOOR_W = 125`, `GPU_POWER_FLOOR_W = 200`). El piso evita que la barra se llene cuando LHM lleva poco abierto; si el hardware lo supera, la escala crece con el `Max`. Un pico espurio en el `Max` de LHM (p. ej. miles de W en la potencia de un Intel) deja la barra casi vacía hasta que se reinician los Min/Max en LHM. Las barras de temperatura y VRAM no usan esta escala.
- **Números animados** (`src/hooks/useAnimatedNumber.ts`): cada valor numérico interpola con `requestAnimationFrame` en 350 ms (ease-out cúbica) desde el valor mostrado hasta el nuevo. Al montar muestra el valor directo, sin contar desde 0, y con `prefers-reduced-motion: reduce` salta sin animar. Las barras interpolan aparte por CSS (`transition: width 0.5s`).
- Gauges y donuts son **SVG inline hecho a mano** (`Gauge.tsx`, `GaugeDefs.tsx`, `StatBar.tsx`), no una librería de gráficos. Sigue la estructura SVG del mockup.
- Mientras carga, `App.tsx` pinta un `.skeleton-card` por módulo (ver [layout-y-estilos.md](layout-y-estilos.md)).

## Clock card

- `ClockCard.tsx` se muestra en **todos** los modos: hora + fecha con el clima integrado (`WeatherInline.tsx`). No hay una card de clima aparte.
- Los tamaños cambian por modo con CSS.
- Los mini-stats de humedad / viento / lluvia / sensación térmica solo aparecen en Home.
- En System recibe el slot `systemControls`: el badge "Disconnected" (cuando `status === 'disconnected'`) y el selector de frecuencia (`RefreshRateControl.tsx`).

## Clima

- `src/hooks/useWeather.ts` + `src/services/weatherApi.ts`: Open-Meteo (`https://api.open-meteo.com/v1/forecast`), sin API key.
- Ubicación fija desde `VITE_WEATHER_LAT`, `VITE_WEATHER_LON` y `VITE_WEATHER_LOCATION_NAME`.
- Polling cada 15 min (`WEATHER_POLL_INTERVAL_MS`), en todos los modos. Un fallo conserva los últimos datos (`disconnected`).
- Los códigos de tiempo se traducen a íconos y textos en `src/constants/weatherCodes.ts`.
