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
- **Calendar card** (`CalendarCard.tsx`, Home only): real Google Calendar events (specs 13 and 14). Day/Week toggle (local state, starts on Day). `‹ Today ›` navigation moves 1 day (Day) or 7 (Week) with no range limit; `selectedDay` is `null` while following today (so it rolls over at midnight), and 5 min without `pointerdown` / `keydown` / `wheel` in the card on another date bring it back to today in the same mode. The title is the shown date (`Friday, October 16` + `Today` badge, `Fri, Oct 16` below 1600px, where `Today` also becomes an icon) or the week range (`Sep 28 – Oct 4, 2026`); date helpers and formatters live in `src/services/calendarDates.ts`. Day view: all-day strip on top, 24 hourly slots of 60px, overlapping events in columns (`src/services/calendarLayout.ts`), a current-time line only on today, scrolled to the current hour − 1 (today) or 07:00 (other days) on mount and on day change. Week view: Monday–Sunday header (click a day → Day on it), all-day row and a shared 24-hour timeline (hour gutter on the left, 60px per hour like Day, overlapping events in columns, current-time line in today's column, same initial scroll as Day) with "HH:MM title" events positioned by time. Past events are dimmed (`.is-past`) and the one in progress glows (`.is-now`). Events and all-day chips are focusable buttons that open `CalendarEventPopover.tsx` (title, calendar, time, location, Meet, plain-text description clamped to 4 lines, link to Google Calendar), placed inside `.calendar-container` and closed by Esc / outside click / X / navigation. Colors: 35 neon classes (`.bg-<name>`, `--cal-<name>` in `index.css`) = Google's 11 event colors + its 24 calendar colors under app-own names; the event `colorId` wins, then the calendar's exact palette `colorId`, then the nearest by RGB (`server/googleCalendarApi.ts`). Data comes from `src/hooks/useGoogleCalendar.ts`, which loads the week containing the shown date and keeps every loaded week in an in-memory cache (cached weeks show at once and reload in the background; emptied on sign out / 401 / 403), → `/api/calendar/*`, served by the Vite plugin `server/calendarPlugin.ts` (Google OAuth in Node, credentials from `.env` without `VITE_`). **Localhost only:** every route but `/status` answers 403 unless the peer is loopback and `Host` is `localhost`; LAN browsers see a "only available on the PC" message. The refresh token is persisted encrypted (AES-256-GCM, key from `CALENDAR_TOKEN_SECRET`) in the git-ignored `.calendar-token` (`server/calendarTokenStore.ts`), so the calendar survives restarts.
