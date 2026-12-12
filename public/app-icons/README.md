# Íconos del App dock

Logos propios para el App dock (spec 18). Las entradas cuyo `target` es una ruta absoluta (`C:\…\App.exe`, un `.lnk`) no necesitan nada: sin `icon` / `image`, el dock muestra el ícono propio de Windows del programa (`server/appIconExtractor.ts`, cacheado en `.app-icon-cache/`). Usa una imagen de esta carpeta para los `target` que no tienen un archivo del que leer un ícono: URLs y protocolos (`ms-teams:`, `com.epicgames.launcher://…`) y comandos del `PATH` (`wt`).

1. Copia el archivo aquí: **PNG, SVG o WebP**. Lo mejor es una imagen cuadrada de al menos 128×128 px. Se muestra al tamaño del ícono (2.2rem) con `object-fit: contain`.
2. Apunta la entrada a él en `launcher.config.json` con `image` (solo el nombre del archivo, sin carpetas):

   ```json
   { "id": "notion", "name": "Notion", "target": "notion:", "image": "notion.png" }
   ```

Una entrada tiene `icon` (un nombre de Phosphor de `src/constants/appIcons.ts`), `image` o ninguno de los dos (solo con un `target` absoluto), nunca ambos. `color` se ignora en imágenes e íconos de Windows.

Con `npm run dev` un archivo nuevo se sirve al instante. `vite preview` (lo que ejecuta `scripts\monitor.bat`) sirve `dist/`, adonde `vite build` copia esta carpeta: después de añadir una imagen ejecuta `scripts\monitor.bat build` (o `restart`, que recompila porque cambió `public/`). Los cambios en el propio `launcher.config.json` nunca necesitan build: vuelve a la pestaña del dashboard (o recárgala) para verlos.

Guía completa de la configuración: [docs/setup/app-dock.md](../../docs/setup/app-dock.md).

## Archivos incluidos

| Archivo | Origen | Licencia |
| --- | --- | --- |
| `chatgpt.png` | Logo de ChatGPT (OpenAI) | Desconocida: marca de terceros, revisar antes de publicar |
| `claude.png` | Logo de Claude (Anthropic) | Desconocida: marca de terceros, revisar antes de publicar |

Si no puedes confirmar que se pueden redistribuir, bórralos antes de hacer público el repo y usa `icon` o el ícono de Windows en su lugar.
