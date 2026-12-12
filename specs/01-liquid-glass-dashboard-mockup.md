# 01 — Liquid Glass Dashboard Mockup

**Estado:** Implementado
**Depende de:** Ninguno
**Fecha:** 2026-09-18

**Objetivo:** Maquetar en React los 5 módulos del dashboard (`resources/liquid_glass_dashboard.html`) con datos de ejemplo tipados y trazables a `resources/data.json`, sin fetching real.

## Alcance

**Incluido:**
- Los 5 módulos del mockup, 1:1: CPU, GPU, RAM, Storage & Net, Power & Cool.
- Un componente React por módulo (`CpuCard`, `GpuCard`, `RamCard`, `StorageNetCard`, `PowerCoolCard`), más piezas SVG reutilizables (`Gauge`, `DonutChart`) y una fila de barra de progreso reutilizable (`StatBar`).
- Un único sensor representativo por tipo de hardware (un solo disco, una sola interfaz de red, un solo módulo de RAM total), igual que el mockup — no se listan múltiples discos/NICs.
- Datos de ejemplo estáticos, tipados en TypeScript, derivados manualmente de `resources/data.json`, con trazabilidad a su `SensorId` de origen.
- Estilos en CSS plano (`src/index.css` / `src/App.css`), portando las variables y clases del HTML de referencia (glass background, blur, colores neón por métrica, gauge/donut/barra).
- Layout responsive: el grid de 6 columnas del mockup se adapta a menos columnas (reflow, sin scroll horizontal) en viewports más angostos (tablet/mobile).
- Iconografía con `@phosphor-icons/react` (equivalente React del `@phosphor-icons/web` usado en el HTML de referencia).
- Animación CSS del ícono de fan girando (igual que el mockup).

**No incluido (fuera de este spec):**
- Fetching real de datos, polling, WebSocket, o cualquier lógica que hable con un servidor LibreHardwareMonitor/OpenHardwareMonitor.
- Parseo genérico del árbol recursivo (`Children`/`SensorId`/`Type`) de `data.json` en runtime — ese trabajo queda para un spec futuro cuando se conecte a datos reales.
- Soporte para múltiples discos, múltiples interfaces de red, o múltiples DIMMs simultáneos en la UI.
- Persistencia de ningún tipo (no hay estado que sobreviva a un refresh).
- Tests automatizados (el proyecto no tiene test runner configurado).

## Modelo de datos

No se introduce el árbol recursivo de `data.json` como estructura de runtime. En su lugar, se define un modelo plano por módulo, más simple de consumir por los componentes:

`src/types/dashboard.ts`
```ts
export interface CpuMetrics {
  usagePercent: number;      // /intelcpu/0/load/0 "CPU Total"
  temperatureC: number;      // /intelcpu/0/temperature/8 "CPU Package"
  clockMHz: number;          // /intelcpu/0/clock/1 "CPU Core #1"
}

export interface GpuMetrics {
  usagePercent: number;      // sensor de load de la GPU (a confirmar el path exacto al implementar)
  temperatureC: number;      // /gpu-amd/0/temperature/0 "GPU Core"
  vramUsedMB: number;        // sensor de memoria usada de la GPU
}

export interface RamMetrics {
  usedGB: number;            // /ram/data/0 "Memory Used"
  totalGB: number;           // usedGB + /ram/data/1 "Memory Available"
}

export interface StorageNetMetrics {
  storageTempC: number;      // /nvme/1/temperature/0 "Composite Temperature"
  downloadSpeedKBs: number;  // sensor de Throughput/Download de /nic/.../Ethernet
  uploadSpeedKBs: number;    // sensor de Throughput/Upload de /nic/.../Ethernet
}

export interface PowerCoolMetrics {
  cpuPowerW: number;         // /intelcpu/0/power/0 "CPU Package"
  gpuPowerW: number;         // /gpu-amd/0/power/3 "GPU Package"
  fanLabel: string;          // ej. "SYS FAN 2"
  fanRpm: number;            // /lpc/nct6798d/0/fan/2 "Fan #3"
}

export interface DashboardData {
  cpu: CpuMetrics;
  gpu: GpuMetrics;
  ram: RamMetrics;
  storageNet: StorageNetMetrics;
  powerCool: PowerCoolMetrics;
}
```

`src/mocks/sensorData.ts` exporta `mockDashboardData: DashboardData` con los valores tomados de `resources/data.json` (o cualquier snapshot razonable del mismo shape), documentando junto a cada campo el `SensorId` exacto de donde salió el valor (como en los comentarios de arriba), para que quede trazable.

## Plan de implementación

1. Añadir la dependencia `@phosphor-icons/react` y portar las variables globales del mockup (`--glass-bg`, `--glass-border`, `--glass-blur`, colores neón, tipografía, reset `*`) a `src/index.css`. El proyecto sigue compilando con el placeholder actual de `src/App.tsx`.
2. Crear `src/types/dashboard.ts` con las interfaces del modelo de datos de arriba.
3. Crear `src/mocks/sensorData.ts` con `mockDashboardData`, poblado a partir de `resources/data.json`.
4. Crear los primitivos SVG reutilizables: `src/components/Gauge.tsx` (arco semicircular tipo `gauge-svg`, props `value/max/color/label/unit`) y `src/components/DonutChart.tsx` (círculo tipo `donut-container`, props `value/max/color/unit/label`), más `src/components/StatBar.tsx` (fila `stat-row` + `progress-bar-bg/fill`).
5. Construir `src/components/CpuCard.tsx` y `src/components/GpuCard.tsx` usando `Gauge` + `StatBar`, recibiendo `CpuMetrics`/`GpuMetrics` como props.
6. Construir `src/components/RamCard.tsx` usando `DonutChart`, recibiendo `RamMetrics`.
7. Construir `src/components/StorageNetCard.tsx` (lista tipo `minimal-list`) y `src/components/PowerCoolCard.tsx` (barras de potencia + `fan-row` con ícono girando vía keyframes CSS), recibiendo `StorageNetMetrics`/`PowerCoolMetrics`.
8. Reescribir `src/App.tsx` reemplazando el scaffold placeholder: renderiza el contenedor `.dashboard` con las 5 cards, alimentadas desde `mockDashboardData`.
9. Portar el resto del CSS del mockup a `src/App.css` (`.card`, spans `.module-*`, `.header`, estilos de gauge/donut/stat/minimal/power, `@keyframes spin`), y agregar media queries para que el grid de 6 columnas se reacomode (menos columnas, stacking vertical) en viewports angostos sin scroll horizontal. Eliminar los estilos por defecto del scaffold de Vite que ya no apliquen.
10. Verificar con `npm run build`, `npm run lint` y `npm run dev` que el resultado compila y se ve visualmente equivalente al mockup en desktop, y que se reacomoda razonablemente en anchos más chicos.

## Criterios de aceptación

- [ ] `npm run build` (tsc -b + vite build) pasa sin errores.
- [ ] `npm run lint` pasa sin errores.
- [ ] `src/App.tsx` renderiza las 5 cards: CPU, GPU, RAM, Storage & Net, Power & Cool.
- [ ] Las cards de CPU y GPU muestran un gauge semicircular de uso (%) y dos barras de progreso etiquetadas (temperatura y clock/VRAM respectivamente).
- [ ] La card de RAM muestra un donut chart con GB usados de un total.
- [ ] La card de Storage & Net muestra la temperatura del almacenamiento y velocidades de subida/bajada de red.
- [ ] La card de Power & Cool muestra potencia de CPU/GPU en barras y una lectura de RPM de fan con ícono animado (girando).
- [ ] Cada valor numérico mostrado tiene su `SensorId` de origen documentado en `src/mocks/sensorData.ts`.
- [ ] El layout reproduce la estética "liquid glass" del mockup (blur, bordes, colores neón por métrica) en ancho de escritorio.
- [ ] En viewports más angostos (tablet/mobile) el grid se reacomoda a menos columnas sin generar scroll horizontal.
- [ ] No hay llamadas de red ni fetching de datos en ningún componente — todos los valores vienen del mock estático.

## Decisiones tomadas y descartadas

- **Datos mock estáticos en vez de fetch real**: se eligió maquetar visualmente primero; conectar a datos en vivo queda para un spec posterior que sí introduzca el parseo del árbol recursivo de `data.json`.
- **Un sensor representativo por tipo de hardware**: se descartó soportar múltiples discos/NICs en esta pasada para mantener el mockup fiel 1:1 al HTML de referencia.
- **Modelo de datos plano y tipado (`src/types/dashboard.ts` + `src/mocks/sensorData.ts`) en vez de reutilizar el árbol `Children`/`SensorId` en runtime**: simplifica las props de los componentes; se documenta la trazabilidad al `SensorId` original vía comentarios en el mock en vez de recorrer el árbol en cada render.
- **Un componente por módulo + primitivos SVG compartidos (`Gauge`, `DonutChart`, `StatBar`)**: se descartó un único `Dashboard.tsx` monolítico para mantener el código mantenible y alineado con el enfoque "hand-rolled inline SVG" que indica `CLAUDE.md`.
- **CSS plano global, portado del mockup**: se descartó CSS Modules porque `CLAUDE.md` indica explícitamente "plain CSS, no framework" para este proyecto.
- **`@phosphor-icons/react` en vez de `@phosphor-icons/web` vía `<script>`**: se descartó inyectar el script del CDN porque no es idiomático en una app React/Vite; se usa el paquete de componentes React equivalente.
- **Layout responsive en vez de tamaño fijo**: aunque el mockup original es un layout fijo pensado para una captura (`max-width: 1100px; max-height: 500px; overflow: hidden`), se decidió agregar reflow a menos columnas en viewports angostos, a pedido explícito del usuario.

## Riesgos identificados

- `backdrop-filter` (blur) tiene soporte y rendimiento variable entre navegadores; el mockup ya usa el prefijo `-webkit-backdrop-filter`, hay que conservarlo.
- Los `grid-column: span N` fijos de `.module-*` deben redefinirse explícitamente en cada breakpoint responsive, o el reflow puede romper la proporción 3-3 / 2-2-2 del diseño original.
