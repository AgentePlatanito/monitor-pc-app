import type { CalendarColor, CalendarEvent } from '../types/calendar';

// Placeholder data source for CalendarCard until the Google Calendar
// integration replaces it with a function of the same output shape.

interface MockEventTemplate {
  title: string;
  start: [hours: number, minutes: number];
  end: [hours: number, minutes: number];
  color: CalendarColor;
}

// Always placed on today, so the Day view is never empty
const TODAY_EVENTS: MockEventTemplate[] = [
  { title: 'Daily Standup', start: [9, 0], end: [10, 0], color: 'peacock' },
  { title: 'Deep Work', start: [10, 30], end: [12, 0], color: 'grape' },
  { title: 'Lunch', start: [13, 0], end: [14, 0], color: 'sage' },
  { title: 'Dentist Appointment', start: [15, 0], end: [16, 0], color: 'tomato' },
  { title: 'Gym', start: [19, 0], end: [21, 0], color: 'flamingo' },
];

// One per weekday (Monday = 0); the entry for today's weekday is skipped
const WEEK_EVENTS: MockEventTemplate[] = [
  { title: 'Team Standup', start: [9, 0], end: [9, 30], color: 'peacock' },
  { title: 'Design Review', start: [14, 0], end: [15, 0], color: 'grape' },
  { title: 'Lunch with Team', start: [12, 30], end: [13, 30], color: 'sage' },
  { title: 'Project Sync', start: [16, 0], end: [17, 0], color: 'peacock' },
  { title: 'Sprint Planning', start: [10, 0], end: [11, 30], color: 'grape' },
  { title: 'Grocery Shopping', start: [10, 0], end: [11, 0], color: 'tomato' },
  { title: 'Family Dinner', start: [18, 0], end: [19, 30], color: 'flamingo' },
];

function atTime(weekStart: Date, dayOffset: number, [hours, minutes]: [number, number]): Date {
  return new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + dayOffset, hours, minutes);
}

function toEvent(weekStart: Date, dayOffset: number, template: MockEventTemplate, id: string): CalendarEvent {
  return {
    id,
    title: template.title,
    start: atTime(weekStart, dayOffset, template.start),
    end: atTime(weekStart, dayOffset, template.end),
    color: template.color,
  };
}

// `weekStart` is Monday 00:00 of the current week. Returns 11 events: 5 today
// and one on each other day. No overlaps, all-day or cross-midnight events.
export function getMockCalendarEvents(weekStart: Date): CalendarEvent[] {
  const todayOffset = (new Date().getDay() + 6) % 7; // Monday = 0

  const weekEvents = WEEK_EVENTS.flatMap((template, dayOffset) =>
    dayOffset === todayOffset ? [] : [toEvent(weekStart, dayOffset, template, `week-${dayOffset}`)],
  );
  const todayEvents = TODAY_EVENTS.map((template, index) =>
    toEvent(weekStart, todayOffset, template, `today-${index}`),
  );

  return [...weekEvents, ...todayEvents];
}
