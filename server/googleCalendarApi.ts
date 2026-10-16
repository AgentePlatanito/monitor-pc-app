// Google Calendar API reader (spec 13): visible calendars, their events in a
// time range, color mapping and the DTO sent to the browser. Only fetch.

const API_BASE = 'https://www.googleapis.com/calendar/v3';
export const CALENDAR_API_TIMEOUT_MS = 10_000;
const MAX_RESULTS = 250; // no paging: enough for a personal week

// Same union as src/types/calendar.ts; the server keeps its own copy because
// it is compiled by tsconfig.node.json.
export type CalendarColor =
  | 'lavender' | 'sage' | 'grape' | 'flamingo' | 'banana' | 'tangerine'
  | 'peacock' | 'graphite' | 'blueberry' | 'basil' | 'tomato';

export interface CalendarEventDto {
  id: string; // `${calendarId}|${eventId}`
  title: string;
  start: string; // ISO with offset (timed) or 'YYYY-MM-DD' (all day)
  end: string; // exclusive, same format
  allDay: boolean;
  color: CalendarColor;
}

// Google event colorId '1'..'11' in order, with Google's reference hex.
const GOOGLE_COLORS: ReadonlyArray<[CalendarColor, string]> = [
  ['lavender', '#7986cb'],
  ['sage', '#33b679'],
  ['grape', '#8e24aa'],
  ['flamingo', '#e67c73'],
  ['banana', '#f6bf26'],
  ['tangerine', '#f4511e'],
  ['peacock', '#039be5'],
  ['graphite', '#616161'],
  ['blueberry', '#3f51b5'],
  ['basil', '#0b8043'],
  ['tomato', '#d50000'],
];
const FALLBACK_COLOR: CalendarColor = 'peacock';

export class CalendarApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalendarApiError';
  }
}

interface CalendarListEntry {
  id: string;
  primary?: boolean;
  selected?: boolean;
  backgroundColor?: string;
}

interface EventDateTime {
  date?: string;
  dateTime?: string;
}

interface GoogleEvent {
  id: string;
  iCalUID?: string;
  summary?: string;
  colorId?: string;
  start?: EventDateTime;
  end?: EventDateTime;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** Nearest of the 11 Google colors by RGB distance. */
export function nearestCalendarColor(hex: string | undefined): CalendarColor {
  const rgb = hex ? hexToRgb(hex) : null;
  if (!rgb) return FALLBACK_COLOR;
  let best = FALLBACK_COLOR;
  let bestDistance = Infinity;
  for (const [name, referenceHex] of GOOGLE_COLORS) {
    const [r, g, b] = hexToRgb(referenceHex)!;
    const distance = (r - rgb[0]) ** 2 + (g - rgb[1]) ** 2 + (b - rgb[2]) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  }
  return best;
}

function eventColorFromId(colorId: string | undefined): CalendarColor | null {
  const index = Number(colorId) - 1;
  return Number.isInteger(index) && GOOGLE_COLORS[index] ? GOOGLE_COLORS[index][0] : null;
}

async function getJson(path: string, accessToken: string, query: Record<string, string>): Promise<unknown> {
  const url = new URL(`${API_BASE}${path}`);
  url.search = new URLSearchParams(query).toString();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(CALENDAR_API_TIMEOUT_MS),
    });
  } catch (error) {
    throw new CalendarApiError(`Google Calendar request failed: ${(error as Error).message}`);
  }
  if (!response.ok) throw new CalendarApiError(`Google Calendar responded ${response.status}`);
  return response.json();
}

async function listSelectedCalendars(accessToken: string): Promise<CalendarListEntry[]> {
  const body = (await getJson('/users/me/calendarList', accessToken, {
    maxResults: String(MAX_RESULTS),
  })) as { items?: CalendarListEntry[] };
  const selected = (body.items ?? []).filter((calendar) => calendar.selected === true);
  // Primary first so it wins the dedupe; the rest keep Google's order.
  return [...selected.filter((c) => c.primary), ...selected.filter((c) => !c.primary)];
}

async function listCalendarEvents(
  calendarId: string,
  accessToken: string,
  timeMin: string,
  timeMax: string,
): Promise<GoogleEvent[]> {
  const body = (await getJson(`/calendars/${encodeURIComponent(calendarId)}/events`, accessToken, {
    timeMin,
    timeMax,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(MAX_RESULTS),
  })) as { items?: GoogleEvent[] };
  return body.items ?? [];
}

function toDto(calendar: CalendarListEntry, event: GoogleEvent): CalendarEventDto | null {
  const allDay = Boolean(event.start?.date);
  const start = allDay ? event.start?.date : event.start?.dateTime;
  const end = allDay ? event.end?.date : event.end?.dateTime;
  if (!start || !end) return null;
  return {
    id: `${calendar.id}|${event.id}`,
    title: event.summary?.trim() || '(No title)',
    start,
    end,
    allDay,
    color: eventColorFromId(event.colorId) ?? nearestCalendarColor(calendar.backgroundColor),
  };
}

// Timed starts are compared as instants: two calendars may format the same
// dateTime with different offsets.
function dedupeKey(event: GoogleEvent, dto: CalendarEventDto): string {
  const start = dto.allDay ? dto.start : String(Date.parse(dto.start));
  return `${event.iCalUID ?? dto.id}|${start}`;
}

/**
 * Events of every visible calendar in [timeMin, timeMax). A failing calendar
 * is logged and skipped; throws CalendarApiError when calendarList fails or
 * every calendar fails.
 */
export async function fetchVisibleEvents(
  accessToken: string,
  timeMin: string,
  timeMax: string,
): Promise<CalendarEventDto[]> {
  const calendars = await listSelectedCalendars(accessToken);
  const results = await Promise.allSettled(
    calendars.map((calendar) => listCalendarEvents(calendar.id, accessToken, timeMin, timeMax)),
  );

  const events: CalendarEventDto[] = [];
  const seen = new Set<string>();
  let failures = 0;
  results.forEach((result, index) => {
    const calendar = calendars[index];
    if (result.status === 'rejected') {
      failures++;
      console.error(`[calendar] events of ${calendar.id} failed: ${(result.reason as Error).message}`);
      return;
    }
    for (const event of result.value) {
      const dto = toDto(calendar, event);
      if (!dto) continue;
      const key = dedupeKey(event, dto);
      if (seen.has(key)) continue;
      seen.add(key);
      events.push(dto);
    }
  });

  if (calendars.length > 0 && failures === calendars.length) {
    throw new CalendarApiError('Every calendar failed to load');
  }
  return events;
}
