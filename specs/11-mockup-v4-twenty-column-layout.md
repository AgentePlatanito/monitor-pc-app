# 11 — Mockup v4: grid de 20 columnas con reloj horizontal y fila inferior de cinco cards

**Estado:** Implementado
**Depende de:** SPEC 03, SPEC 04, SPEC 05, SPEC 07
**Fecha:** 2026-10-13

**Objetivo:** Llevar el layout ultrawide (≥1400px) del dashboard a `resources/liquid_glass_dashboard_4.html`. Arriba van Reloj (40%), CPU (30%) y GPU (30%). Abajo, Weather, RAM, Storage, Power y Network al 20% cada una. Se ajustan los textos y el layout interno de las cards que cambian.

## Por qué existe este spec

- El grid actual de 4×2 (`320px 1fr 1fr 320px`) deja el reloj y el clima apretados en una columna fija de 320px. RAM y Network quedan en la columna derecha.
- El mockup v4 cambia a un sistema de 20 columnas. El reloj ocupa el 40% de la fila superior, en horizontal y con la hora grande. Los cinco módulos de la fila inferior tienen el mismo ancho.
- El comentario del mockup dice "50/25/25", pero los spans reales son 8/6/6. **Lo que vale es lo que renderiza el mockup (40/30/30)**, por decisión del usuario.

## Alcance

**Incluido:**
- **Grid ultrawide (`@media (min-width: 1400px)` en `src/App.css`):**
  - `.dashboard` pasa a `grid-template-columns: repeat(20, 1fr)` y `grid-template-rows: repeat(2, 1fr)`. El `gap` y el tope de `max-height: 672px` no cambian.
  - Fila 1: `.module-clock` → `1 / span 8`. `.module-cpu` → `9 / span 6`. `.module-gpu` → `15 / span 6`.
  - Fila 2: `.module-weather` → `1 / span 4`. `.module-ram` → `5 / span 4`. `.module-storage` → `9 / span 4`. `.module-power` → `13 / span 4`. `.module-network` → `17 / span 4`.
  - El skeleton de carga (`SKELETON_MODULES` en `App.tsx`) usa las mismas clases, así que toma las nuevas posiciones sin cambios en el código.
- **Vistas Pomodoro y Cámara:** se mantienen como en los SPEC 05 y 07 (`1fr 320px`, con Reloj y Weather en la columna derecha). Solo se verifica que las reglas `.dashboard.pomodoro-mode` / `.dashboard.camera-mode` sigan ganándole a las nuevas posiciones con `span`.
- **Card Date & Time (`ClockCard.tsx`):**
  - Nuevo markup: `.clock-wrapper` con `.clock-left` (la hora) y `.clock-right` (la fecha y el botón Pomodoro). Reemplaza a `.clock-content`.
  - **Horizontal solo en el dashboard ultrawide** (≥1400px y sin `.pomodoro-mode` ni `.camera-mode`):
    - `.clock-wrapper` en fila, con `justify-content: space-around`.
    - La hora pasa a `font-size: clamp(4.5rem, 5.4vw, 6.5rem)`, con `filter: drop-shadow(0 0 15px rgba(255, 255, 255, 0.25))`.
    - La fecha pasa a `1.4rem`.
    - `.clock-right` en columna centrada, con `gap: 16px`. El botón Pomodoro va sin `margin-top`.
  - **En las vistas Pomodoro y Cámara, y por debajo de 1400px:** columna compacta como hoy (hora en `3.5rem` sin glow, fecha en `1.1rem`, botón con `margin-top: 12px`).
  - El botón Pomodoro sigue con el indicador de fase y tiempo del SPEC 06, sin cambios de lógica.
- **Cards CPU y GPU:** `.gauge-stats` pasa de `82%` a `85%` de ancho. Contenido sin cambios.
  - **GPU mantiene la fila "GPU Fan"**, aunque el mockup v4 no la tiene (decisión del usuario).
- **Card RAM (`RamCard.tsx`):**
  - El título pasa de "RAM Memory" a "RAM".
  - Sigue el gauge `CONSUMED` y el dato grande "X GB available".
  - La línea de abajo pasa de "Total Capacity: 31.8 GB" a "Total: 31.8 GB".
  - **No** se muestra la frecuencia en MHz.
- **Card Storage (`StorageCard.tsx`):**
  - El título sigue siendo el nombre del disco que reporta LHM.
  - Fila "Space Used" (`usado / total`) con barra de `6px` y gradiente `#ffffff` → `#a0a0a5`.
  - **Nueva fila "Temperature"** con valor en °C (1 decimal), barra de `6px`, gradiente `#00e5ff` → `#ff2a55` y `percent = temperatureC` (limitado a 0–100).
  - La caja `stats-container` pasa de 3 a 2 columnas: "Read" a la izquierda y "Write" a la derecha (MB/s, 1 decimal). Labels en `0.7rem`, valores en `0.95rem`.
  - Se eliminan `.storage-io-center` y la temperatura dentro de la caja.
- **Card Power (`PowerCoolCard.tsx`):**
  - El título pasa de "Power & Cool" a "Power & Cooling".
  - Los labels pasan de "CPU Pwr" / "GPU Pwr" a "CPU Power" / "GPU Power".
  - El label del ventilador sigue siendo `metrics.fanLabel`, de LHM.
- **Card Network (`NetworkCard.tsx`):**
  - El título sigue siendo el nombre de la NIC (`metrics.nicName`).
  - Los labels pasan de "Download Rate" / "Upload Rate" a "Download" / "Upload".
  - El botón pasa de "View Security Camera" a "View Camera" (con el mismo ícono `VideoCamera`), con `margin-top: 8px` y ancho completo.
- **Card Local Weather (`WeatherCard.tsx`):** la grilla 2×2 pierde los sufijos.
  - "65% Hum" → "65%".
  - "10% Rain" → "10%".
  - "Feels 25°C" → "25°C".
  - El viento sigue como "14 km/h". Los íconos y colores no cambian.
- **Contenido de la fila inferior:** `.minimal-list`, `.power-content` y `.net-content` pasan de `82%` a `90%` de ancho, centrados, como el mockup.
- **Documentación:**
  - `README.md` (línea de "CSS Grid Avanzado") y `CLAUDE.md` (sección Styling): describir el grid de 20 columnas (8/6/6 arriba y 4×5 abajo) y apuntar a `resources/liquid_glass_dashboard_4.html` como referencia vigente.
- Se agrega al repo `resources/liquid_glass_dashboard_4.html`, que hoy está sin trackear.

**No incluido (fuera de este spec):**
- Cambios en el layout de tablet (640–1399px, 2 columnas) o de móvil (<640px, 1 columna).
- Reloj horizontal fuera del dashboard ultrawide.
- Animaciones de transición entre vistas (morph del grid o del reloj, `fadeIn` de las cards Pomodoro y Cámara).
- Frecuencia de la RAM en MHz, medida o por constante.
- Títulos fijos "M.2 NVMe SSD" y "Ethernet" del mockup.
- Cambios en el contenido de las vistas Pomodoro y Cámara (timer, stream, PTZ, zoom).
- Cambios en `useSensorData`, `sensorApi.ts` o los tipos de `src/types/dashboard.ts`.
- Tests automatizados (el proyecto sigue sin test runner).

## Modelo de datos

Este spec no introduce estructuras de datos nuevas. Reusa el modelo de los SPEC 02–04:
- `StorageMetrics.temperatureC` ya existe. Solo cambia dónde se muestra.
- `GpuMetrics.fanRpm` se sigue usando.

Clases CSS que aparecen o se eliminan en `src/App.css`:

```css
/* Nuevas */
.clock-wrapper { }   /* contenedor; columna por defecto, fila en dashboard ≥1400px */
.clock-left { }
.clock-right { }

/* Se eliminan */
.clock-content { }
.storage-io-center { }
```

## Plan de implementación

1. **Grid de 20 columnas.**
   - Reemplazar el bloque `@media (min-width: 1400px)` de posiciones en `App.css` por las nuevas columnas y spans.
   - Prueba: `npm run dev` a 1920×720 muestra la distribución 8/6/6 y 4×5, con el contenido actual de las cards.
   - Prueba: en Pomodoro y Cámara se sigue viendo el layout `1fr 320px`.
2. **Reloj horizontal.**
   - Nuevo markup `.clock-wrapper` / `.clock-left` / `.clock-right` en `ClockCard.tsx`.
   - CSS base en columna compacta. La regla de fila va dentro de `@media (min-width: 1400px)`, limitada a `.dashboard:not(.pomodoro-mode):not(.camera-mode)`.
   - Prueba: en el dashboard la hora queda grande a la izquierda. En Pomodoro y Cámara queda compacta en la columna de 320px.
3. **Storage.** Fila "Temperature" con barra, caja de 2 columnas Read/Write, y borrar `.storage-io-center`.
4. **Textos de cards.**
   - RAM: título "RAM" y "Total: X GB".
   - Power: "Power & Cooling", "CPU Power" y "GPU Power".
   - Network: "Download", "Upload" y "View Camera".
   - Weather: sin sufijos.
5. **Anchos internos.** `.gauge-stats` al 85%. `.minimal-list`, `.power-content` y `.net-content` al 90%. Actualizar el comentario de `App.css` que menciona el 82%.
6. **Ajuste fino a 1920×720 y 1400×720.**
   - Revisar que la GPU (gauge, 2 barras y fan) y la fila inferior entren sin recortarse.
   - Si algo desborda, ajustar solo gaps y paddings dentro del bloque ultrawide.
7. **Documentación.** Actualizar `README.md` y `CLAUDE.md`, y agregar `resources/liquid_glass_dashboard_4.html` al repo.

## Criterios de aceptación

- [ ] `npm run build` y `npm run lint` pasan sin errores.
- [ ] A 1920×720, la fila superior muestra Reloj, CPU y GPU con anchos en proporción 8:6:6 (verificable con DevTools → Grid overlay).
- [ ] A 1920×720, la fila inferior muestra Weather, RAM, Storage, Power y Network, en ese orden y con el mismo ancho.
- [ ] A 1920×720, no hay scroll vertical ni horizontal, y ninguna card recorta su contenido (incluida la fila "GPU Fan").
- [ ] A 1400×720, no hay scroll y ninguna card recorta su contenido. La hora del reloj entra en una sola línea.
- [ ] En el dashboard ≥1400px, el reloj muestra la hora a la izquierda (con glow) y la fecha y el botón Pomodoro a la derecha.
- [ ] En la vista Pomodoro y en la vista Cámara, el reloj aparece en columna compacta (hora en 3.5rem) en la columna derecha de 320px, igual que antes de este spec.
- [ ] Por debajo de 1400px, el layout es el mismo de antes (2 columnas en tablet y 1 en móvil), y el reloj queda en columna.
- [ ] Durante la carga, los skeletons ocupan las posiciones del nuevo grid.
- [ ] El botón Pomodoro sigue mostrando el indicador "🍅 Focus mm:ss" / "🍅 Paused mm:ss" cuando hay una sesión activa.
- [ ] La card RAM se titula "RAM", muestra "X GB available" y "Total: X GB", y no muestra MHz.
- [ ] La card Storage muestra el nombre del disco de LHM, las barras "Space Used" y "Temperature", y una caja con "Read" a la izquierda y "Write" a la derecha.
- [ ] La card Power se titula "Power & Cooling" y muestra "CPU Power" y "GPU Power".
- [ ] La card Network muestra el nombre de la NIC, "Download", "Upload" y un botón "View Camera" que abre la vista Cámara.
- [ ] La grilla de Weather muestra "N%", "N km/h", "N%" y "N°C", sin "Hum", "Rain" ni "Feels".
- [ ] `README.md` y `CLAUDE.md` describen el grid de 20 columnas.
- [ ] `resources/liquid_glass_dashboard_4.html` está trackeado en git.

## Decisiones tomadas y descartadas

- **Sí: 40/30/30 (spans 8/6/6).** Decisión explícita del usuario. Es lo que renderiza el mockup y le deja más ancho a los gauges.
- **No: 50/25/25.** Solo aparece en un comentario del mockup y no coincide con sus spans.
- **Sí: mantener "X GB available" en la RAM.** Decisión explícita del usuario. LHM no expone la frecuencia (SPEC 04), y no se muestran datos inventados.
- **No: MHz por constante (`VITE_RAM_SPEED_MHZ`).** Sería un número fijo que parece medido.
- **Sí: layout de Storage del mockup, con el nombre del disco de LHM.** Decisión explícita del usuario. Mantiene el criterio de los SPEC 03 y 04 de no tener títulos fijos.
- **Sí: copiar los textos del mockup, pero con títulos dinámicos.** Decisión explícita del usuario. Network usa el nombre de la NIC (no "Ethernet") y el ventilador usa el label de LHM (no "SYS Fan 2").
- **Sí: mantener "GPU Fan" en la card de GPU.** Decisión explícita del usuario. Es un dato real ya implementado y el 30% de ancho le da espacio. Es un desvío consciente del mockup.
- **Sí: el responsive por debajo de 1400px no cambia.** Decisión explícita del usuario. Este spec solo toca el layout ultrawide.
- **Sí: reloj horizontal solo en el dashboard ≥1400px.** Decisión explícita del usuario. En la columna de 320px de Pomodoro y Cámara y en tablet no hay ancho para la hora en 6.5rem.
- **Sí: hora con `clamp(4.5rem, 5.4vw, 6.5rem)`.** A 1920px da ~6.5rem, como el mockup. A 1400px baja a ~4.7rem para que la hora y la fecha entren en el ~40% de la fila.
- **No: animar la transición entre vistas.** Decisión explícita del usuario. En React cada vista se renderiza por separado, y animar el morph del reloj necesitaría otra estructura. Va en otro spec si se quiere.
- **No: tocar los tipos ni el parser de sensores.** Todos los datos que pide el layout ya están en el modelo.

## Riesgos identificados

| Riesgo | Mitigación |
| --- | --- |
| La GPU (gauge, 2 barras y fan) no entra en el alto de ~310px de la fila. | Ya entra en el layout actual con el mismo alto, y ahora tiene más ancho. El paso 6 ajusta gaps dentro del bloque ultrawide si hace falta. |
| A 1400px, la hora y una fecha larga ("Wednesday, September 30, 2026") no entran lado a lado en el 40% de la fila. | `clamp()` en la hora. La fecha puede partirse en dos líneas dentro de `.clock-right`, y el criterio de aceptación a 1400×720 lo verifica. |
| Las cards de la fila inferior a 1400px (~240px de contenido) recortan textos largos, como el nombre del disco o de la NIC. | Mismo comportamiento que hoy con nombres largos (el header es una sola línea). Se verifica a 1400×720. Si recorta, se agrega `text-overflow: ellipsis` al header. |
| Las reglas de modo (`grid-column: 2`) pierden contra las nuevas posiciones con `span`. | Las reglas de modo tienen más especificidad (`.dashboard.camera-mode .module-clock`) y están después en el archivo. El paso 1 lo verifica. |

## Lo que **no** está en este spec

- Cambios en el layout de tablet o móvil.
- Animaciones entre vistas.
- Frecuencia de la RAM.
- Títulos fijos "M.2 NVMe SSD" y "Ethernet".
- Cambios en las vistas Pomodoro y Cámara, más allá de verificar que no se rompan.
- Cambios en el modelo de datos o el parser de LHM.
- Tests automatizados.

Cada uno de estos, si se hace, va en su propio spec.
