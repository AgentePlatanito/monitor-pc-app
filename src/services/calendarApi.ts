import type { CalendarColor, CalendarEvent } from '../types/calendar';

// Same-origin routes served by server/calendarPlugin.ts, localhost only.
// Google credentials and the calendar token stay in Node.
const API_BASE = '/api/calendar';
export const CALENDAR_AUTH_START_URL = `${API_BASE}/auth/start`;

export interface CalendarStatusDto {
  configured: boolean;
  isLocal: boolean; // loopback + Host localhost
  email: string | null; // connected account; always null when !isLocal
  tasksGranted: boolean; // the stored token includes the Tasks scope (spec 15)
}

interface CalendarEventDto {
  id: string;
  title: string;
  start: string; // ISO with offset (timed) or 'YYYY-MM-DD' (all day)
  end: string; // exclusive, same format
  allDay: boolean;
  color: CalendarColor;
  calendarName: string;
  location: string | null;
  description: string | null; // plain text, ≤ 1000 characters
  htmlLink: string | null;
  meetLink: string | null;
}

export class CalendarHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Calendar API responded ${status}`);
    this.name = 'CalendarHttpError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: 'no-store', ...init });
  if (!response.ok) throw new CalendarHttpError(response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

// 'YYYY-MM-DD' is local midnight; `new Date(str)` would read it as UTC.
function parseEventDate(value: string, allDay: boolean): Date {
  if (allDay) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(value);
}

function toCalendarEvent(dto: CalendarEventDto): CalendarEvent {
  return {
    id: dto.id,
    title: dto.title,
    start: parseEventDate(dto.start, dto.allDay),
    end: parseEventDate(dto.end, dto.allDay),
    allDay: dto.allDay,
    color: dto.color,
    calendarName: dto.calendarName,
    location: dto.location,
    description: dto.description,
    htmlLink: dto.htmlLink,
    meetLink: dto.meetLink,
  };
}

export function fetchCalendarStatus(): Promise<CalendarStatusDto> {
  return request<CalendarStatusDto>('/status');
}

export function signOutCalendar(): Promise<void> {
  return request<void>('/signout', { method: 'POST' });
}

/** Throws CalendarHttpError: 401 not signed in, 403 not localhost. */
export async function fetchCalendarEvents(start: Date, end: Date): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({ start: start.toISOString(), end: end.toISOString() });
  const events = await request<CalendarEventDto[]>(`/events?${params}`);
  return events.map(toCalendarEvent);
}
