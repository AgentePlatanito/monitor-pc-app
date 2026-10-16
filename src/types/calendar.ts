// Color names match Google Calendar's 11 event colors (colorId '1'..'11' in order)
export type CalendarColor =
  | 'lavender' | 'sage' | 'grape' | 'flamingo' | 'banana' | 'tangerine'
  | 'peacock' | 'graphite' | 'blueberry' | 'basil' | 'tomato';

export interface CalendarEvent {
  id: string; // `${calendarId}|${eventId}`
  title: string;
  start: Date; // local time
  end: Date; // local time, exclusive. May cross midnight
  allDay: boolean; // true: start/end at local midnight
  color: CalendarColor;
}

export type CalendarViewMode = 'day' | 'week';

export type CalendarStatus =
  | 'loading' | 'not-configured' | 'signed-out'
  | 'device-pending' | 'needs-connection' | 'ready';

export type CalendarNotice = 'denied' | 'scope' | 'error' | 'expired';
