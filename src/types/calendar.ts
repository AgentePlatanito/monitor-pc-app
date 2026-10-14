// Color names match Google Calendar's, so the integration can map them directly
export type CalendarColor = 'flamingo' | 'peacock' | 'tomato' | 'grape' | 'sage';

export interface CalendarEvent {
  id: string;
  title: string;
  start: Date; // local time
  end: Date; // local time, > start, same day
  color: CalendarColor;
}

export type CalendarViewMode = 'day' | 'week';
