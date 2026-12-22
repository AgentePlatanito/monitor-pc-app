# Specs

Este proyecto se desarrolla con un método **spec-driven**: ningún cambio de código empieza sin una especificación escrita y aprobada.

## Cómo funciona

1. **Redactar.** Cada cambio empieza como un archivo `NN-slug.md` en esta carpeta, con un número correlativo. Se escribe con el skill `/spec` de Claude Code ([`.claude/skills/spec/`](../.claude/skills/spec/)) a partir de una idea. Ahí se fijan el objetivo, el alcance (qué entra y qué no), el modelo de datos, los archivos afectados, un plan de implementación numerado, los criterios de aceptación, las decisiones tomadas y descartadas, y los riesgos.
2. **Aprobar.** Una persona revisa el spec y cambia su estado a `Aprobado`. Ese cambio lo hace siempre el humano, no el agente.
3. **Implementar.** El skill `/spec-impl NN` ([`.claude/skills/spec-impl/`](../.claude/skills/spec-impl/)) solo acepta specs aprobados. Crea la rama `spec-NN-slug` y sigue el plan paso a paso, con una pausa para revisar el diff después de cada paso. Nunca commitea por su cuenta.
4. **Cerrar.** Se verifican los criterios de aceptación uno por uno, el estado pasa a `Hecho` / `Implementado`, y la rama se mergea con un PR.

Si un cambio no está en el spec, va al spec antes que al código, o a un spec nuevo.

Los dos skills vienen de [Klerith/fernando-skills](https://github.com/Klerith/fernando-skills) (ver `skills-lock.json`). La plantilla de un spec está en [`.claude/skills/spec/template.md`](../.claude/skills/spec/template.md).

## Estados

| Estado | Significado |
| --- | --- |
| `Borrador` | En redacción, todavía cambia |
| `En revisión` | Completo, esperando la aprobación humana |
| `Aprobado` | Listo para `/spec-impl` |
| `Hecho` / `Done` / `Implementado` | Implementado y con los criterios verificados (los specs antiguos usan los tres nombres) |
| `Obsoleto` | Reemplazado o descartado; se conserva como registro |

## Índice

| Nº | Título | Estado | Spec |
| --- | --- | --- | --- |
| 01 | Liquid Glass Dashboard Mockup | Done | [01-liquid-glass-dashboard-mockup.md](01-liquid-glass-dashboard-mockup.md) |
| 02 | Integración con API de sensores en vivo | Done | [02-live-sensor-api-integration.md](02-live-sensor-api-integration.md) |
| 03 | Layout ultrawide 1920×720 con Reloj, Clima y Red | Done | [03-ultrawide-layout-clock-weather-network.md](03-ultrawide-layout-clock-weather-network.md) |
| 04 | Mockup v3: gauges con gradiente, RAM gauge, Storage, Network y Pomodoro visual | Done | [04-mockup-v3-gauges-ram-storage-network.md](04-mockup-v3-gauges-ram-storage-network.md) |
| 05 | Vista Pomodoro (maqueta visual) | Done | [05-pomodoro-view-mockup.md](05-pomodoro-view-mockup.md) |
| 06 | Lógica del Pomodoro: timer, sonidos, notificaciones y persistencia | Done | [06-pomodoro-timer-logic-sounds-notifications.md](06-pomodoro-timer-logic-sounds-notifications.md) |
| 07 | Vista de cámara (maqueta visual) y botón en la card de red | Hecho | [07-camera-view-mockup.md](07-camera-view-mockup.md) |
| 08 | Video en vivo de la cámara EZVIZ vía go2rtc (WebRTC) | Done | [08-ezviz-camera-live-stream.md](08-ezviz-camera-live-stream.md) |
| 09 | Control PTZ de la cámara EZVIZ por ONVIF | Hecho | [09-onvif-ptz-control.md](09-onvif-ptz-control.md) |
| 10 | Zoom digital y Auto Center al preset "default" | Hecho | [10-digital-zoom-and-saved-center.md](10-digital-zoom-and-saved-center.md) |
| 11 | Mockup v4: grid de 20 columnas con reloj horizontal y fila inferior de cinco cards | Hecho | [11-mockup-v4-twenty-column-layout.md](11-mockup-v4-twenty-column-layout.md) |
| 12 | Dock lateral, vista Inicio con calendario y layouts por modo | Hecho | [12-dock-navigation-home-calendar.md](12-dock-navigation-home-calendar.md) |
| 13 | Integración de Google Calendar con login de Google | Hecho | [13-google-calendar-integration.md](13-google-calendar-integration.md) |
| 14 | Calendario: navegación entre días y semanas, 24 colores de calendario y detalle de eventos | Hecho | [14-calendar-navigation-colors-details.md](14-calendar-navigation-colors-details.md) |
| 15 | Sección Tasks: Google Tasks con listas Debo / Debería / Podría | Hecho | [15-google-tasks-section.md](15-google-tasks-section.md) |
| 16 | Formularios de tareas pulidos | Aprobado¹ | [16-task-forms.md](16-task-forms.md) |
| 17 | Sección Notes: notas de Notion al estilo Google Keep | Aprobado¹ | [17-notion-notes.md](17-notion-notes.md) |
| 18 | Dock de programas: lanzar aplicaciones del PC desde el dashboard | Hecho | [18-app-launcher-dock.md](18-app-launcher-dock.md) |
| 19 | Dock de programas: carpetas e indicador de programa abierto | Hecho | [19-dock-folders-running-indicator.md](19-dock-folders-running-indicator.md) |
| 20 | Notes: editor con formato en el panel de la nota | Hecho | [20-notes-rich-text-editor.md](20-notes-rich-text-editor.md) |
| 21 | Atajos de teclado en toda la app y vista de leyenda | Hecho | [21-keyboard-shortcuts.md](21-keyboard-shortcuts.md) |
| 22 | Atajos para la mano izquierda y vista Keys fuera del dock | Hecho | [22-one-hand-shortcuts-hidden-keys-view.md](22-one-hand-shortcuts-hidden-keys-view.md) |
| 23 | Skeletons de carga en Calendar, Tasks, Notes y Camera | Hecho | [23-loading-skeletons.md](23-loading-skeletons.md) |
| 24 | Protección de borradores en paneles, esquema de Notion y exclusiones de lint | Implementado | [24-panel-draft-safety-notion-schema-lint.md](24-panel-draft-safety-notion-schema-lint.md) |
| 25 | Repo público: README interactivo, CLAUDE.md dividido y limpieza para publicar | Aprobado | [25-public-repo-docs-split.md](25-public-repo-docs-split.md) |
| 26 | Dashboard solo en localhost: sin exposición a la LAN | Aprobado | [26-localhost-only-network.md](26-localhost-only-network.md) |
| 27 | System: números animados, barras a escala y datos conservados al volver | Aprobado | [27-system-numbers-bars-cache.md](27-system-numbers-bars-cache.md) |

¹ El código de los specs 16 y 17 ya está en `main`, pero su archivo nunca se pasó a `Hecho`. El índice muestra el estado tal como figura en cada spec.

El spec 16 tuvo una variante, "Formularios de tareas pulidos y Repeat como en Google Tasks", que se borró porque `Repeat` nunca se implementó. Sigue en el historial de git.

Al crear o cerrar un spec, añade o actualiza su fila aquí.
