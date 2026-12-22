# App dock (lanzador de programas)

El App dock es una barra de programas de la PC que se abren con un clic, opcionalmente agrupados en carpetas, con un punto debajo de los que ya están abiertos. Solo aparece en pantallas de **1400px o más**: en Home ocupa la fila de abajo; en los otros modos se esconde y sube al acercar el mouse al borde inferior. Es opcional: sin `launcher.config.json` no se muestra nada.

Detalle técnico: [docs/architecture/app-dock.md](../architecture/app-dock.md).

## 1. Crear la configuración

```bash
copy launcher.config.example.json launcher.config.json
```

`launcher.config.json` está en `.gitignore` (tiene rutas de tu PC). Se lee **en cada petición**: los cambios se ven al volver a la pestaña del dashboard o recargarla, sin reiniciar ni compilar.

Si el archivo tiene un error, el dock muestra *"launcher.config.json is invalid"*; el motivo exacto (por ejemplo `groups[1][2]: …`) aparece como tooltip.

## 2. Estructura

```json
{
  "version": 1,
  "groups": [
    [ { "id": "terminal", "name": "Terminal", "target": "wt", "icon": "terminal-window" } ],
    [ { "id": "vscode", "name": "VS Code", "target": "C:\\Users\\yo\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe" } ]
  ]
}
```

`groups` es una lista de grupos; entre grupos se dibuja un divisor. Los grupos vacíos se ignoran.

## 3. Campos de un programa

| Campo | Obligatorio | Qué es |
| --- | --- | --- |
| `id` | Sí | Identificador en kebab-case (`mi-app`), único en todo el archivo (también dentro de carpetas) |
| `name` | Sí | Nombre del tooltip |
| `target` | Sí | Qué abrir: un `.exe`, un `.lnk`, una carpeta, un comando del `PATH` (`wt`, `code`) o una URL / protocolo (`https://…`, `spotify:`, `ms-settings:`) |
| `args` | No | Lista de argumentos (`["--processStart", "Discord.exe"]`) |
| `icon` | No | Nombre de un ícono de [Phosphor](https://phosphoricons.com/) en kebab-case (ver `src/constants/appIcons.ts`) |
| `image` | No | Nombre de archivo (solo el nombre) de un `.png` / `.svg` / `.webp` en `public/app-icons/` |
| `color` | No | Color del ícono y del punto de abierto: `#rgb` o `#rrggbb` |
| `process` | No | Nombre del `.exe` (sin ruta) para el indicador de abierto |

- **Ícono:** como mucho uno de `icon` o `image`. Si no pones ninguno, el `target` debe ser una ruta absoluta y el dock muestra **el ícono propio de Windows** del programa (se extrae una vez y se cachea en `.app-icon-cache/`). URLs, protocolos y comandos del `PATH` no tienen archivo del que sacar un ícono: necesitan `icon` o `image`. Cómo añadir imágenes: [public/app-icons/README.md](../../public/app-icons/README.md).
- **Rutas:** prefiere rutas absolutas o `.lnk`. Un comando del `PATH` que no existe abre un diálogo de error de Windows; una ruta absoluta inexistente solo muestra *"Couldn't open X — file not found"*.
- En JSON las barras invertidas se escriben dobles: `C:\\Program Files\\…`.

## 4. Carpetas

Una carpeta es una entrada con `apps` en lugar de `target`:

```json
{
  "id": "desarrollo",
  "name": "Desarrollo",
  "icon": "folder",
  "color": "#00e5ff",
  "apps": [
    { "id": "terminal", "name": "Terminal", "target": "wt", "icon": "terminal-window", "process": "WindowsTerminal.exe" }
  ]
}
```

- `icon` o `image` es obligatorio; `color` es opcional.
- `apps` no puede estar vacío y **solo hay un nivel**: no se permiten carpetas dentro de carpetas.
- Una carpeta no lleva `target`, `args` ni `process`.
- Al hacer clic se abre un panel encima con sus programas (hasta 6 por fila). Se cierra con otro clic, `Esc`, un clic afuera o al abrir un programa.

## 5. Indicador de abierto

Un punto bajo el ícono indica que el programa ya está abierto (en una carpeta, que alguno de sus programas lo está). Es solo visual: el clic siempre lanza otra vez. El nombre de proceso se busca así:

1. `process`, si lo pusiste.
2. El nombre del `.exe` si `target` es una ruta absoluta a un `.exe`.
3. El `.exe` al que apunta un `.lnk` con ruta absoluta.

**Necesitan `process`:** URLs, protocolos, comandos del `PATH`, lanzadores tipo `Update.exe` (Discord) y los `.lnk` de Office (no exponen su destino). Para saber el nombre, busca el programa en el Administrador de tareas → clic derecho → *Ir a detalles*.

## Seguridad

- Solo funciona en la PC (`http://localhost`; `http://127.0.0.1:<puerto>` redirige ahí) y solo se puede lanzar desde el propio dashboard. La lista de programas y sus íconos tampoco salen de la PC.
- El navegador solo envía el `id`; las rutas y argumentos nunca salen del servidor.
- Los programas se abren con los permisos del servidor de Vite (no elevados).
