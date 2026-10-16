import type { CalendarColor, CalendarEvent } from '../types/calendar';

// Same-origin routes served by server/calendarPlugin.ts. Google credentials and
// the calendar token stay in Node; the browser only holds the session cookie.
const API_BASE = '/api/calendar';
export const CALENDAR_AUTH_START_URL = `${API_BASE}/auth/start`;

export interface CalendarStatusDto {
  configured: boolean;
  email: string | null; // valid session of this browser
  calendarConnected: boolean;
  canConnect: boolean; // loopback + Host localhost
}

export interface DeviceFlowStart {
  flowId: string;
  userCode: string;
  verificationUrl: string;
  expiresAt: number; // epoch ms
  intervalSec: number;
}

export interface DevicePollResult {
  status: 'pending' | 'denied' | 'expired' | 'ok';
  intervalSec?: number;
  email?: string;
}

interface CalendarEventDto {
  id: string;
  title: string;
  start: string; // ISO with offset (timed) or 'YYYY-MM-DD' (all day)
  end: string; // exclusive, same format
  allDay: boolean;
  color: CalendarColor;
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

function postJson<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
  };
}

export function fetchCalendarStatus(): Promise<CalendarStatusDto> {
  return request<CalendarStatusDto>('/status');
}

export function startDeviceFlow(): Promise<DeviceFlowStart> {
  return postJson<DeviceFlowStart>('/device/start');
}

export function pollDeviceFlow(flowId: string): Promise<DevicePollResult> {
  return postJson<DevicePollResult>('/device/poll', { flowId });
}

export function signOutCalendar(): Promise<void> {
  return postJson<void>('/signout');
}

/** Throws CalendarHttpError: 401 no session, 409 calendar not connected. */
export async function fetchCalendarEvents(start: Date, end: Date): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({ start: start.toISOString(), end: end.toISOString() });
  const events = await request<CalendarEventDto[]>(`/events?${params}`);
  return events.map(toCalendarEvent);
}
