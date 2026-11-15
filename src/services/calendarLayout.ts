import { DAY_DEFAULT_SCROLL_HOUR, HOUR_HEIGHT_PX } from '../constants/calendar';
import type { CalendarEvent } from '../types/calendar';

// Pure layout helpers for CalendarCard (spec 13): per-day clipping of events
// that cross midnight and side-by-side columns for overlapping events.

export interface PositionedEvent {
  event: CalendarEvent;
  top: number; // px
  height: number; // px, without the visual minimum
  column: number;
  columnCount: number;
  clippedStart: Date;
}

const MS_PER_HOUR = 3_600_000;

function dayBounds(day: Date): [start: Date, end: Date] {
  return [
    new Date(day.getFullYear(), day.getMonth(), day.getDate()),
    new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1),
  ];
}

// [start, end) touches [dayStart, dayEnd). A zero-length event counts on the
// day its instant falls in.
function touchesDay(event: CalendarEvent, dayStart: Date, dayEnd: Date): boolean {
  if (event.start.getTime() === event.end.getTime()) return event.start >= dayStart && event.start < dayEnd;
  return event.start < dayEnd && event.end > dayStart;
}

/** All-day and timed events that cover `day` (local), each in Google's order. */
export function eventsForDay(
  events: CalendarEvent[],
  day: Date,
): { allDay: CalendarEvent[]; timed: CalendarEvent[] } {
  const [dayStart, dayEnd] = dayBounds(day);
  const onDay = events.filter((event) => touchesDay(event, dayStart, dayEnd));
  return {
    allDay: onDay.filter((event) => event.allDay),
    timed: onDay.filter((event) => !event.allDay),
  };
}

interface ClippedEvent {
  event: CalendarEvent;
  start: Date;
  end: Date;
}

/**
 * Timed events of `day`, clipped to [day 00:00, next day 00:00) and laid out
 * in columns: overlapping events form a (transitive) group and each one takes
 * the first free column, by start time and, on equal starts, longest first.
 * Sorted by clipped start.
 */
export function layoutDayEvents(events: CalendarEvent[], day: Date): PositionedEvent[] {
  const [dayStart, dayEnd] = dayBounds(day);
  const clipped: ClippedEvent[] = eventsForDay(events, day)
    .timed.map((event) => ({
      event,
      start: event.start < dayStart ? dayStart : event.start,
      end: event.end > dayEnd ? dayEnd : event.end,
    }))
    .sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());

  const positioned: PositionedEvent[] = [];
  let group: { item: ClippedEvent; column: number }[] = [];
  let columnEnds: number[] = []; // end time of the last event in each column
  let groupEnd = -Infinity;

  const flushGroup = () => {
    for (const { item, column } of group) {
      positioned.push({
        event: item.event,
        top: (item.start.getHours() + item.start.getMinutes() / 60) * HOUR_HEIGHT_PX,
        height: ((item.end.getTime() - item.start.getTime()) / MS_PER_HOUR) * HOUR_HEIGHT_PX,
        column,
        columnCount: columnEnds.length,
        clippedStart: item.start,
      });
    }
    group = [];
    columnEnds = [];
    groupEnd = -Infinity;
  };

  for (const item of clipped) {
    const start = item.start.getTime();
    const end = item.end.getTime();
    if (start >= groupEnd) flushGroup();

    let column = columnEnds.findIndex((columnEnd) => columnEnd <= start);
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(end);
    } else {
      columnEnds[column] = end;
    }
    group.push({ item, column });
    groupEnd = Math.max(groupEnd, end);
  }
  flushGroup();

  return positioned;
}

// Scroll position of Day / Week (and their loading skeletons) on mount and on
// date change: the hour before the current one when today is shown,
// DAY_DEFAULT_SCROLL_HOUR otherwise
export function initialScrollTop(showsToday: boolean, now: Date = new Date()): number {
  const hour = showsToday ? now.getHours() - 1 : DAY_DEFAULT_SCROLL_HOUR;
  return Math.max(0, hour * HOUR_HEIGHT_PX);
}
