# 02 — Integración con API de sensores en vivo

**Estado:** Approved
**Depende de:** SPEC 01
**Fecha:** 2026-09-18

**Objetivo:** Reemplazar los datos mock del dashboard por polling real contra la API LibreHardwareMonitor (`data.json`) cada 2 segundos, con manejo de desconexión y transiciones animadas sutiles al cambiar los valores.

## Alcance

**Incluido:**
- Servicio de fetch (`GET` a la URL configurada) contra el endpoint `data.json` en formato LibreHardwareMonitor/OpenHardwareMonitor (árbol recursivo `Children`).
- Parser genérico que recorre el árbol y busca nodos por `SensorId` exacto (no por índice fijo), para extraer los mismos campos que hoy define `DashboardData` (spec 01).
- Polling con intervalo hardcodeado de 2 segundos (`setInterval`, sin backoff exponencial ni límite de reintentos — cada tick reintenta igual, falle o no el anterior).
- URL de la API configurable vía variable de entorno Vite (`VITE_SENSOR_API_URL`), con `.env` (valor real, no versionado) y `.env.example` (placeholder, versionado).
- Estado de carga inicial: skeleton/placeholder en las 5 cards mientras no hay ningún fetch exitoso todavía.
- Estado de desconexión: si un fetch falla (timeout, red caída, servidor apagado), se conserva el último dato válido en pantalla y se muestra un indicador visual sutil (badge/ícono) de "desconectado", sin resetear el dashboard a vacío ni a skeleton.
- Reconexión automática: en cuanto un fetch vuelve a tener éxito, el indicador de desconexión desaparece y los valores se actualizan normalmente.
- Animación sutil al cambiar los valores:
  - Transición CSS en los elementos visuales de `Gauge`, `DonutChart` y `StatBar` (arco/`stroke-dasharray`, ancho de barra) al pasar de un valor a otro.
  - Interpolación numérica en los textos de valor (ej. "45%" → "46%" cuenta progresivamente en vez de saltar), implementada con un hook reutilizable (ej. `useAnimatedNumber`).
- Ampliar `GpuMetrics` con `vramTotalMB` (hoy fijo/no existía como campo propio), leído en vivo desde `/gpu-amd/0/smalldata/2` "GPU Memory Total", en vez de un total hardcodeado.
- Eliminar el uso en runtime de `mockDashboardData` (`src/mocks/sensorData.ts` deja de importarse desde `App.tsx`; se borra el archivo por quedar dead code).

**No incluido (fuera de este spec):**
- Selector de intervalo en la UI: el intervalo de polling sigue hardcodeado en código, no hay control para que el usuario lo cambie.
- Soporte para múltiples discos o múltiples interfaces de red simultáneas: se sigue usando un único disco (`/nvme/1/...`) y una única NIC representativa (`/nic/{67FF63AB-4AB4-464A-BABB-F5E98067CD88}/...`, "Ethernet"), igual que en spec 01.
- Histórico o gráficas de tendencia en el tiempo (sparklines, series históricas): solo se muestra y anima el valor instantáneo más reciente.
- Backoff exponencial, límite de reintentos, o lógica de reconexión configurable: el polling de intervalo fijo actúa como reintento implícito.
- Autenticación o cifrado contra la API (se asume red local sin auth, como hoy).
- Tests automatizados (el proyecto sigue sin test runner configurado).

## Modelo de datos

Se extiende el modelo plano ya definido en spec 01 (`src/types/dashboard.ts`), sin cambiar su forma general:

```ts
export interface GpuMetrics {
  usagePercent: number;      // /gpu-amd/0/load/0 "GPU Core"
  temperatureC: number;      // /gpu-amd/0/temperature/0 "GPU Core"
  vramUsedMB: number;        // /gpu-amd/0/smalldata/0 "GPU Memory Used"
  vramTotalMB: number;       // NUEVO — /gpu-amd/0/smalldata/2 "GPU Memory Total"
}
```

El resto de las interfaces (`CpuMetrics`, `RamMetrics`, `StorageNetMetrics`, `PowerCoolMetrics`, `DashboardData`) no cambian de forma; solo cambia de dónde sale el valor en runtime (API real en vez de mock estático). Los `SensorId` ya documentados en los comentarios de spec 01 quedan confirmados contra la API real del usuario (verificados en esta sesión):

- CPU: `/intelcpu/0/load/0`, `/intelcpu/0/temperature/8`, `/intelcpu/0/clock/1`, `/intelcpu/0/power/0`
- GPU: `/gpu-amd/0/load/0`, `/gpu-amd/0/temperature/0`, `/gpu-amd/0/smalldata/0`, `/gpu-amd/0/smalldata/2`, `/gpu-amd/0/power/3`
- RAM: `/ram/data/0`, `/ram/data/1`
- Storage: `/nvme/1/temperature/0`
- Red: `/nic/{67FF63AB-4AB4-464A-BABB-F5E98067CD88}/throughput/7` (upload), `/throughput/8` (download)
- Fan: `/lpc/nct6798d/0/fan/2`

Nuevas piezas de estado (no persistidas, solo en memoria de React):

```ts
// src/services/sensorApi.ts
export interface SensorNode {
  id: number;
  Text: string;
  Value: string;
  SensorId?: string;
  Type?: string;
  Children: SensorNode[];
}

// src/hooks/useSensorData.ts
export interface SensorDataState {
  data: DashboardData | null;   // null solo antes del primer fetch exitoso
  status: 'loading' | 'connected' | 'disconnected';
}
```

- `status === 'loading'`: aún no hubo ningún fetch exitoso → se muestra skeleton.
- `status === 'connected'`: último fetch fue exitoso → se muestra data + badge de desconexión oculto.
- `status === 'disconnected'`: hubo al menos un fetch exitoso antes, pero el más reciente falló → se muestra el último `data` conocido + badge de desconexión visible.

## Plan de implementación

1. Crear `.env.example` con `VITE_SENSOR_API_URL=http://192.168.31.37:8085/data.json` (placeholder documentado) y `.env` real (mismo valor) agregado a `.gitignore`. Agregar `src/vite-env.d.ts` con la tipificación de `ImportMetaEnv` para `VITE_SENSOR_API_URL`.
2. Extender `GpuMetrics` en `src/types/dashboard.ts` con `vramTotalMB`, actualizando el comentario de trazabilidad.
3. Crear `src/services/sensorApi.ts`: función `fetchSensorTree()` que hace `fetch(import.meta.env.VITE_SENSOR_API_URL)` y devuelve el árbol crudo (`SensorNode`), y `findSensorValue(tree, sensorId)` que recorre `Children` recursivamente buscando un `SensorId` exacto y devuelve su `Value` parseado a número (o el string crudo cuando aplique, ej. `fanLabel`). Incluir `parseSensorTree(tree): DashboardData`, que arma el objeto completo usando los `SensorId` listados arriba.
4. Crear `src/hooks/useSensorData.ts`: hook que en un `useEffect` dispara `fetchSensorTree` + `parseSensorTree` cada 2000ms (`setInterval`), maneja los tres estados (`loading`/`connected`/`disconnected`) descritos arriba, y limpia el intervalo al desmontar.
5. Crear `src/hooks/useAnimatedNumber.ts`: hook que recibe un valor numérico objetivo y devuelve un valor interpolado que transiciona suavemente hacia el objetivo (ej. usando `requestAnimationFrame` con una duración corta, ~300-500ms), para usar en los textos numéricos de `Gauge`, `DonutChart`, `StatBar` y las cards.
6. Actualizar `Gauge.tsx`, `DonutChart.tsx` y `StatBar.tsx`: usar `useAnimatedNumber` para el texto mostrado, y agregar `transition` CSS (en `stroke-dasharray`/`stroke-dashoffset` para el arco/anillo, en `width` para las barras) en `App.css`/`index.css` para que el elemento visual se mueva suavemente al nuevo valor.
7. Reescribir `src/App.tsx`: reemplazar `mockDashboardData` por `useSensorData()`. Si `status === 'loading'`, renderizar un skeleton por card (placeholder con animación de pulso, sin valores). Si `status` es `connected` o `disconnected`, renderizar las 5 cards con `data` (nunca `null` en este punto) y, si `disconnected`, mostrar un badge/ícono sutil de "desconectado" (ej. en el header del dashboard).
8. Eliminar `src/mocks/sensorData.ts` (ya no se usa en runtime).
9. Agregar estilos para el skeleton (placeholder pulsante por card) y el badge de desconexión en `App.css`/`index.css`, siguiendo la estética "liquid glass" existente (blur, bordes, colores neón).
10. Verificar con `npm run build`, `npm run lint` y `npm run dev`: confirmar que el dashboard muestra datos reales de la API, que se actualizan cada 2s con transición suave (barras/gauge/donut + números), y que al detener el servidor de sensores (o desconectar la red) aparece el badge de "desconectado" manteniendo el último dato, y que al restablecer la conexión el badge desaparece y los datos se actualizan de nuevo.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] `src/App.tsx` ya no importa `mockDashboardData`; el archivo `src/mocks/sensorData.ts` fue eliminado.
- [ ] El dashboard hace `fetch` a `VITE_SENSOR_API_URL` cada 2 segundos mientras el componente está montado.
- [ ] Antes del primer fetch exitoso se muestra un skeleton/placeholder en las 5 cards (no datos vacíos, no error).
- [ ] Con la API real corriendo, el dashboard muestra los valores reales de CPU, GPU (incluyendo `vramTotalMB` real), RAM, Storage & Net y Power & Cool, extraídos por `SensorId` desde el árbol recursivo.
- [ ] Si un fetch falla después de al menos un fetch exitoso previo, el dashboard conserva el último dato válido en pantalla y muestra un indicador visual sutil de "desconectado".
- [ ] Cuando un fetch vuelve a tener éxito tras una falla, el indicador de desconexión desaparece sin recargar la página.
- [ ] Al cambiar los valores entre polls, las barras de progreso, el arco del gauge y el anillo del donut transicionan suavemente (CSS transition) en vez de saltar instantáneamente.
- [ ] Los textos numéricos (%, °C, MHz, GB, W, RPM, KB/s) interpolan progresivamente hacia el nuevo valor en vez de saltar instantáneamente.
- [ ] `.env` (con la IP real) no está versionado en git; `.env.example` sí lo está, con un placeholder documentado.

## Decisiones tomadas y descartadas

- **Intervalo fijo de 2 segundos, hardcodeado, sin selector de UI**: pedido explícito del usuario ("por ahora que el intervalo sea enduro"); un selector configurable queda para un spec futuro si se necesita.
- **Parser genérico por `SensorId` en vez de acceso por índice fijo al árbol**: más robusto ante reordenamientos de sensores en LibreHardwareMonitor; reutiliza los `SensorId` ya documentados en spec 01.
- **URL de la API en variable de entorno (`VITE_SENSOR_API_URL`) en vez de hardcodeada en código**: la IP de un PC en red local puede cambiar (DHCP); mantenerla en `.env` evita tocar código fuente para reapuntar el dashboard.
- **Retención del último dato + badge sutil ante fallo de fetch, en vez de pantalla de error o congelar sin avisar**: decisión explícita del usuario en Fase 2 — prioriza que el dashboard no "parpadee" a vacío por una falla transitoria de red, pero sí informa que los datos podrían estar desactualizados.
- **Skeleton (no mock) como estado de carga inicial**: decisión explícita del usuario — como consecuencia, `mockDashboardData` deja de tener uso en runtime y se elimina como dead code.
- **Reintento implícito vía intervalo fijo, sin backoff exponencial ni límite de reintentos**: coherente con "intervalo enduro"; cada tick de 2s es en sí mismo el reintento, sin lógica adicional de backoff.
- **`vramTotalMB` leído en vivo (`/gpu-amd/0/smalldata/2`) en vez de hardcodeado**: decisión explícita del usuario al confirmarse que la API expone el total real de VRAM; evita un valor fijo que no coincidiría con la GPU real del usuario.
- **Animación combinada: transición CSS en elementos visuales + interpolación numérica en texto**: decisión explícita del usuario (seleccionó ambas opciones), para que tanto la forma visual (barra/arco/anillo) como el número mostrado se sientan "vivos" sin ser abruptos.

## Riesgos identificados

- La API expone CORS abierto (`Access-Control-Allow-Origin: *`) verificado en esta sesión contra la instancia real del usuario; si el usuario cambia de software de monitoreo o de configuración, ese header podría no estar presente y el fetch fallaría por CORS sin mensaje claro en consola del navegador — vale la pena loguear el error de fetch para diagnosticarlo si pasa.
- Si LibreHardwareMonitor deja de exponer algún `SensorId` puntual (ej. cambia de GPU, se desconecta un sensor), `findSensorValue` no lo encontrará; el plan no incluye manejo especial por campo faltante individual — un `SensorId` ausente debe tratarse como parte de un fetch fallido para ese campo (ver implementación del parser en el paso 3, a definir con un valor por defecto o marcando `disconnected` si el árbol no tiene la forma esperada).
- La IP hardcodeada del `.env` (`192.168.31.37`) es específica de la red actual del usuario; si cambia de red o el PC recibe otra IP por DHCP, el `.env` debe actualizarse manualmente (no hay descubrimiento automático de la API en este spec).
