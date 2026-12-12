# 04 — Mockup v3: gauges con gradiente, RAM gauge, Storage, Network y Pomodoro visual

**Estado:** Implementado
**Depende de:** SPEC 02, SPEC 03
**Fecha:** 2026-10-06

**Objetivo:** Llevar el dashboard al diseño de `resources/liquid_glass_dashboard_3.html`: gauges con gradiente y glow, RAM como gauge, nuevo layout de Storage, total transferido en Network, "Feels like" en Weather y un botón Pomodoro solo visual.

## Alcance

**Incluido:**
- **Gauges (CPU, GPU, RAM):**
  - El arco de relleno usa un gradiente lineal y el filtro `glow` del mockup, en vez de un color plano.
  - Gradientes: `cpuGrad` (`#00ff87` → `#a8ff78`), `gpuGrad` (`#00e5ff` → `#1200ff`), `ramGrad` (`#d03dff` → `#ff2a55`).
  - Los `<defs>` (3 gradientes + filtro `glow`) se definen una sola vez en un SVG oculto a nivel de `App`.
  - Tamaño del gauge `150×85px`, valor en `1.6rem`, unidad en `0.9rem`, label en `0.75rem` con `letter-spacing: 0.05em`.
- **Bloque de stats bajo el gauge (`.stats-container.gauge-stats`):**
  - Caja con fondo `rgba(0,0,0,0.25)`, borde, `border-radius: 20px`, padding `16px 20px` y sombra interior, como el mockup.
  - Ancho `82%`, centrada.
  - `.top-module-content` pasa a columna centrada (`gap: 20px`, `padding-top: 30px`).
- **Card RAM:**
  - El donut se reemplaza por un `Gauge` (valor `usedGB`, máximo `totalGB`, unidad `GB`, label `CONSUMED`, gradiente `ramGrad`).
  - Debajo, una caja `gauge-stats` centrada con el dato grande **Available** (`/ram/data/1`, ej. "12.6 GB available") y la línea "Total Capacity: 31.8 GB".
  - Reemplaza los "6000 MHz" del mockup, porque LHM no expone la frecuencia de la RAM.
  - Título de la card: "RAM Memory", como el mockup.
- **Card Storage:**
  - El título sigue siendo el nombre del disco que reporta LHM (criterio de spec 03).
  - Fila "Space Used" con valor `usado / total` y barra de progreso con gradiente `#ffffff` → `#a0a0a5`.
  - Debajo, una caja `stats-container` horizontal con tres columnas: Read Speed (izquierda), Temperature (centro) y Write Speed (derecha).
  - Read y Write siguen en MB/s con 1 decimal (spec 03).
- **Card Network:**
  - Labels "Download Rate" y "Upload Rate".
  - La tercera fila pasa a "Data Transferred (Total)" en GB: suma de Data Downloaded (`{nic}/data/3`) + Data Uploaded (`{nic}/data/2`), acumulados desde que arrancó LHM.
  - Ícono `ArrowsLeftRight` en la tercera fila.
  - Se elimina Network Utilization % de la card y del modelo.
- **Card Local Weather:**
  - Nuevo dato "Feels X°C" (sensación térmica, `apparent_temperature` de Open-Meteo) con ícono termómetro naranja (`#ff9800`).
  - La grilla inferior pasa a 2×2: Hum, viento, Rain, Feels.
  - Textos cortos del mockup: "65% Hum", "10% Rain".
  - Tamaños del mockup: ícono `3.5rem`, temperatura `2.5rem`, grilla con `gap: 12px 8px` y celdas alineadas a la izquierda.
- **Card Date & Time:**
  - Botón "🍅 Pomodoro Timer" bajo la fecha, con el estilo `.pomodoro-btn` del mockup (gradiente rojo, borde, sombra, hover que sube 2px).
  - El botón no tiene `onClick`: es solo visual.
- **Contenido de Storage, Power y Network:** ancho `82%` centrado, para alinearse con la fila superior.
- **Headers de card:** `z-index: 10`, para quedar por encima del contenido.
- Se elimina `DonutChart.tsx` y sus estilos (`.ram-content`, `.donut-*`).

**No incluido (fuera de este spec):**
- Funcionalidad del Pomodoro (timer, estados, sonido, notificaciones, persistencia). Va en su propio spec.
- Frecuencia real de la RAM (MHz): LHM no la expone y no se calculará desde timings SPD.
- Título fijo "M.2 NVMe SSD" en Storage: se mantiene el nombre de LHM.
- Network Utilization % (se elimina; no se mueve a otra card).
- Reinicio o persistencia del contador "Data Transferred": es el acumulado de LHM y se reinicia cuando LHM se reinicia.
- Soporte de varios discos o varias NICs.
- Cambios en el grid 4×2, el responsive, el header de la app o el polling (todo eso es de spec 03).
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

Cambios en `src/types/dashboard.ts`:

```ts
export interface RamMetrics {
  usedGB: number;       // /ram/data/0 "Memory Used"
  availableGB: number;  // NUEVO — /ram/data/1 "Memory Available"
  totalGB: number;      // usedGB + availableGB
}

export interface StorageMetrics {
  driveName: string;      // /nvme/1 (HardwareId)
  temperatureC: number;   // /nvme/1/temperature/0
  usedGB: number;         // NUEVO — totalGB − /nvme/1/data/31 "Free Space"
  totalGB: number;        // NUEVO — /nvme/1/data/32 "Total Space"
  readRateMBs: number;    // /nvme/1/throughput/54
  writeRateMBs: number;   // /nvme/1/throughput/55
}

export interface NetworkMetrics {
  nicName: string;
  downloadMbps: number;        // {nic}/throughput/8
  uploadMbps: number;          // {nic}/throughput/7
  totalTransferredGB: number;  // NUEVO — {nic}/data/3 "Data Downloaded" + {nic}/data/2 "Data Uploaded"
  // ELIMINADO: utilizationPercent
}
```

Cambio en `src/types/weather.ts`:

```ts
export interface WeatherData {
  // ...campos actuales sin cambios
  apparentTemperatureC: number; // NUEVO — current.apparent_temperature
}
```

El request a Open-Meteo agrega `apparent_temperature` al parámetro `current`.

Parseo de sensores `Data` con unidad: los valores de `/nvme/1/data/*` y `{nic}/data/*` se leen interpretando el sufijo (`MB`, `GB`, `TB`) y se normalizan a GB, con el mismo patrón que `findSensorBytesPerSecond` (spec 03). Función nueva en `src/services/sensorApi.ts`: `findSensorGigabytes(tree, sensorId)`. Si el sufijo no se reconoce, lanza error.

Formato de "Space Used" (`formatStorageSize` en `StorageCard.tsx`):
- Menos de 1000 GB: entero + " GB" (ej. "292 GB / 500 GB").
- Desde 1000 GB: 1 decimal + " TB" (ej. "345 GB / 1.0 TB").
- El ancho de la barra es `usedGB / totalGB × 100`.

## Plan de implementación

1. **Parseo de datos con unidad.**
   - Agregar `findSensorGigabytes` en `src/services/sensorApi.ts` (sufijos `MB`, `GB`, `TB` → GB).
   - Nada lo consume todavía; el dashboard sigue igual.
2. **Modelo y parser.**
   - Actualizar `RamMetrics`, `StorageMetrics` y `NetworkMetrics` según el modelo de datos.
   - Extender `parseSensorTree`: `availableGB`, `usedGB`/`totalGB` del disco y `totalTransferredGB` de la NIC.
   - Quitar `utilizationPercent` del parser.
   - En `NetworkCard.tsx`, reemplazar la fila de Utilization por "Data Transferred (Total)" con ícono `ArrowsLeftRight` y renombrar labels a "Download Rate"/"Upload Rate", para que el build no se rompa.
3. **Defs SVG globales.**
   - Crear `src/components/GaugeDefs.tsx` con el SVG oculto (`width:0; height:0; position:absolute; aria-hidden`) que define `cpuGrad`, `gpuGrad`, `ramGrad` y `glow`.
   - Renderizarlo una vez en `App.tsx`, tanto en estado `loading` como con datos.
4. **Gauge con gradiente.**
   - En `Gauge.tsx`, el arco de relleno usa `stroke="url(#<gradientId>)"` y `filter="url(#glow)"`. La prop `color` se reemplaza por `gradientId`.
   - Se mantiene el radio 40 y `ARC_LENGTH` actuales (el `35` del mockup no es un radio válido para esa cuerda).
   - Actualizar `CpuCard` y `GpuCard` para pasar `cpuGrad` / `gpuGrad`.
   - Ajustar en `App.css` los tamaños de `.gauge-container`, `.gauge-value`, `.gauge-label` y la unidad.
5. **Caja de stats.**
   - Agregar `.gauge-stats` y los nuevos estilos de `.stats-container` y `.top-module-content` en `App.css`.
   - Aplicar `gauge-stats` en CPU y GPU.
6. **RAM como gauge.**
   - Reescribir `RamCard.tsx`: título "RAM Memory", `Gauge` con `ramGrad` y label `CONSUMED`, y caja con Available + "Total Capacity".
   - Borrar `src/components/DonutChart.tsx` y los estilos `.ram-content`/`.donut-*`.
7. **Storage.**
   - Reescribir `StorageCard.tsx`: fila Space Used con `formatStorageSize` y barra, y caja horizontal Read | Temperature | Write.
   - Borrar los estilos `.minimal-*` si quedan sin uso.
8. **Ancho 82%.** Aplicar `width: 82%` centrado a `.minimal-list`, `.power-content` y `.net-content`.
9. **Weather.**
   - Agregar `apparent_temperature` en `weatherApi.ts` y `apparentTemperatureC` en `WeatherData`.
   - En `WeatherCard.tsx`, grilla 2×2 con "X% Hum", viento, "X% Rain" y "Feels X°C".
   - Ajustar los tamaños de `.weather-*` al mockup.
10. **Pomodoro visual.** Agregar en `ClockCard.tsx` el `<button className="pomodoro-btn">` sin `onClick` y sus estilos (incluido `:hover`) en `App.css`.
11. **Headers.** Agregar `z-index: 10` a `.header` de las cards.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] Los arcos de los gauges de CPU, GPU y RAM se ven con gradiente (`cpuGrad`, `gpuGrad`, `ramGrad`) y glow, no con color plano.
- [ ] Los `<linearGradient>` y el `<filter id="glow">` existen una sola vez en el DOM.
- [ ] En CPU y GPU, las barras de stats están dentro de una caja oscura con borde redondeado, al 82% del ancho de la card y centrada.
- [ ] La card RAM se titula "RAM Memory", muestra un gauge semicircular con los GB consumidos y el label "CONSUMED", y debajo los GB disponibles y "Total Capacity: X GB".
- [ ] `src/components/DonutChart.tsx` ya no existe y no quedan clases `.donut-*` ni `.ram-content` en `App.css`.
- [ ] La card Storage tiene como título el nombre del disco de LHM y muestra "Space Used" con valor `usado / total` y barra proporcional.
- [ ] Con `Total Space` = 500.1 GB y `Free Space` = 208.4 GB, Space Used muestra "292 GB / 500 GB" y la barra está al ~58%.
- [ ] La card Storage muestra Read Speed, Temperature y Write Speed en una caja horizontal de tres columnas.
- [ ] La card Network muestra "Download Rate", "Upload Rate" y "Data Transferred (Total)" en GB, igual a Data Downloaded + Data Uploaded de LHM.
- [ ] No queda `utilizationPercent` en `src/`.
- [ ] Un sensor `Data` con `Value` `"512.0 MB"` se interpreta como 0.5 GB, y uno con `"1.2 TB"` como 1200 GB (o 1228.8 si el factor es 1024, según la constante elegida).
- [ ] La card Local Weather muestra una grilla 2×2 con humedad, viento, probabilidad de lluvia y sensación térmica ("Feels X°C") de Open-Meteo.
- [ ] La card Date & Time muestra el botón "🍅 Pomodoro Timer" con el estilo del mockup. Al pasar el mouse sube y se ilumina. Al hacer clic no pasa nada y no hay errores en consola.
- [ ] El contenido de Storage, Power & Cooling y Network ocupa el 82% del ancho de su card, centrado.
- [ ] En un viewport de 1920×720, ningún contenido de las cards queda recortado (en especial GPU, RAM, Storage y Clock con el botón).
- [ ] En 1920×720 la página sigue sin scroll vertical ni horizontal.

## Decisiones tomadas y descartadas

- **Sí: Available GB en lugar de "6000 MHz" en la card RAM.** LHM no expone la frecuencia de la RAM, y Available complementa al gauge (consumido) sin repetir información. Decisión explícita del usuario.
- **No: frecuencia fija en `.env`.** Se descartó a favor de un dato en vivo.
- **No: calcular MHz desde los timings SPD.** Daría la velocidad JEDEC, no la real con XMP/EXPO, y sería engañoso.
- **No: Memory Load % ni Virtual Memory.** El % es redundante con el gauge, y el commit de memoria virtual es poco intuitivo.
- **Sí: Pomodoro solo visual, sin `onClick`.** Decisión explícita del usuario. El timer completo es una feature con sus propios estados y merece su propio spec.
- **No: `alert()` como el mockup, ni botón deshabilitado.** El `alert` bloquea la UI de un dashboard en modo kiosk, y deshabilitado pierde el hover del diseño.
- **Sí: "Data Transferred (Total)" = Downloaded + Uploaded, reemplazando Utilization %.** Decisión explícita del usuario, sigue al mockup.
- **No: mostrar ambos (4 filas).** No cabe en ~310px de alto.
- **Sí: Storage con layout del mockup, conservando la temperatura y el nombre del disco de LHM.** Decisión explícita del usuario. La temperatura va en la columna central de la caja Read/Write para no sumar alto.
- **No: título fijo "M.2 NVMe SSD".** Mantiene el criterio de títulos con nombre real de spec 03.
- **No: temperatura del disco como fila con barra.** Suma ~40px de alto en una card que ya va justa.
- **Sí: Space Used calculado como Total − Free.** `Used Space` (`load/30`) es un %, y Total/Free dan GB directos y coherentes entre sí.
- **Sí: `<defs>` de gradientes y glow una sola vez en `App`.** Repetirlos dentro de cada `Gauge` duplicaría IDs en el DOM, que es HTML inválido y puede hacer que el navegador use el gradiente equivocado.
- **Sí: prop `gradientId` en `Gauge` en vez de `color`.** Las tres instancias usan gradiente, así que el color plano queda sin uso.
- **Sí: mantener radio 40 en el arco del gauge.** El mockup usa `A 35 35` para una cuerda de 80, que el navegador corrige escalando el radio. El valor actual ya es el correcto y `ARC_LENGTH` depende de él.
- **Sí: eliminar `DonutChart.tsx`.** Decisión explícita del usuario. Queda como dead code, mismo criterio que con `mockDashboardData` en spec 02.
- **Sí: "Feels X°C" con `apparent_temperature` de Open-Meteo.** Viene en el mismo request, sin costo extra.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| El gauge de 150×85 y la caja de stats con padding agregan alto. La card GPU (gauge + 2 barras + fan) puede no caber en ~310px a 1920×720. | Se verifica con DevTools en 1920×720 exacto. Si no cabe, se reduce `gap` de `.top-module-content` o el padding de `.stats-container` solo en el layout 4×2, sin cambiar el diseño. |
| El botón Pomodoro agrega ~64px a la card Clock, que comparte columna de 320px con Weather. | El reloj usa `3.5rem`. Se verifica visualmente que hora, fecha y botón quepan sin recorte. |
| El factor de los sufijos `MB`/`GB`/`TB` de LHM puede ser 1024 o 1000. | Misma constante y criterio que el throughput de spec 03, compartida en `sensorApi.ts`. |
| El `filter="url(#glow)"` en 3 gauges que se animan cada segundo puede costar rendimiento junto con `backdrop-filter`. | El blur es chico (`stdDeviation 2.5`) sobre paths pequeños. Si aparece jank, se evalúa en un spec aparte. |
| "Data Transferred" se reinicia a 0 cuando LHM se reinicia, y puede parecer un bug. | Queda documentado como comportamiento esperado. La persistencia queda fuera de alcance. |

## Lo que **no** está en este spec

- Funcionalidad del Pomodoro.
- Frecuencia de la RAM.
- Título fijo "M.2 NVMe SSD".
- Network Utilization %.
- Persistencia del total transferido.
- Cambios de grid, responsive, header o polling.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
