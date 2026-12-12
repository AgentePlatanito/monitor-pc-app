# Capturas del README

El [README](../../README.md) enlaza estas 8 capturas con nombres fijos. Hasta que existan, sus imágenes aparecen rotas en GitHub.

| Archivo | Qué mostrar | Dónde se usa |
| --- | --- | --- |
| `home.png` | Modo **Home**: reloj con clima completo + calendario (vista Week o Day con eventos) | Encabezado del README y `<details>` de Home |
| `tasks.png` | Modo **Tasks**: las 3 columnas con algunas tareas, fechas y una subtarea | `<details>` de Tasks |
| `notes.png` | Modo **Notes**: mosaico con notas fijadas, etiquetas de colores y algún checklist | `<details>` de Notes |
| `system.png` | Modo **System**: las 6 cards de sensores con datos (no el skeleton) | `<details>` de System |
| `focus.png` | Modo **Focus**: Pomodoro en marcha (fase Focus o Rest) | `<details>` de Focus |
| `camera.png` | Modo **Camera**: video en LIVE con la barra PTZ | `<details>` de Camera |
| `keys.png` | Vista **Keys** (`Alt+K`): leyenda de atajos | `<details>` de Keys |
| `app-dock.png` | **App dock** visible (en Home, o levantado en otro modo), mejor con una carpeta abierta | `<details>` de App dock |

## Cómo tomarlas

- **Resolución sugerida:** la ventana del dashboard a **1920×1080 o más** (el layout de 20 columnas empieza en 1400px de ancho). Captura solo la ventana, sin la barra de tareas.
- **Formato:** PNG. Si alguna pasa de ~1 MB, comprímela (por ejemplo con [Squoosh](https://squoosh.app/) u `oxipng`).
- `scripts\monitor.bat start` abre el dashboard a pantalla completa: `Win+Shift+S` → *Ventana* da una captura limpia.

## ⚠️ Antes de subirlas: revisa tus datos

Las capturas muestran datos reales. Antes de commitear cada una, comprueba que **no se vea nada privado**:

- **Calendario:** títulos, ubicaciones o enlaces de Meet de eventos personales o de trabajo.
- **Tareas y notas:** contenido personal, nombres, teléfonos, direcciones, contraseñas.
- **Cámara:** el interior de tu casa, personas, matrículas o cualquier cosa que identifique el lugar.
- **Clima y reloj:** el nombre de tu ciudad (`VITE_WEATHER_LOCATION_NAME`).
- **App dock y System:** nombres de programas o de hardware que no quieras mostrar.

Si hace falta, usa una cuenta, una lista o una base de Notion de prueba con datos inventados, o difumina la zona antes de guardar.
