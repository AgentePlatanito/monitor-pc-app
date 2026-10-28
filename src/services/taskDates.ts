import { pad } from './calendarDates';

// Pure helpers for task due dates (spec 15). A due date is a 'YYYY-MM-DD'
// key compared as a string and only turned into a local-midnight Date to
// format it: never `new Date('YYYY-MM-DD')`, which reads it as UTC.

const LOCALE = 'en-US';

function keyToLocalDate(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function dateToKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DD' of `now` in local time. */
export function todayKey(now: Date): string {
  return dateToKey(now);
}

/** `key` moved by `days` calendar days. */
export function addDaysKey(key: string, days: number): string {
  const date = keyToLocalDate(key);
  return dateToKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

/** 'Today', 'Tomorrow', 'Mon, Nov 3', or 'Mon, Nov 3, 2027' outside the current year. */
export function dueLabel(due: string, now: Date): string {
  const today = todayKey(now);
  if (due === today) return 'Today';
  if (due === addDaysKey(today, 1)) return 'Tomorrow';
  return dueDateLabel(due, now);
}

/** Always the date: 'Mon, Nov 3', or 'Mon, Nov 3, 2027' outside the current year. */
export function dueDateLabel(due: string, now: Date): string {
  const date = keyToLocalDate(due);
  return date.toLocaleDateString(LOCALE, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

export function dueState(due: string, now: Date): 'overdue' | 'today' | 'future' {
  const today = todayKey(now);
  if (due < today) return 'overdue';
  return due === today ? 'today' : 'future';
}

export type DueGroup = 'today' | 'tomorrow' | 'later';

export const DUE_GROUP_LABELS: Record<DueGroup, string> = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  later: 'Later',
};

/** Section of a pending task: overdue counts as Today, undated as Later. */
export function dueGroup(due: string | null, now: Date): DueGroup {
  if (due === null) return 'later';
  const today = todayKey(now);
  if (due <= today) return 'today';
  return due === addDaysKey(today, 1) ? 'tomorrow' : 'later';
}
