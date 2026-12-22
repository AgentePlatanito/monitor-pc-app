# 27 — System: números animados, barras a escala y datos conservados al volver

**Estado:** Implementado
**Depende de:** SPEC 02, SPEC 04, SPEC 11
**Fecha:** 2026-12-22

**Objetivo:** Que la vista System anime sus números, escale las barras de Clock Speed y de vatios con el `Max` de LibreHardwareMonitor, muestre el tráfico de red acumulado y no vuelva a los skeletons al regresar a la vista.

## Por qué existe este spec

La auditoría del proyecto dejó en la fase P0 ("Quick Wins & Bugs") cinco puntos. El spec 24 resolvió tres: las exclusiones de lint, el esquema de Notion y la protección de borradores en `SideDock`. El spec 26 cerró además la exposición a la LAN (P1). Quedan los dos de System (puntos 4 y 5 de la hoja de ruta), que corresponden a tres secciones del informe:

1. **§2.3:** `src/hooks/useAnimatedNumber.ts` solo hace `return targetValue;`. Lo usan `Gauge`, `StatBar`, `GpuCard`, `RamCard`, `StorageCard`, `NetworkCard` y `PowerCoolCard`. Los números saltan en cada tick mientras las barras interpolan con `transition: width 0.5s ease`.
2. **§2.4:**
   - `CpuCard.tsx` pasa `percent={80}` fijo a la barra de Clock Speed.
   - `PowerCoolCard.tsx` pasa los vatios como porcentaje (`percent={metrics.cpuPowerW}` y `percent={metrics.gpuPowerW}`). Con más de 100 W la barra queda clavada al tope.
   - `sensorApi.ts` calcula `network.totalTransferredGB`, pero `NetworkCard.tsx` no lo muestra.
3. **§4.1 (fila System), en la hoja de ruta P0 como "caché stale-while-revalidate":** `useSensorData` descarta los datos al pausar. Salir de System y volver muestra otra vez los seis skeletons.

## Alcance

**Incluido:**

- **`useAnimatedNumber` real (`src/hooks/useAnimatedNumber.ts`):**
  - Misma firma: `useAnimatedNumber(targetValue: number): number`.
  - Al montar devuelve `targetValue` directo (no cuenta desde 0).
  - Cuando cambia `targetValue`, interpola con `requestAnimationFrame` desde el valor **mostrado en ese momento** hasta el nuevo, en `ANIMATION_MS = 350` con curva ease-out cúbica (`1 - (1 - t)^3`).
  - Si llega un valor nuevo a mitad de animación, la siguiente arranca desde el valor mostrado (sin saltos).
  - Con `prefers-reduced-motion: reduce` (consultado con `matchMedia` al empezar cada animación) devuelve el valor nuevo sin animar.
  - Cancela el frame pendiente al desmontar.
  - Los siete componentes que ya la importan no cambian su llamada.
- **Escala de barras con el `Max` de LHM y un piso:**
  - `SensorNode` (`src/services/sensorApi.ts`) suma `Max?: string`.
  - Nueva función `findSensorMax(tree, sensorId): number` en `sensorApi.ts`: lee el número de `Max` con la misma regex que `findSensorValue`. Si el nodo no trae `Max` o no es numérico, devuelve `0` (el piso decide).
  - `DashboardData` suma tres campos (ver Modelo de datos): `cpu.clockMaxMHz`, `powerCool.cpuPowerMaxW` y `powerCool.gpuPowerMaxW`, leídos de los mismos `SensorId` que el valor.
  - Nuevo archivo `src/constants/sensorScales.ts`:
    - `CPU_CLOCK_FLOOR_MHZ = 5000`, `CPU_POWER_FLOOR_W = 125` y `GPU_POWER_FLOOR_W = 200`.
    - Función pura `scalePercent(value, max, floor)`: `value / Math.max(max, floor) * 100`, limitada a `0–100`.
  - `CpuCard.tsx`: Clock Speed usa `scalePercent(metrics.clockMHz, metrics.clockMaxMHz, CPU_CLOCK_FLOOR_MHZ)` en lugar de `80`.
  - `PowerCoolCard.tsx`: CPU Power y GPU Power usan `scalePercent` con `cpuPowerMaxW` / `CPU_POWER_FLOOR_W` y `gpuPowerMaxW` / `GPU_POWER_FLOOR_W`.
  - Las barras de temperatura y VRAM no cambian.
- **Tráfico acumulado en `NetworkCard.tsx`:**
  - Una fila al pie, debajo de Download y Upload, dentro de `.net-content`: etiqueta `Total transferred` (estilo `.stat-label`) y el valor alineado a la derecha.
  - Formato: por debajo de `1024` GB, `"12.4 GB"` (1 decimal); desde `1024` GB, `"1.50 TB"` (2 decimales, `GB / 1024`).
  - El valor usa `tabular-nums` y pasa por `useAnimatedNumber` (sobre los GB, antes de formatear).
  - Las reglas nuevas van en `src/App.css` junto a `/* Network Module */`. Si la fila no entra en la card a 1920×720, se reduce `gap` o `margin-top` de `.net-content` en System.
- **Datos conservados al volver a System (`src/hooks/useSensorData.ts`):**
  - Se elimina el efecto de limpieza que, al pasar `enabled` a `false`, ponía `dataRef.current = null` y el estado en `{ data: null, status: 'loading' }`.
  - Al pausar solo se detienen el fetch y el intervalo, y `pollRef` vuelve a un no-op. `data`, `status` y `dataRef` se conservan en memoria (el hook vive en `App.tsx`, que no se desmonta). No se persiste nada.
  - Al volver a System se pintan las cards con el último dato y su último `status`, y se hace un fetch inmediato (como hoy al habilitar). Si ese fetch falla, pasa a `disconnected` conservando los datos (comportamiento actual).
  - La primera vez que se abre System en la sesión sigue mostrando los skeletons (`status === 'loading'`, `data === null`).
  - Se actualiza el JSDoc de `enabled`.
- **Documentación:**
  - `docs/architecture/sistema-y-reloj.md`: polling (ya no descarta al pausar), `findSensorMax` y la escala de barras con piso, la fila de total en Network y la animación de números.
  - Fila del spec 27 en `specs/README.md`.

**Fuera de alcance (para specs futuros):**

- Proxy `/api/sensors` en servidor, autodescubrimiento de sensores y tolerancia a sensores faltantes (auditoría §3.2).
- Caché con TTL del esquema de Notion (auditoría §3.3).
- Pisos configurables por `.env`.
- Animar el arco del `Gauge` o el donut de RAM con JS (ya interpolan por CSS).
- Sparklines, Min / Max de sesión visibles y alertas térmicas (auditoría §6.B.4).
- Accesibilidad, CSS modular, `server/httpUtils.ts`, Vitest y el resto de hallazgos de la auditoría.

## Modelo de datos

No hay persistencia nueva. Cambian `SensorNode` y `DashboardData`.

```ts
// src/services/sensorApi.ts
export interface SensorNode {
  // … campos actuales
  Max?: string; // p. ej. "4386.5 MHz", "109.8 W"
}

// src/types/dashboard.ts
export interface CpuMetrics {
  // … campos actuales
  clockMaxMHz: number; // Max de /intelcpu/0/clock/1, 0 si no viene
}

export interface PowerCoolMetrics {
  // … campos actuales
  cpuPowerMaxW: number; // Max de /intelcpu/0/power/0, 0 si no viene
  gpuPowerMaxW: number; // Max de /gpu-amd/0/power/3, 0 si no viene
}

// src/constants/sensorScales.ts
export const CPU_CLOCK_FLOOR_MHZ = 5000;
export const CPU_POWER_FLOOR_W = 125;
export const GPU_POWER_FLOOR_W = 200;
export function scalePercent(value: number, max: number, floor: number): number; // 0–100
```

Convenciones:

- El `Max` de LHM es el máximo observado desde que arrancó LHM, no un límite de hardware. El piso evita que la barra se llene cuando LHM lleva poco tiempo abierto.
- El techo efectivo es `Math.max(Max, piso)`. Si el hardware supera el piso, la escala crece con él.

## Archivos

- **Nuevos:**
  - `src/constants/sensorScales.ts`: pisos y `scalePercent`.
  - `specs/27-system-numbers-bars-cache.md` (este archivo).
- **Modificados:**
  - `src/hooks/useAnimatedNumber.ts`: interpolación con `requestAnimationFrame`.
  - `src/hooks/useSensorData.ts`: no descarta datos al pausar.
  - `src/services/sensorApi.ts`: `Max` en `SensorNode`, `findSensorMax` y los tres campos nuevos en `parseSensorTree`.
  - `src/types/dashboard.ts`: `clockMaxMHz`, `cpuPowerMaxW`, `gpuPowerMaxW`.
  - `src/components/CpuCard.tsx`, `src/components/PowerCoolCard.tsx`: `scalePercent`.
  - `src/components/NetworkCard.tsx`: fila `Total transferred`.
  - `src/App.css`: estilos de la fila de total.
  - `docs/architecture/sistema-y-reloj.md`, `specs/README.md`.
- **Sin cambios:** `src/App.tsx` (la condición `status === 'loading' || !data` ya cubre el caso), `Gauge.tsx`, `StatBar.tsx`, `GpuCard.tsx`, `RamCard.tsx` y `StorageCard.tsx` (ganan la animación sin tocarlos).

## Plan de implementación

1. **Animación de números.** Implementar `useAnimatedNumber` con `requestAnimationFrame`, 350 ms ease-out, respeto a `prefers-reduced-motion` y cancelación al desmontar. Prueba manual: en System con 1 s de refresco, los números de CPU, GPU, Storage, Network y Power se deslizan en lugar de saltar; con "Reducir movimiento" activo en Windows (o emulado en DevTools) saltan directo.
2. **Máximos en los datos.** Añadir `Max` a `SensorNode`, `findSensorMax`, los tres campos de `DashboardData` y su lectura en `parseSensorTree`. Prueba manual: `npm run build` pasa; la vista System se ve igual que antes.
3. **Barras a escala.** Crear `src/constants/sensorScales.ts` y usar `scalePercent` en `CpuCard` y `PowerCoolCard`. Prueba manual: en reposo, la barra de Clock no está al 80 % fijo y cambia con la frecuencia; bajo carga de GPU, GPU Power no queda clavada al 100 % mientras esté por debajo del piso o del `Max`.
4. **Total en Network.** Añadir la fila `Total transferred` con el formato GB / TB y sus estilos. Prueba manual: la fila aparece al pie de la card de red a 1920×720 sin recortarse ni generar scroll.
5. **Datos conservados.** Quitar el efecto de limpieza de `useSensorData` y actualizar su JSDoc. Prueba manual: abrir System, ir a Home, volver a System: las cards aparecen al instante con el último dato, sin skeletons, y se actualizan con el siguiente fetch.
6. **Documentación.** Actualizar `docs/architecture/sistema-y-reloj.md` y añadir la fila del spec 27 en `specs/README.md`.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores ni warnings.
- [ ] `package.json` no suma dependencias.
- [ ] `src/hooks/useAnimatedNumber.ts` usa `requestAnimationFrame` y ya no es solo `return targetValue;`.
- [ ] Al abrir System por primera vez, los números aparecen con su valor real (no cuentan desde 0).
- [ ] Con un refresco de 1 s, un cambio de valor en CPU Usage se ve como una transición de unos 350 ms, no como un salto.
- [ ] Con `prefers-reduced-motion: reduce` emulado en DevTools, los números cambian sin animación.
- [ ] Una búsqueda de `percent={80}` en `src/` no devuelve resultados.
- [ ] Una búsqueda de `percent={metrics.cpuPowerW}` y `percent={metrics.gpuPowerW}` en `src/` no devuelve resultados.
- [ ] `scalePercent(100, 0, 125)` devuelve `80`; `scalePercent(250, 300, 200)` devuelve un valor cercano a `83.3`; `scalePercent(500, 300, 200)` devuelve `100`; `scalePercent(-5, 0, 125)` devuelve `0` (comprobado en la consola del navegador o con un script de Node).
- [ ] Con `resources/data.json` como respuesta, `parseSensorTree` devuelve `clockMaxMHz ≈ 4386.5`, `cpuPowerMaxW ≈ 109.8` y `gpuPowerMaxW ≈ 53`.
- [ ] La card de red muestra `Total transferred` con unidad `GB` o `TB` según el valor.
- [ ] A 1920×720 en System, la card de red no se recorta ni muestra scroll.
- [ ] Abrir System, cambiar a Home y volver a System no muestra ningún `.skeleton-card`.
- [ ] Al volver a System se hace un fetch nuevo a `VITE_SENSOR_API_URL` en menos de un intervalo (visible en la pestaña Network de DevTools).
- [ ] Fuera de System no hay peticiones a `VITE_SENSOR_API_URL` (comportamiento actual).
- [ ] Con LHM cerrado al volver a System, las cards muestran el último dato y aparece el badge `Disconnected`.
- [ ] Recargar la página y abrir System muestra los skeletons la primera vez (no hay persistencia).
- [ ] `docs/architecture/sistema-y-reloj.md` ya no dice que al pausar se descartan los datos.
- [ ] `specs/README.md` tiene la fila del spec 27.

## Decisiones tomadas y descartadas

- **Sí: un solo spec con lo que queda de P0, todo en System.** Elección del usuario. Un área, archivos acotados.
- **No: sumar aquí el caché del esquema de Notion o `/api/sensors`.** Son áreas distintas; `/api/sensors` además es un cambio grande.
- **Sí: escala con `Math.max(Max de LHM, piso)`.** Elección del usuario. Se adapta al hardware y no llena la barra cuando LHM acaba de arrancar.
- **No: solo el `Max` de LHM.** Recién abierto LHM, el `Max` es bajo y la barra queda casi llena.
- **No: techos en `.env` ni constantes fijas sin `Max`.** Lo primero suma configuración; lo segundo no se adapta si el hardware supera el techo.
- **Sí: pisos 125 W (CPU), 200 W (GPU) y 5000 MHz (Clock).** Elección del usuario. 125 W es el PL1 típico de un Intel de escritorio.
- **Sí: máximos crudos en `DashboardData` y `scalePercent` en cada card.** Elección del usuario. Los datos siguen siendo lecturas del sensor; la presentación decide la escala.
- **Sí: `scalePercent` en `src/constants/sensorScales.ts` junto a los pisos.** Mantiene juntos la regla y sus parámetros sin crear una carpeta `utils/` para una sola función.
- **Sí: total transferido en una fila al pie, GB / TB automático.** Elección del usuario.
- **No: eliminar `totalTransferredGB`.** El dato ya se calcula y aporta información.
- **Sí: 350 ms ease-out, sin contar desde 0 y respetando `prefers-reduced-motion`.** Elección del usuario. Dura menos que el intervalo mínimo de 0.5 s, así que cada animación termina antes del siguiente dato.
- **No: 500 ms como las barras.** Con el refresco de 0.5 s los números estarían siempre en movimiento.
- **Sí: conservar el último dato al pausar y hacer refetch al volver.** Elección del usuario. Igual que Calendar.
- **Sí: conservar también el último `status`.** Si al salir estaba `disconnected`, al volver sigue así hasta el siguiente fetch. Mostrarlo como `connected` sería falso.
- **No: caducidad del dato guardado ni indicador de "dato viejo".** El refetch inmediato lo reemplaza en menos de un segundo.
- **No: persistir en `localStorage`.** Datos de sensores viejos tras una recarga no aportan nada.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| Siete instancias de `useAnimatedNumber` con un `requestAnimationFrame` cada una cuestan CPU en una pantalla siempre encendida | Cada animación dura 350 ms y se detiene. Entre ticks no hay frames pendientes. |
| La fila de total no entra en la card de red a 1920×720 | El paso 4 lo comprueba. Se ajusta `gap` o `margin-top` de `.net-content` solo en System. |
| Un nodo de LHM sin `Max` (otra versión de LHM u OpenHardwareMonitor) | `findSensorMax` devuelve `0` y manda el piso. |
| Al volver a System se ve un dato de hace minutos | El fetch inmediato lo reemplaza; si falla, aparece el badge `Disconnected`. |

## Lo que **no** está en este spec

- Proxy `/api/sensors`, autodescubrimiento y tolerancia a sensores faltantes.
- Caché del esquema de Notion.
- Pisos configurables por `.env`.
- Sparklines, Min / Max visibles y alertas térmicas.
- Accesibilidad, CSS modular, `server/httpUtils.ts` y tests.

Cada uno de estos, si llega, va en su propio spec.
