# App dock icons

Own logos for the app dock (spec 18). Entries whose `target` is an absolute path (`C:\…\App.exe`, a `.lnk`) need nothing: with no `icon` / `image` the dock shows the program's own Windows icon (`server/appIconExtractor.ts`, cached in `.app-icon-cache/`). Use an image here for targets with no file to read an icon from: URLs and protocols (`ms-teams:`, `com.epicgames.launcher://…`) and `PATH` commands (`wt`).

1. Drop the file here: **PNG, SVG or WebP**. A square image of at least 128×128 px looks best. It is shown at the icon size (2.2rem) with `object-fit: contain`.
2. Point the entry at it in `launcher.config.json` with `image` (the file name only, no folders):

   ```json
   { "id": "notion", "name": "Notion", "target": "notion:", "image": "notion.png" }
   ```

An entry has `icon` (a Phosphor name from `src/constants/appIcons.ts`), `image`, or neither (absolute `target` only), never both. `color` is ignored for images and Windows icons.

With `npm run dev` a new file is served right away. `vite preview` (what `scripts\monitor.bat` runs) serves `dist/`, where `vite build` copies this folder: after adding an image run `scripts\monitor.bat build` (or `restart`), which rebuilds because `public/` changed. Changes to `launcher.config.json` itself never need a build: switch back to the dashboard's tab (or reload it) to see them.
