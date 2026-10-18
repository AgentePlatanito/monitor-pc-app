// Google Calendar's 11 event colors (event colorId '1'..'11' in order)
export type CalendarEventColor =
  | 'lavender' | 'sage' | 'grape' | 'flamingo' | 'banana' | 'tangerine'
  | 'peacock' | 'graphite' | 'blueberry' | 'basil' | 'tomato';

// Google Calendar's 24 calendar colors (calendar colorId '1'..'24' in order).
// The names are the app's own: the API only exposes ids.
export type CalendarListColor =
  | 'cocoa' | 'brick' | 'cherry' | 'coral' | 'pumpkin' | 'mango'
  | 'mint' | 'emerald' | 'lime' | 'pistachio' | 'lemon' | 'citron'
  | 'seafoam' | 'aqua' | 'sky' | 'cobalt' | 'periwinkle' | 'wisteria'
  | 'silver' | 'birch' | 'rose' | 'blossom' | 'orchid' | 'amethyst';

export type CalendarColor = CalendarEventColor | CalendarListColor;

export interface CalendarEvent {
  id: string; // `${calendarId}|${eventId}`
  title: string;
  start: Date; // local time
  end: Date; // local time, exclusive. May cross midnight
  allDay: boolean; // true: start/end at local midnight
  color: CalendarColor;
  calendarName: string; // summaryOverride ?? summary of the calendar
  location: string | null;
  description: string | null; // plain text, ≤ 1000 characters
  htmlLink: string | null; // the event in Google Calendar
  meetLink: string | null; // Google's hangoutLink
}

export type CalendarViewMode = 'day' | 'week';

export type CalendarStatus =
  | 'loading' | 'not-configured' | 'local-only' | 'signed-out' | 'ready';

export type CalendarNotice = 'denied' | 'scope' | 'error';
