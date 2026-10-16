# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Liquid Glass System Monitor — a React + Vite dashboard that visualizes PC hardware sensor data (CPU/GPU usage, temps, RAM, storage, power, fans) using a glassmorphism ("Liquid Glass") aesthetic. The current design reference is `resources/liquid_glass_calendar.html`, a static HTML/CSS mockup (side dock + four modes) used as the reference for the React components.

## Commands

- `npm run dev` — start the Vite dev server
- `npm run build` — type-check (`tsc -b`) then production build with Vite
- `npm run lint` — run ESLint over the project
- `npm run preview` — preview the production build locally

There is no test runner configured in this project.

## Architecture

- **Build tooling**: Vite + `@vitejs/plugin-react`, TypeScript project references split across `tsconfig.app.json` (app source) and `tsconfig.node.json` (Vite config itself).
- **Entry point**: `src/main.tsx` mounts `src/App.tsx` into `index.html`.
- **Navigation**: a fixed side dock (`src/components/SideDock.tsx`) is the only navigation — Home, System, Focus (Pomodoro) and Camera, plus a Full (fullscreen, via `src/hooks/useFullscreen.ts`) button. Vertical on the left from 640px up (`body` reserves `padding-left: 130px`), a full-width bar at the bottom below 640px (`body` reserves `padding-bottom`). The active mode (`AppView` in `App.tsx`: `'home' | 'system' | 'pomodoro' | 'camera'`) is not persisted: the app opens in Focus if a running/paused Pomodoro session was restored, otherwise Home. Cards contain no navigation buttons. While a session is active, the Focus button shows `mm:ss` and a red (focus) / green (rest) dot.
- **Styling**: plain CSS (`src/App.css`, `src/index.css`), no CSS framework, `backdrop-filter` for the glass effect. `.dashboard` carries `data-mode="home|system|pomodoro|camera"` and module placements are written per mode with `[data-mode]` selectors. App only mounts the active mode's modules (sensor polling runs only in System). From 1400px up it is a 20-column × 2-row CSS Grid (capped at 1800×720, no page scroll):
  - Home: Clock 8 + Calendar 12, both double height.
  - System: Clock / CPU / GPU at 10/5/5 on top, RAM / Storage / Power / Network at 5 each below.
  - Focus / Camera: Pomodoro or Camera 14 + Clock 6, both double height.
  - 640–1399px is a 2-column grid and below 640px a single column. See `resources/liquid_glass_calendar.html` for the full styling reference (CSS variables for glass background/border/blur, neon accent colors per metric type, `--cal-*` event colors, gauge markup).
- **Charts/gauges**: built as hand-rolled inline SVG (gauges and donut charts), not a charting library — follow the same approach when implementing real components, matching the mockup's SVG structure.
- **Icons**: Phosphor Icons (loaded via `@phosphor-icons/web` in the mockup).
- **Sensor data shape**: `resources/data.json` is a sample response in the LibreHardwareMonitor/OpenHardwareMonitor web-server JSON format — a recursive tree of nodes (`Text`, `Min`, `Value`, `Max`, `SensorId`/`HardwareId`, `Type`, `Children`). Any real data-fetching logic added to the app should expect and parse this nested tree shape (walking `Children` to find sensors by `SensorId`/`Type`), not a flat metrics object.
- **Dashboard modules** (per the mockup/README): CPU & GPU (gauge + temp/freq or VRAM bars), RAM (donut chart), Storage & Net (typographic readouts), Power & Cool (wattage + animated fan RPM).
- **Clock card** (`ClockCard.tsx`, shown in every mode): time + date with the weather built in (`WeatherInline.tsx`; there is no separate weather card). Sizes change per mode via CSS. The humidity / wind / rain / feels-like mini-stats show only in Home. In System it receives a `systemControls` slot with the "Disconnected" badge and the refresh rate selector (`RefreshRateControl.tsx`).
- **Calendar card** (`CalendarCard.tsx`, Home only): real Google Calendar events of the current week (spec 13). Month/year title, Day/Week toggle (local state, starts on Day). Day view: all-day strip on top, 24 hourly slots of 60px, overlapping events in columns (`src/services/calendarLayout.ts`), a current-time line, opens scrolled to the current hour − 1. Week view: Monday–Sunday header, all-day row and per-day "HH:MM title" columns. Data comes from `src/hooks/useGoogleCalendar.ts` → `/api/calendar/*`, served by the Vite plugin `server/calendarPlugin.ts` (Google OAuth in Node, credentials from `.env` without `VITE_`). **Localhost only:** every route but `/status` answers 403 unless the peer is loopback and `Host` is `localhost`; LAN browsers see a "only available on the PC" message. The refresh token is persisted encrypted (AES-256-GCM, key from `CALENDAR_TOKEN_SECRET`) in the git-ignored `.calendar-token` (`server/calendarTokenStore.ts`), so the calendar survives restarts.
