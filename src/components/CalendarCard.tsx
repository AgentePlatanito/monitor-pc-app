import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ArrowClockwise, CalendarBlank, CloudSlash, SignOut } from '@phosphor-icons/react';
import { CALENDAR_NOW_TICK_MS, HOUR_HEIGHT_PX, MIN_EVENT_HEIGHT_PX } from '../constants/calendar';
import { useGoogleCalendar, type GoogleCalendarState } from '../hooks/useGoogleCalendar';
import { eventsForDay, layoutDayEvents, type PositionedEvent } from '../services/calendarLayout';
import type { CalendarEvent, CalendarNotice, CalendarViewMode } from '../types/calendar';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAY_EVENT_INSET_PX = 10; // .event left / right
const DAY_EVENT_COLUMN_GAP_PX = 4;

const NOTICE_TEXT: Record<CalendarNotice, string> = {
  denied: "This Google account isn't allowed",
  scope: "Calendar permission wasn't granted",
  error: 'Sign-in failed',
  expired: 'Code expired',
};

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

// Overlapping events split the event area (between the 10px side insets)
// into equal columns, with a small gap between them
function columnStyle(column: number, columnCount: number): CSSProperties {
  if (columnCount <= 1) return {};
  return {
    left: `calc(${DAY_EVENT_INSET_PX}px + (100% - ${2 * DAY_EVENT_INSET_PX}px) * ${column / columnCount})`,
    width: `calc((100% - ${2 * DAY_EVENT_INSET_PX}px) / ${columnCount} - ${DAY_EVENT_COLUMN_GAP_PX}px)`,
    right: 'auto',
  };
}

function AllDayChip({ event }: { event: CalendarEvent }) {
  return (
    <div className={`allday-chip bg-${event.color}`} title={event.title}>
      {event.title}
    </div>
  );
}

interface DayViewProps {
  allDayEvents: CalendarEvent[]; // all-day events covering today
  events: PositionedEvent[]; // today's timed events, clipped and in columns
  now: Date;
}

// 24 hourly slots of 60px; events are absolutely positioned at 60px per hour,
// with a line at the current time. Scrolled to the hour before the current
// one only on mount, so the minute tick never moves the scroll. All-day
// events sit in a strip above, outside the scroll (not rendered when none).
function DayView({ allDayEvents, events, now }: DayViewProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = Math.max(0, (new Date().getHours() - 1) * HOUR_HEIGHT_PX);
    }
  }, []);

  const nowLineTop = (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT_PX;

  return (
    <>
      {allDayEvents.length > 0 && (
        <div className="cal-allday">
          {allDayEvents.map((event) => (
            <AllDayChip key={event.id} event={event} />
          ))}
        </div>
      )}
      <div className="cal-body view-day" ref={bodyRef}>
        <div className="day-timeline">
          {HOURS.map((hour) => (
            <div key={hour} className="time-slot">
              <div className="time-label">{pad(hour)}:00</div>
            </div>
          ))}

          {events.map(({ event, top, height, column, columnCount }) => {
            const style = { top, height: Math.max(height, MIN_EVENT_HEIGHT_PX), ...columnStyle(column, columnCount) };
            return (
              <div key={event.id} className={`event bg-${event.color}`} style={style}>
                <div className="event-title">{event.title}</div>
                <div className="event-time">
                  {formatHourMinute(event.start)} - {formatHourMinute(event.end)}
                </div>
              </div>
            );
          })}

          <div className="cal-now-line" style={{ top: nowLineTop }} aria-hidden="true" />
        </div>
      </div>
    </>
  );
}

interface WeekViewProps {
  events: CalendarEvent[];
  weekStart: Date;
  now: Date;
}

// Monday to Sunday of the current week: day header (today highlighted), a row
// of all-day chips (one per day covered, only when there are any) and one
// column per day with its events sorted by start time. An event that crosses
// midnight shows in every day it touches, from its clipped start.
function WeekView({ events, weekStart, now }: WeekViewProps) {
  const days = Array.from(
    { length: 7 },
    (_, offset) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + offset),
  );
  const allDayByDay = days.map((day) => eventsForDay(events, day).allDay);
  const hasAllDay = allDayByDay.some((dayEvents) => dayEvents.length > 0);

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
      {hasAllDay && (
        <div className="week-allday">
          {allDayByDay.map((dayEvents, index) => (
            <div key={index} className="week-allday-cell">
              {dayEvents.map((event) => (
                <AllDayChip key={event.id} event={event} />
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="week-grid">
        {days.map((day) => (
          <div key={day.getDate()} className="day-col">
            {layoutDayEvents(events, day).map(({ event, clippedStart }) => (
              <div key={event.id} className={`week-event bg-${event.color}`}>
                {formatHourMinute(clippedStart)} {event.title}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// Email, Offline badge, refresh and sign out, left of the Day/Week toggle
function AccountControls({ calendar }: { calendar: GoogleCalendarState }) {
  return (
    <div className="cal-account">
      {calendar.email && (
        <span className="cal-email" title={calendar.email}>
          {calendar.email}
        </span>
      )}
      {calendar.isOffline && (
        <div className="disconnected-badge cal-offline-badge">
          <CloudSlash />
          Offline
        </div>
      )}
      <button
        type="button"
        className={`cal-icon-btn${calendar.isRefreshing ? ' spinning' : ''}`}
        onClick={calendar.refresh}
        disabled={calendar.isRefreshing}
        aria-label="Refresh events"
        title="Refresh events"
      >
        <ArrowClockwise />
      </button>
      <button
        type="button"
        className="cal-icon-btn"
        onClick={calendar.signOut}
        aria-label="Sign out"
        title="Sign out"
      >
        <SignOut />
      </button>
    </div>
  );
}

function NoticeText({ notice }: { notice: CalendarNotice | null }) {
  return notice ? <p className="cal-state-notice">{NOTICE_TEXT[notice]}</p> : null;
}

// Body of every status except a loaded `ready`
function CalendarStateBody({ calendar }: { calendar: GoogleCalendarState }) {
  switch (calendar.status) {
    case 'loading':
      return <div className="cal-state">{calendar.loadError ? "Couldn't load events" : 'Loading…'}</div>;
    case 'not-configured':
      return (
        <div className="cal-state">
          <p>Google Calendar is not configured</p>
          <p className="cal-state-hint">Fill the GOOGLE_* variables in .env</p>
        </div>
      );
    case 'signed-out':
      return (
        <div className="cal-state">
          <NoticeText notice={calendar.notice} />
          <button type="button" className="cal-state-btn" onClick={calendar.signIn}>
            Sign in with Google
          </button>
        </div>
      );
    case 'device-pending':
      return (
        <div className="cal-state">
          <p>
            Go to{' '}
            <a href={calendar.deviceCode?.verificationUrl} target="_blank" rel="noreferrer">
              {calendar.deviceCode?.verificationUrl}
            </a>{' '}
            and enter
          </p>
          <div className="cal-device-code">{calendar.deviceCode?.userCode}</div>
          <button type="button" className="cal-state-btn" onClick={calendar.cancelDeviceFlow}>
            Cancel
          </button>
        </div>
      );
    case 'needs-connection':
      return (
        <div className="cal-state">
          <NoticeText notice={calendar.notice} />
          {calendar.canConnect ? (
            <button type="button" className="cal-state-btn" onClick={calendar.signIn}>
              Connect Google Calendar
            </button>
          ) : (
            <p className="cal-state-hint">Open the dashboard on the PC (localhost) to connect Google Calendar</p>
          )}
        </div>
      );
    case 'ready':
      return <div className="cal-state">Couldn't load events</div>;
  }
}

// `now`, refreshed every minute on the minute boundary
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const timeoutId = setTimeout(
      () => {
        setNow(new Date());
        intervalId = setInterval(() => setNow(new Date()), CALENDAR_NOW_TICK_MS);
      },
      CALENDAR_NOW_TICK_MS - (Date.now() % CALENDAR_NOW_TICK_MS),
    );
    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, []);

  return now;
}

// Events of the visible Google calendars (spec 13), read through the Vite
// server and shown only to signed-in browsers. `now` ticks every minute: on a
// new day the title, Week's "today" and Day's events follow, and on a new
// week the hook loads that week's events.
function CalendarCard() {
  const now = useNow();
  const [mode, setMode] = useState<CalendarViewMode>('day');

  const weekStart = useMemo(() => getWeekStart(now), [now]);
  const calendar = useGoogleCalendar(weekStart);
  const { events } = calendar;
  const todayEvents = useMemo(() => layoutDayEvents(events, now), [events, now]);
  const todayAllDayEvents = useMemo(() => eventsForDay(events, now).allDay, [events, now]);
  const showViews = calendar.status === 'ready' && !calendar.loadError;

  return (
    <div className="card module-calendar">
      <div className="calendar-container">
        <div className="cal-header">
          <div className="cal-title">
            <CalendarBlank />
            {now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          </div>
          {calendar.status === 'ready' && (
            <>
              <AccountControls calendar={calendar} />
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
            </>
          )}
        </div>

        {!showViews ? (
          <CalendarStateBody calendar={calendar} />
        ) : mode === 'day' ? (
          <DayView allDayEvents={todayAllDayEvents} events={todayEvents} now={now} />
        ) : (
          <WeekView events={events} weekStart={weekStart} now={now} />
        )}
      </div>
    </div>
  );
}

export default CalendarCard;
