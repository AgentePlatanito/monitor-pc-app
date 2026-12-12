# Layout y estilos

Guía del CSS, del grid por modo, de los breakpoints y de los skeletons de carga (specs 11, 12 y 23).

## Reglas generales

- CSS plano (`src/App.css`, `src/index.css`), sin framework de CSS. El efecto glass usa `backdrop-filter`.
- Las scrollbars y el anillo de foco de teclado se estilan **globalmente** en `index.css`: scrollbars de 6px, sin track, thumb teñido con el primario al hacer hover. No añadas reglas de scrollbar por componente.
- Foco: un anillo `:focus-visible` en `--focus-ring` (el primario `--gpu-color` en un tono suave). Los campos de texto y de fecha llevan en su lugar un borde `--focus-border` + `--focus-halo`, sin anillo.
- Referencia visual completa: `resources/liquid_glass_calendar.html` (variables CSS de fondo, borde y blur del glass, colores neón por tipo de métrica, colores de eventos `--cal-*`, markup de los gauges). El App dock tiene su propio mockup, `resources/liquid_glass_dock.html`.

## Modos y montaje

- `.dashboard` lleva `data-mode="home|tasks|notes|system|pomodoro|camera|shortcuts"`, y la ubicación de cada módulo se escribe por modo con selectores `[data-mode]`.
- `App` solo monta los módulos del modo activo (el polling de sensores solo corre en System).

## Grid

- **Desde 1400px:** CSS Grid de 20 columnas × 2 filas, con un máximo de 1800×720 y sin scroll de página.
  - **Home:** Clock 8 + Calendar 12, ambos de doble alto. Con el App dock, una 3.ª fila `auto` lo contiene (`grid-template-rows: 1fr 1fr auto`, solo con `:has(.app-dock)`).
  - **System:** Clock / CPU / GPU a 10/5/5 arriba; RAM / Storage / Power / Network a 5 cada una abajo.
  - **Tasks / Notes / Focus / Camera / Keys:** Tasks, Notes, Pomodoro, Camera o Shortcuts 14 + Clock 6, ambos de doble alto. Tasks, Notes y Keys comparten las reglas de Camera, tamaños del reloj incluidos.
- **640–1399px:** grid de 2 columnas.
- **Por debajo de 640px:** una sola columna.
- El side dock cambia de vertical a barra inferior en 640px (ver [navegacion-y-atajos.md](navegacion-y-atajos.md)). El App dock solo existe desde 1400px (ver [app-dock.md](app-dock.md)).

## Skeletons de carga (spec 23)

- La primera carga de Calendar, Tasks y Notes, y el estado `connecting` de Camera, nunca muestran un texto de carga: solo placeholders con brillo animado con la forma de la card.
- Componentes en `src/components/LoadingSkeletons.tsx`. Los bloques `.skeleton-block` comparten la animación `skeleton-pulse` con el `.skeleton-card` de System.
- Tamaños y cantidades fijos, sin aleatoriedad. Siguen visibles con `prefers-reduced-motion`.
- El contenedor lleva `aria-busy` y un texto de carga `.visually-hidden`. Los bloques son `aria-hidden` y nunca enfocables.
- Las recargas con datos, las mutaciones y los estados de error o de inicio de sesión nunca muestran un skeleton.
- **Camera:** en `connecting`, `.video-feed-container.is-connecting` brilla (badge, OSD y barra PTZ sin cambios). El placeholder `CameraSlash` solo aparece en `offline` ("Camera offline — retrying…").
- **System:** mientras `status === 'loading'` o no hay datos, `App.tsx` pinta el Clock y un `.card <módulo> skeleton-card` por cada módulo de `SKELETON_MODULES`.
- Los skeletons concretos de Calendar, Tasks y Notes se describen en [calendario.md](calendario.md), [tareas.md](tareas.md) y [notas.md](notas.md).
