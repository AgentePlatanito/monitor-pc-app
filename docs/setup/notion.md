# Notas (Notion)

El modo **Notes** muestra y edita las notas de una base de datos de Notion como un mosaico al estilo Google Keep. Usa una **integración interna** de Notion: no hay login en la app, el token vive en `.env` y solo lo lee el servidor de Vite. Es opcional: sin configurar, la card muestra "Notion is not configured" y el resto de la app funciona igual.

**Solo funciona en la PC** (`http://localhost:4173` o `:5173`), igual que Google. `http://127.0.0.1:<puerto>` redirige a `localhost`.

Detalle técnico: [docs/architecture/notas.md](../architecture/notas.md).

## 1. Crear la integración

1. Abre [notion.so/profile/integrations](https://www.notion.so/profile/integrations) → **New integration**.
2. Tipo **Internal**, elige el workspace y ponle un nombre (por ejemplo "Monitor PC").
3. En **Capabilities** deja marcadas *Read content*, *Update content* e *Insert content*.
4. Copia el **Internal Integration Secret** (empieza por `ntn_` o `secret_`): es tu `NOTION_TOKEN`.

## 2. Crear la base de datos

Crea una base de datos (página completa) con **exactamente estas 5 propiedades**:

| Propiedad | Tipo en Notion | Para qué |
| --- | --- | --- |
| `Title` | Title | Título de la nota (renombra la columna de título por defecto, "Name" / "Nombre") |
| `Content` | Text | Contenido, guardado como Markdown |
| `Label` | Multi-select | Etiquetas; sus opciones y colores son los chips de filtro |
| `Fixed` | Checkbox | Nota fijada (pinned) |
| `Archived` | Checkbox | Nota archivada |

- Los nombres **no distinguen mayúsculas** (`title`, `CONTENT` también valen), pero el tipo debe coincidir.
- Si falta una propiedad o tiene otro tipo, la card muestra *"Missing properties in Notion: …"* con los nombres que faltan.
- **Solo se pueden poner etiquetas que ya existen** en Notion: crea las opciones de `Label` desde Notion; la app no las crea.
- Puede tener más propiedades: la app las ignora.

## 3. Compartir la base con la integración

En la página de la base: menú **`…`** (arriba a la derecha) → **Connections** → busca tu integración y confírmala. Sin este paso la API responde que la base no existe.

## 4. Variables en `.env`

```env
NOTION_TOKEN=ntn_...
NOTION_DATABASE_ID=0123456789abcdef0123456789abcdef
```

`NOTION_DATABASE_ID` son los 32 caracteres hexadecimales de la URL de la base, con o sin guiones:

```text
https://www.notion.so/mi-workspace/0123456789abcdef0123456789abcdef?v=...
                                   └────────── NOTION_DATABASE_ID ─────────┘
```

Reinicia `npm run dev` o ejecuta `scripts\monitor.bat restart` para que el servidor lea las variables.

## Cosas a saber

- El contenido se guarda como **Markdown** en la propiedad `Content`: en Notion verás los símbolos (`**negrita**`, `- [ ] tarea`) en crudo. Editar una nota desde la app reemplaza el formato que hubieras puesto en Notion.
- Cada nota admite hasta 200 000 caracteres de contenido.
- Borrar una nota la mueve a la papelera de Notion (se puede recuperar desde allí).
- Las notas se recargan al entrar a Notes, cada 5 minutos y con el botón de refresco. El orden manual (arrastrar y soltar) se guarda en el navegador, no en Notion.
