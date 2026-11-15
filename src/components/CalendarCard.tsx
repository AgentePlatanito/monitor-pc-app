import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from 'react';
import CalendarEventPopover from './CalendarEventPopover';
import {
  ArrowClockwise,
  CalendarBlank,
  CalendarCheck,
  CaretLeft,
  CaretRight,
  CloudSlash,
  Lock,
  SignOut,
} from '@phosphor-icons/react';
import {
  CALENDAR_IDLE_RETURN_MS,
  CALENDAR_NOW_TICK_MS,
  HOUR_HEIGHT_PX,
  MIN_EVENT_HEIGHT_PX,
} from '../constants/calendar';
import { useGoogleCalendar, type GoogleCalendarState } from '../hooks/useGoogleCalendar';
import {
  addDays,
  formatDayTitle,
  formatHourMinute,
  formatWeekRange,
  getWeekStart,
  isSameDay,
  pad,
  startOfDay,
} from '../services/calendarDates';
import { eventsForDay, initialScrollTop, layoutDayEvents, type PositionedEvent } from '../services/calendarLayout';
import { CalendarDaySkeleton, CalendarHeaderSkeleton, CalendarWeekSkeleton } from './LoadingSkeletons';
import type { CalendarEvent, CalendarNotice, CalendarViewMode } from '../types/calendar';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAY_EVENT_INSET_PX = 10; // .event left / right
const WEEK_EVENT_INSET_PX = 3; // .week-event left / right
const EVENT_COLUMN_GAP_PX = 4;
const WEEK_SHORT_EVENT_PX = 36; // shorter Week events show time + title on one line

const NOTICE_TEXT: Record<CalendarNotice, string> = {
  denied: "This Google account isn't allowed",
  scope: "Calendar permission wasn't granted",
  error: 'Sign-in failed',
};

// Overlapping events split the event area (between the side insets) into
// equal columns, with a small gap between them
function columnStyle(column: number, columnCount: number, inset: number): CSSProperties {
  if (columnCount <= 1) return {};
  return {
    left: `calc(${inset}px + (100% - ${2 * inset}px) * ${column / columnCount})`,
    width: `calc((100% - ${2 * inset}px) / ${columnCount} - ${EVENT_COLUMN_GAP_PX}px)`,
    right: 'auto',
  };
}

function nowLineTop(now: Date): number {
  return (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT_PX;
}

// Past: a timed event with end <= now, or an all-day one that ended by today's
// 00:00 (`.is-past`, dimmed). Now: a timed event with start <= now < end
// (`.is-now`, glow in the event's border color, set as --event-glow). All-day
// events are never "now". Recomputed on every minute tick.
function timeStateProps(event: CalendarEvent, now: Date): { className: string; style?: CSSProperties } {
  if (event.allDay) return { className: event.end <= startOfDay(now) ? ' is-past' : '' };
  if (event.end <= now) return { className: ' is-past' };
  if (event.start <= now) {
    return { className: ' is-now', style: { '--event-glow': `var(--cal-${event.color}-border)` } as CSSProperties };
  }
  return { className: '' };
}

// Opens the detail popover of `event`, anchored to the clicked element
type OpenEventHandler = (event: CalendarEvent, anchor: HTMLElement) => void;

// Events and chips are buttons: click, Enter or Space opens the popover
function eventButtonProps(event: CalendarEvent, openEventId: string | null, onOpenEvent: OpenEventHandler) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': openEventId === event.id,
    onClick: (mouseEvent: ReactMouseEvent<HTMLElement>) => onOpenEvent(event, mouseEvent.currentTarget),
    onKeyDown: (keyEvent: ReactKeyboardEvent<HTMLElement>) => {
      if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
        keyEvent.preventDefault();
        onOpenEvent(event, keyEvent.currentTarget);
      }
    },
  };
}

interface EventPopoverProps {
  openEventId: string | null;
  onOpenEvent: OpenEventHandler;
}

function AllDayChip({ event, now, openEventId, onOpenEvent }: { event: CalendarEvent; now: Date } & EventPopoverProps) {
  const timeState = timeStateProps(event, now);
  return (
    <div
      className={`allday-chip bg-${event.color}${timeState.className}`}
      title={event.title}
      {...eventButtonProps(event, openEventId, onOpenEvent)}
    >
      {event.title}
    </div>
  );
}

interface DayViewProps extends EventPopoverProps {
  allDayEvents: CalendarEvent[]; // all-day events covering the shown day
  events: PositionedEvent[]; // the shown day's timed events, clipped and in columns
  dayMs: number; // getTime() of the shown day's 00:00
  isToday: boolean;
  now: Date;
}

// 24 hourly slots of 60px; events are absolutely positioned at 60px per hour,
// with a line at the current time when the shown day is today. Scrolled on
// mount and whenever the shown day changes (today: the hour before the
// current one; another day: DAY_DEFAULT_SCROLL_HOUR), so the minute tick
// never moves the scroll. All-day events sit in a strip above, outside the
// scroll (not rendered when none).
function DayView({ allDayEvents, events, dayMs, isToday, now, openEventId, onOpenEvent }: DayViewProps) {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = initialScrollTop(isToday);
  }, [dayMs, isToday]);

  return (
    <>
      {allDayEvents.length > 0 && (
        <div className="cal-allday">
          {allDayEvents.map((event) => (
            <AllDayChip key={event.id} event={event} now={now} openEventId={openEventId} onOpenEvent={onOpenEvent} />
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
            const timeState = timeStateProps(event, now);
            const style = {
              top,
              height: Math.max(height, MIN_EVENT_HEIGHT_PX),
              ...columnStyle(column, columnCount, DAY_EVENT_INSET_PX),
              ...timeState.style,
            };
            return (
              <div
                key={event.id}
                className={`event bg-${event.color}${timeState.className}`}
                style={style}
                {...eventButtonProps(event, openEventId, onOpenEvent)}
              >
                <div className="event-title">{event.title}</div>
                <div className="event-time">
                  {formatHourMinute(event.start)} - {formatHourMinute(event.end)}
                </div>
              </div>
            );
          })}

          {isToday && <div className="cal-now-line" style={{ top: nowLineTop(now) }} aria-hidden="true" />}
        </div>
      </div>
    </>
  );
}

interface WeekViewProps extends EventPopoverProps {
  events: CalendarEvent[];
  weekStart: Date;
  now: Date;
  onSelectDay: (day: Date) => void; // a day header was clicked
}

// Monday to Sunday of the shown week: day header (today highlighted; click
// opens that day in Day), a row of all-day chips (one per day covered, only
// when there are any) and a 24-hour timeline shared by the 7 day columns,
// with the hour labels in a gutter on the left. Events are absolutely
// positioned at 60px per hour like in Day (overlapping ones in columns); an
// event that crosses midnight shows in every day it touches, clipped. The
// current-time line runs across today's column. Scrolled like Day on mount and
// whenever the shown week changes.
function WeekView({ events, weekStart, now, onSelectDay, openEventId, onOpenEvent }: WeekViewProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: 7 }, (_, offset) => addDays(weekStart, offset));
  const allDayByDay = days.map((day) => eventsForDay(events, day).allDay);
  const hasAllDay = allDayByDay.some((dayEvents) => dayEvents.length > 0);
  const weekStartMs = weekStart.getTime();
  const showsToday = days.some((day) => isSameDay(day, now));

  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollTop = initialScrollTop(showsToday);
  }, [weekStartMs, showsToday]);

  return (
    <div className="cal-body view-week">
      <div className="week-header">
        {days.map((day) => (
          <div
            key={day.getDate()}
            className="day-col-header"
            role="button"
            tabIndex={0}
            aria-label={`Open ${day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`}
            onClick={() => onSelectDay(day)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelectDay(day);
              }
            }}
          >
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
                <AllDayChip
                  key={event.id}
                  event={event}
                  now={now}
                  openEventId={openEventId}
                  onOpenEvent={onOpenEvent}
                />
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="week-grid" ref={gridRef}>
        <div className="week-timeline">
          {HOURS.map((hour) => (
            <div key={hour} className="week-time-label" style={{ top: hour * HOUR_HEIGHT_PX }}>
              {pad(hour)}:00
            </div>
          ))}
          {days.map((day) => (
            <div key={day.getDate()} className="day-col">
              {layoutDayEvents(events, day).map(({ event, top, height, column, columnCount, clippedStart }) => {
                const timeState = timeStateProps(event, now);
                const shownHeight = Math.max(height, MIN_EVENT_HEIGHT_PX);
                const style = {
                  top,
                  height: shownHeight,
                  ...columnStyle(column, columnCount, WEEK_EVENT_INSET_PX),
                  ...timeState.style,
                };
                const isShort = shownHeight < WEEK_SHORT_EVENT_PX;
                return (
                  <div
                    key={event.id}
                    className={`week-event bg-${event.color}${isShort ? ' is-short' : ''}${timeState.className}`}
                    style={style}
                    title={`${formatHourMinute(clippedStart)} ${event.title}`}
                    {...eventButtonProps(event, openEventId, onOpenEvent)}
                  >
                    <span className="week-event-time">{formatHourMinute(clippedStart)}</span> {event.title}
                  </div>
                );
              })}
              {isSameDay(day, now) && (
                <div className="cal-now-line" style={{ top: nowLineTop(now) }} aria-hidden="true" />
              )}
            </div>
          ))}
        </div>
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

interface CalendarTitleProps {
  mode: CalendarViewMode;
  viewDate: Date;
  weekStart: Date;
  isToday: boolean;
  now: Date;
}

// The shown date: the full day in Day (short below 1600px, via CSS) with a
// Today badge on today, the Monday–Sunday range in Week
function CalendarTitle({ mode, viewDate, weekStart, isToday, now }: CalendarTitleProps) {
  return (
    <div className="cal-title">
      <CalendarBlank />
      {mode === 'day' ? (
        <>
          <span className="cal-title-long">{formatDayTitle(viewDate, now, false)}</span>
          <span className="cal-title-short">{formatDayTitle(viewDate, now, true)}</span>
          {isToday && <span className="cal-today-badge">Today</span>}
        </>
      ) : (
        <span>{formatWeekRange(weekStart)}</span>
      )}
    </div>
  );
}

interface CalendarNavProps {
  isToday: boolean;
  onPrevious: () => void;
  onToday: () => void;
  onNext: () => void;
}

// ‹ Today ›, between the account controls and the Day/Week toggle
function CalendarNav({ isToday, onPrevious, onToday, onNext }: CalendarNavProps) {
  return (
    <div className="cal-nav" role="group" aria-label="Calendar navigation">
      <button type="button" className="cal-icon-btn" onClick={onPrevious} aria-label="Previous" title="Previous">
        <CaretLeft />
      </button>
      <button
        type="button"
        className="cal-nav-today"
        onClick={onToday}
        disabled={isToday}
        aria-label="Today"
        title="Today"
      >
        <span className="cal-nav-today-label">Today</span>
        <CalendarCheck className="cal-nav-today-icon" />
      </button>
      <button type="button" className="cal-icon-btn" onClick={onNext} aria-label="Next" title="Next">
        <CaretRight />
      </button>
    </div>
  );
}

function NoticeText({ notice }: { notice: CalendarNotice | null }) {
  return notice ? <p className="cal-state-notice">{NOTICE_TEXT[notice]}</p> : null;
}

// Body of every status except a loaded `ready`. The first load is always in
// Day (the mode starts there), so its skeleton is Day's.
function CalendarStateBody({ calendar, isToday, now }: { calendar: GoogleCalendarState; isToday: boolean; now: Date }) {
  switch (calendar.status) {
    case 'loading':
      return calendar.loadError ? (
        <div className="cal-state">Couldn't load events</div>
      ) : (
        <CalendarDaySkeleton isToday={isToday} now={now} />
      );
    case 'not-configured':
      return (
        <div className="cal-state">
          <p>Google Calendar is not configured</p>
          <p className="cal-state-hint">Fill the GOOGLE_* variables in .env</p>
        </div>
      );
    case 'local-only': {
      const { port } = window.location;
      return (
        <div className="cal-state">
          <Lock className="cal-state-icon" />
          <p>Google Calendar is only available on the PC</p>
          <p className="cal-state-hint">Open http://localhost{port ? `:${port}` : ''} on the PC to see your events</p>
        </div>
      );
    }
    case 'signed-out':
      return (
        <div className="cal-state">
          <NoticeText notice={calendar.notice} />
          <button type="button" className="cal-state-btn" onClick={calendar.signIn}>
            Sign in with Google
          </button>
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

const IDLE_RESET_EVENTS = ['pointerdown', 'keydown', 'wheel'] as const;

// While `active`, calls `onIdle` after CALENDAR_IDLE_RETURN_MS without a
// pointerdown / keydown / wheel inside `ref` (each one restarts the count).
// Listens in the capture phase so nothing inside can swallow the reset.
function useIdleReturn(ref: RefObject<HTMLElement | null>, active: boolean, onIdle: () => void) {
  const onIdleRef = useRef(onIdle);
  useEffect(() => {
    onIdleRef.current = onIdle;
  });

  useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;
    let timeoutId = setTimeout(() => onIdleRef.current(), CALENDAR_IDLE_RETURN_MS);
    const restart = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => onIdleRef.current(), CALENDAR_IDLE_RETURN_MS);
    };
    for (const type of IDLE_RESET_EVENTS) element.addEventListener(type, restart, { capture: true, passive: true });
    return () => {
      clearTimeout(timeoutId);
      for (const type of IDLE_RESET_EVENTS) element.removeEventListener(type, restart, { capture: true });
    };
  }, [ref, active]);
}

// Events of the visible Google calendars (spec 13), read through the Vite
// server and shown only on localhost (other origins get a message). Any day
// (Day) or week (Week) can be shown (spec 14). `now` ticks every minute:
// while the card follows today (selectedDay null) a new day moves the view
// by itself, and on a new week the hook loads that week's events. Parked on
// another date, 5 minutes without touching the card bring it back to today
// in the same mode.
function CalendarCard() {
  const now = useNow();
  const [mode, setMode] = useState<CalendarViewMode>('day');
  // null = follows today (moves by itself at midnight). Date = a fixed day (00:00 local)
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  // Detail popover: the open event and the element it is anchored to
  const [popover, setPopover] = useState<{ eventId: string; anchor: HTMLElement } | null>(null);
  const openEventId = popover?.eventId ?? null;
  const cardRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useIdleReturn(cardRef, selectedDay !== null, () => {
    setSelectedDay(null);
    setPopover(null);
  });

  const viewDate = selectedDay ?? startOfDay(now);
  const viewDateMs = viewDate.getTime();
  // Also true for a fixed day that midnight turned into today
  const isToday = isSameDay(viewDate, now);
  const weekStartMs = getWeekStart(viewDate).getTime();
  const weekStart = useMemo(() => new Date(weekStartMs), [weekStartMs]);

  const calendar = useGoogleCalendar(weekStart);
  const { events } = calendar;
  const dayEvents = useMemo(() => layoutDayEvents(events, new Date(viewDateMs)), [events, viewDateMs]);
  const dayAllDayEvents = useMemo(() => eventsForDay(events, new Date(viewDateMs)).allDay, [events, viewDateMs]);
  const showViews = calendar.status === 'ready' && !calendar.loadError;
  const showEvents = showViews && !calendar.isWeekLoading;

  // The open event no longer exists after a reload (or sign out): close it
  const popoverEvent = popover ? events.find((event) => event.id === popover.eventId) : undefined;
  if (popover && !popoverEvent) setPopover(null);

  // A day equal to today normalizes to null, so the view follows today again.
  // Every navigation closes the popover.
  const showDay = (day: Date | null) => {
    setSelectedDay(day === null || isSameDay(day, now) ? null : startOfDay(day));
    setPopover(null);
  };
  const changeMode = (nextMode: CalendarViewMode) => {
    setMode(nextMode);
    setPopover(null);
  };
  // Day moves 1 day, Week 7 (so Day keeps the weekday when coming back)
  const step = mode === 'day' ? 1 : 7;

  // Clicking the open event again closes it; another one replaces it
  const openEvent: OpenEventHandler = (event, anchor) =>
    setPopover((current) =>
      current?.eventId === event.id && current.anchor === anchor ? null : { eventId: event.id, anchor },
    );
  const closePopover = (returnFocus: boolean) => {
    if (returnFocus && popover?.anchor.isConnected) popover.anchor.focus();
    setPopover(null);
  };

  return (
    <div className="card module-calendar" ref={cardRef}>
      <div className="calendar-container" ref={containerRef}>
        <div className="cal-header">
          <CalendarTitle mode={mode} viewDate={viewDate} weekStart={weekStart} isToday={isToday} now={now} />
          {calendar.status === 'ready' && (
            <>
              <AccountControls calendar={calendar} />
              <CalendarNav
                isToday={isToday}
                onPrevious={() => showDay(addDays(viewDate, -step))}
                onToday={() => showDay(null)}
                onNext={() => showDay(addDays(viewDate, step))}
              />
              <div className="cal-toggle" role="group" aria-label="Calendar view">
                <button
                  type="button"
                  className={mode === 'day' ? 'active' : undefined}
                  onClick={() => changeMode('day')}
                  aria-pressed={mode === 'day'}
                >
                  Day
                </button>
                <button
                  type="button"
                  className={mode === 'week' ? 'active' : undefined}
                  onClick={() => changeMode('week')}
                  aria-pressed={mode === 'week'}
                >
                  Week
                </button>
              </div>
            </>
          )}
          {calendar.status === 'loading' && !calendar.loadError && <CalendarHeaderSkeleton />}
        </div>

        {!showViews ? (
          <CalendarStateBody calendar={calendar} isToday={isToday} now={now} />
        ) : !showEvents ? (
          mode === 'day' ? (
            <CalendarDaySkeleton key={viewDateMs} isToday={isToday} now={now} />
          ) : (
            <CalendarWeekSkeleton key={weekStartMs} weekStart={weekStart} now={now} />
          )
        ) : mode === 'day' ? (
          <DayView
            allDayEvents={dayAllDayEvents}
            events={dayEvents}
            dayMs={viewDateMs}
            isToday={isToday}
            now={now}
            openEventId={openEventId}
            onOpenEvent={openEvent}
          />
        ) : (
          <WeekView
            events={events}
            weekStart={weekStart}
            now={now}
            onSelectDay={(day) => {
              showDay(day);
              setMode('day');
            }}
            openEventId={openEventId}
            onOpenEvent={openEvent}
          />
        )}

        {showEvents && popover && popoverEvent && (
          <CalendarEventPopover
            key={`${popover.eventId}|${mode}`}
            event={popoverEvent}
            anchor={popover.anchor}
            containerRef={containerRef}
            onClose={closePopover}
          />
        )}
      </div>
    </div>
  );
}

export default CalendarCard;
