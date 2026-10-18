import type { CalendarEvent } from '../types/calendar';

// Pure local-time date helpers and en-US formatters of the calendar card
// (spec 14). Days are local midnights; ranges use an en dash with spaces.

const LOCALE = 'en-US';

export function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatHourMinute(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local 00:00 of `date`. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Local 00:00 of `date` moved by `days` calendar days (DST-safe). */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Monday 00:00 of the week containing `date`. */
export function getWeekStart(date: Date): Date {
  const mondayOffset = (date.getDay() + 6) % 7;
  return addDays(date, -mondayOffset);
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function shortMonth(date: Date): string {
  return date.toLocaleDateString(LOCALE, { month: 'short' });
}

// "Thu, Oct 16"
function shortDay(date: Date): string {
  return date.toLocaleDateString(LOCALE, { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * "Oct 13 – 19", "Sep 29 – Oct 5" or "Dec 29, 2025 – Jan 4, 2026" (`last` is
 * inclusive). With `withYear`, a range within one year ends in ", 2026".
 */
function formatDateRange(first: Date, last: Date, withYear: boolean): string {
  if (first.getFullYear() !== last.getFullYear()) {
    return `${shortMonth(first)} ${first.getDate()}, ${first.getFullYear()} – ${shortMonth(last)} ${last.getDate()}, ${last.getFullYear()}`;
  }
  const year = withYear ? `, ${last.getFullYear()}` : '';
  if (first.getMonth() === last.getMonth()) {
    return `${shortMonth(first)} ${first.getDate()} – ${last.getDate()}${year}`;
  }
  return `${shortMonth(first)} ${first.getDate()} – ${shortMonth(last)} ${last.getDate()}${year}`;
}

/**
 * Day view title: "Thursday, October 16" ("Thu, Oct 16" when `short`), with
 * ", 2027" when the year is not the current one.
 */
export function formatDayTitle(day: Date, now: Date, short: boolean): string {
  return day.toLocaleDateString(LOCALE, {
    weekday: short ? 'short' : 'long',
    month: short ? 'short' : 'long',
    day: 'numeric',
    year: day.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

/** Week view title: "Oct 13 – 19, 2026", "Sep 29 – Oct 5, 2026", "Dec 29, 2025 – Jan 4, 2026". */
export function formatWeekRange(weekStart: Date): string {
  return formatDateRange(weekStart, addDays(weekStart, 6), true);
}

/**
 * Popover schedule line.
 * Timed: "Thu, Oct 16 · 10:00 – 11:00", or "Thu, Oct 16 22:00 – Fri, Oct 17 02:00"
 * when it crosses a day (an end at exactly the next midnight still counts as
 * the same day). All day: "Thu, Oct 16 · All day" or "Oct 16 – 18 · All day",
 * with the end inclusive.
 */
export function formatEventRange(event: CalendarEvent): string {
  if (event.allDay) {
    const lastDay = addDays(event.end, -1);
    if (lastDay <= event.start) return `${shortDay(event.start)} · All day`;
    return `${formatDateRange(event.start, lastDay, false)} · All day`;
  }
  const lastInstant = new Date(Math.max(event.start.getTime(), event.end.getTime() - 1));
  if (isSameDay(event.start, lastInstant)) {
    return `${shortDay(event.start)} · ${formatHourMinute(event.start)} – ${formatHourMinute(event.end)}`;
  }
  return `${shortDay(event.start)} ${formatHourMinute(event.start)} – ${shortDay(event.end)} ${formatHourMinute(event.end)}`;
}
