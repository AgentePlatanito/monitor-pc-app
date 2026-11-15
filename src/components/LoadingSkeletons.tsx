import { useEffect, useRef, type CSSProperties } from 'react'
import { HOUR_HEIGHT_PX } from '../constants/calendar'
import { addDays, isSameDay, pad } from '../services/calendarDates'
import { initialScrollTop } from '../services/calendarLayout'

interface SkeletonBlockProps {
  className?: string
  style?: CSSProperties
}

/** One shimmering placeholder block. Decorative: hidden from screen readers. */
export function SkeletonBlock({ className, style }: SkeletonBlockProps) {
  return (
    <div
      className={className ? `skeleton-block ${className}` : 'skeleton-block'}
      style={style}
      aria-hidden="true"
    />
  )
}

/** Text announced by screen readers while a skeleton is shown. */
function LoadingLabel({ text }: { text: string }) {
  return (
    <span className="visually-hidden" role="status">
      {text}
    </span>
  )
}

/** Round placeholders shaped like `.cal-icon-btn` (32px), never focusable. */
function IconButtonPlaceholders({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <SkeletonBlock key={index} className="skeleton-icon-btn" />
  ))
}

// --- Tasks ---

const TASK_COLUMN_COUNT = 3
const TASK_ROWS_PER_COLUMN = 4
// Fixed widths (%) of the title bar per row; each column starts at a different
// offset so the three look different. Every other row (1 and 3) also gets a
// short notes bar.
const TASK_TITLE_WIDTHS = [78, 62, 86, 54, 70, 82]
const TASK_NOTES_WIDTHS = [40, 34, 46]
const TASK_COLUMN_TITLE_WIDTHS = [38, 52, 46]

/** Right side of the Tasks header while loading: refresh + sign out. */
export function TasksHeaderSkeleton() {
  return (
    <div className="cal-account">
      <IconButtonPlaceholders count={2} />
    </div>
  )
}

// --- Calendar ---

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
// Events as (hours after the first visible hour, duration in hours), so they
// always fall inside the initial scroll; the first visible hour is clamped so
// the last one still ends before midnight.
const DAY_SKELETON_EVENTS = [
  { offset: 1, duration: 1 },
  { offset: 2.5, duration: 1.5 },
  { offset: 4.5, duration: 0.75 },
]
const WEEK_SKELETON_EVENTS = [
  { day: 0, offset: 1, duration: 1 },
  { day: 1, offset: 2.5, duration: 1.5 },
  { day: 2, offset: 0.5, duration: 0.75 },
  { day: 3, offset: 3, duration: 1 },
  { day: 4, offset: 1.5, duration: 2 },
  { day: 6, offset: 2, duration: 1 },
]
const SKELETON_EVENTS_SPAN_HOURS = 5.25

/** Top (px) of the first skeleton event hour: the initial scroll, clamped. */
function skeletonEventsBase(scrollTop: number): number {
  return Math.min(scrollTop, (24 - SKELETON_EVENTS_SPAN_HOURS) * HOUR_HEIGHT_PX)
}

/** Right side of the Calendar header on the first load: refresh + sign out,
 *  the ‹ Today › pill and the Day/Week pill. */
export function CalendarHeaderSkeleton() {
  return (
    <>
      <div className="cal-account">
        <IconButtonPlaceholders count={2} />
      </div>
      <SkeletonBlock className="skeleton-cal-nav" />
      <SkeletonBlock className="skeleton-cal-toggle" />
    </>
  )
}

/** Day view while loading: all-day strip with one chip, the 24 hourly rows
 *  with their real labels, scrolled like DayView, and 3 event blocks. */
export function CalendarDaySkeleton({ isToday, now }: { isToday: boolean; now: Date }) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const scrollTop = initialScrollTop(isToday, now)
  const base = skeletonEventsBase(scrollTop)

  // Only on mount (the parent remounts it per day), like DayView's scroll
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = scrollTop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="skeleton-calendar" aria-busy="true">
      <LoadingLabel text="Loading events…" />
      <div className="cal-allday" aria-hidden="true">
        <SkeletonBlock className="skeleton-allday-chip" />
      </div>
      <div className="cal-body view-day" ref={bodyRef} aria-hidden="true">
        <div className="day-timeline">
          {HOURS.map((hour) => (
            <div key={hour} className="time-slot">
              <div className="time-label">{pad(hour)}:00</div>
            </div>
          ))}
          {DAY_SKELETON_EVENTS.map(({ offset, duration }, index) => (
            <SkeletonBlock
              key={index}
              className="skeleton-day-event"
              style={{ top: base + offset * HOUR_HEIGHT_PX, height: duration * HOUR_HEIGHT_PX }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Week view while loading: the real Monday–Sunday header, an empty all-day
 *  row, the hour gutter and event blocks spread over several days. */
export function CalendarWeekSkeleton({ weekStart, now }: { weekStart: Date; now: Date }) {
  const gridRef = useRef<HTMLDivElement>(null)
  const days = Array.from({ length: 7 }, (_, offset) => addDays(weekStart, offset))
  const scrollTop = initialScrollTop(
    days.some((day) => isSameDay(day, now)),
    now,
  )
  const base = skeletonEventsBase(scrollTop)

  // Only on mount (the parent remounts it per week), like WeekView's scroll
  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollTop = scrollTop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="cal-body view-week" aria-busy="true">
      <LoadingLabel text="Loading events…" />
      <div className="week-header" aria-hidden="true">
        {days.map((day) => (
          <div key={day.getDate()} className="day-col-header skeleton-day-col-header">
            <span className="day-name">{day.toLocaleDateString('en-US', { weekday: 'short' })}</span>
            <span className={`day-number${isSameDay(day, now) ? ' today' : ''}`}>{day.getDate()}</span>
          </div>
        ))}
      </div>
      <div className="week-allday skeleton-week-allday" aria-hidden="true" />
      <div className="week-grid" ref={gridRef} aria-hidden="true">
        <div className="week-timeline">
          {HOURS.map((hour) => (
            <div key={hour} className="week-time-label" style={{ top: hour * HOUR_HEIGHT_PX }}>
              {pad(hour)}:00
            </div>
          ))}
          {days.map((day, dayIndex) => (
            <div key={day.getDate()} className="day-col">
              {WEEK_SKELETON_EVENTS.filter((event) => event.day === dayIndex).map(({ offset, duration }, index) => (
                <SkeletonBlock
                  key={index}
                  className="skeleton-week-event"
                  style={{ top: base + offset * HOUR_HEIGHT_PX, height: duration * HOUR_HEIGHT_PX }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// --- Notes ---

const NOTE_FILTER_CHIP_WIDTHS = [52, 78, 64, 90] // px: All + 3 labels
const NOTE_CARD_HEIGHTS = [132, 196, 104, 164, 220, 118, 176, 140] // px, fixed sequence

/** Right side of the Notes header while loading: search, refresh, Archived, `+`. */
export function NotesHeaderSkeleton() {
  return (
    <div className="cal-account">
      <SkeletonBlock className="skeleton-notes-search" />
      <IconButtonPlaceholders count={3} />
    </div>
  )
}

/** Four filter chips and a mosaic of eight notes in columns of at least 260px. */
export function NotesSkeleton() {
  return (
    <div className="skeleton-notes" aria-busy="true">
      <LoadingLabel text="Loading notes…" />
      <div className="notes-filters" aria-hidden="true">
        {NOTE_FILTER_CHIP_WIDTHS.map((width, index) => (
          <SkeletonBlock key={index} className="skeleton-notes-chip" style={{ width }} />
        ))}
      </div>
      <div className="notes-body" aria-hidden="true">
        <div className="skeleton-notes-mosaic">
          {NOTE_CARD_HEIGHTS.map((height, index) => (
            <SkeletonBlock key={index} className="skeleton-note" style={{ height }} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Three columns of four task rows, laid out like `.tasks-columns`. */
export function TasksSkeleton() {
  return (
    <div className="tasks-columns" aria-busy="true">
      <LoadingLabel text="Loading tasks…" />
      {Array.from({ length: TASK_COLUMN_COUNT }, (_, column) => (
        <div key={column} className="task-column" aria-hidden="true">
          <div className="task-column-header">
            <SkeletonBlock
              className="skeleton-task-column-title"
              style={{ width: `${TASK_COLUMN_TITLE_WIDTHS[column]}%` }}
            />
          </div>
          <div className="task-column-body">
            {Array.from({ length: TASK_ROWS_PER_COLUMN }, (_, row) => (
              <div key={row} className="skeleton-task-row">
                <SkeletonBlock className="skeleton-task-check" />
                <div className="skeleton-task-body">
                  <SkeletonBlock
                    className="skeleton-task-title"
                    style={{ width: `${TASK_TITLE_WIDTHS[(row + column * 2) % TASK_TITLE_WIDTHS.length]}%` }}
                  />
                  {row % 2 === 1 && (
                    <SkeletonBlock
                      className="skeleton-task-notes"
                      style={{ width: `${TASK_NOTES_WIDTHS[(row + column) % TASK_NOTES_WIDTHS.length]}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
