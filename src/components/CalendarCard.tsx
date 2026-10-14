import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarBlank } from '@phosphor-icons/react';
import { getMockCalendarEvents } from '../services/calendarMock';
import type { CalendarEvent, CalendarViewMode } from '../types/calendar';

const HOUR_HEIGHT_PX = 60;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatHourMinute(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Monday 00:00 of the week containing `date`
function getWeekStart(date: Date): Date {
  const mondayOffset = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - mondayOffset);
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

interface DayViewProps {
  events: CalendarEvent[]; // today's events only
  now: Date;
}

// 24 hourly slots of 60px; events are absolutely positioned at 60px per hour.
// Opens scrolled to the hour before the current one.
function DayView({ events, now }: DayViewProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = Math.max(0, (now.getHours() - 1) * HOUR_HEIGHT_PX);
    }
  }, [now]);

  return (
    <div className="cal-body view-day" ref={bodyRef}>
      <div className="day-timeline">
        {HOURS.map((hour) => (
          <div key={hour} className="time-slot">
            <div className="time-label">{pad(hour)}:00</div>
          </div>
        ))}

        {events.map((event) => {
          const top = (event.start.getHours() + event.start.getMinutes() / 60) * HOUR_HEIGHT_PX;
          const height = ((event.end.getTime() - event.start.getTime()) / 3_600_000) * HOUR_HEIGHT_PX;
          return (
            <div key={event.id} className={`event bg-${event.color}`} style={{ top, height }}>
              <div className="event-title">{event.title}</div>
              <div className="event-time">
                {formatHourMinute(event.start)} - {formatHourMinute(event.end)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface WeekViewProps {
  events: CalendarEvent[];
  weekStart: Date;
  now: Date;
}

// Monday to Sunday of the current week: day header (today highlighted) and
// one column per day with its events sorted by start time
function WeekView({ events, weekStart, now }: WeekViewProps) {
  const days = Array.from(
    { length: 7 },
    (_, offset) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + offset),
  );

  return (
    <div className="cal-body view-week">
      <div className="week-header">
        {days.map((day) => (
          <div key={day.getDate()} className="day-col-header">
            <span className="day-name">{day.toLocaleDateString('en-US', { weekday: 'short' })}</span>
            <span className={`day-number${isSameDay(day, now) ? ' today' : ''}`}>{day.getDate()}</span>
          </div>
        ))}
      </div>
      <div className="week-grid">
        {days.map((day) => (
          <div key={day.getDate()} className="day-col">
            {events
              .filter((event) => isSameDay(event.start, day))
              .sort((a, b) => a.start.getTime() - b.start.getTime())
              .map((event) => (
                <div key={event.id} className={`week-event bg-${event.color}`}>
                  {formatHourMinute(event.start)} {event.title}
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Layout only: events come from the mock until the Google Calendar
// integration. Dates are computed on mount (the card remounts on every mode
// change), so the title and "today" only roll over at midnight on remount.
function CalendarCard() {
  const [now] = useState(() => new Date());
  const [mode, setMode] = useState<CalendarViewMode>('day');

  const weekStart = useMemo(() => getWeekStart(now), [now]);
  const events = useMemo(() => getMockCalendarEvents(weekStart), [weekStart]);
  const todayEvents = useMemo(() => events.filter((event) => isSameDay(event.start, now)), [events, now]);

  return (
    <div className="card module-calendar">
      <div className="calendar-container">
        <div className="cal-header">
          <div className="cal-title">
            <CalendarBlank />
            {now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          <div className="cal-toggle" role="group" aria-label="Calendar view">
            <button
              type="button"
              className={mode === 'day' ? 'active' : undefined}
              onClick={() => setMode('day')}
              aria-pressed={mode === 'day'}
            >
              Day
            </button>
            <button
              type="button"
              className={mode === 'week' ? 'active' : undefined}
              onClick={() => setMode('week')}
              aria-pressed={mode === 'week'}
            >
              Week
            </button>
          </div>
        </div>

        {mode === 'day' ? (
          <DayView events={todayEvents} now={now} />
        ) : (
          <WeekView events={events} weekStart={weekStart} now={now} />
        )}
      </div>
    </div>
  );
}

export default CalendarCard;
