# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Liquid Glass System Monitor — a React + Vite dashboard that visualizes PC hardware sensor data (CPU/GPU usage, temps, RAM, storage, power, fans) using a glassmorphism ("Liquid Glass") aesthetic. The app itself is currently an early scaffold (`src/App.tsx` is a placeholder); the target design lives in `resources/liquid_glass_dashboard.html`, a static HTML/CSS mockup that should be used as the reference for building out the real React components.

## Commands

- `npm run dev` — start the Vite dev server
- `npm run build` — type-check (`tsc -b`) then production build with Vite
- `npm run lint` — run ESLint over the project
- `npm run preview` — preview the production build locally

There is no test runner configured in this project.

## Architecture

- **Build tooling**: Vite + `@vitejs/plugin-react`, TypeScript project references split across `tsconfig.app.json` (app source) and `tsconfig.node.json` (Vite config itself).
- **Entry point**: `src/main.tsx` mounts `src/App.tsx` into `index.html`.
- **Styling**: plain CSS (`src/App.css`, `src/index.css`), no CSS framework. The ultrawide dashboard (≥1400px) uses a 20-column CSS Grid — Clock / CPU / GPU spanning 8/6/6 on the top row, and Weather / RAM / Storage / Power / Network at 4 columns each on the bottom row — plus `backdrop-filter` for the glass effect. See `resources/liquid_glass_dashboard_4.html` (the current mockup) for the full styling reference (CSS variables for glass background/border/blur, neon accent colors per metric type, gauge/donut chart markup).
- **Charts/gauges**: built as hand-rolled inline SVG (gauges and donut charts), not a charting library — follow the same approach when implementing real components, matching the mockup's SVG structure.
- **Icons**: Phosphor Icons (loaded via `@phosphor-icons/web` in the mockup).
- **Sensor data shape**: `resources/data.json` is a sample response in the LibreHardwareMonitor/OpenHardwareMonitor web-server JSON format — a recursive tree of nodes (`Text`, `Min`, `Value`, `Max`, `SensorId`/`HardwareId`, `Type`, `Children`). Any real data-fetching logic added to the app should expect and parse this nested tree shape (walking `Children` to find sensors by `SensorId`/`Type`), not a flat metrics object.
- **Dashboard modules** (per the mockup/README): CPU & GPU (gauge + temp/freq or VRAM bars), RAM (donut chart), Storage & Net (typographic readouts), Power & Cool (wattage + animated fan RPM).
