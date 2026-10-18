import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { ArrowSquareOut, MapPin, VideoCamera, X } from '@phosphor-icons/react';
import { formatEventRange } from '../services/calendarDates';
import type { CalendarEvent } from '../types/calendar';

const POPOVER_GAP_PX = 8; // between the event and the popover
const POPOVER_MARGIN_PX = 8; // minimum distance to the container's edges

interface CalendarEventPopoverProps {
  event: CalendarEvent;
  anchor: HTMLElement; // the clicked event / chip
  containerRef: RefObject<HTMLElement | null>; // .calendar-container (position: relative)
  onClose: (returnFocus: boolean) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

// To the right of the anchor; if it doesn't fit, to the left; otherwise
// below it (or above, when below doesn't fit either). Always clamped inside
// the container, so it never leaves the card.
function placePopover(popover: HTMLElement, anchor: HTMLElement, container: HTMLElement) {
  const box = container.getBoundingClientRect();
  const target = anchor.getBoundingClientRect();
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  const maxLeft = box.width - width - POPOVER_MARGIN_PX;
  const maxTop = box.height - height - POPOVER_MARGIN_PX;

  const right = target.right - box.left + POPOVER_GAP_PX;
  const left = target.left - box.left - POPOVER_GAP_PX - width;
  let x: number;
  let y: number;
  if (right <= maxLeft) {
    x = right;
    y = target.top - box.top;
  } else if (left >= POPOVER_MARGIN_PX) {
    x = left;
    y = target.top - box.top;
  } else {
    x = target.left - box.left;
    const below = target.bottom - box.top + POPOVER_GAP_PX;
    const above = target.top - box.top - POPOVER_GAP_PX - height;
    y = below <= maxTop || above < POPOVER_MARGIN_PX ? below : above;
  }

  popover.style.left = `${clamp(x, POPOVER_MARGIN_PX, maxLeft)}px`;
  popover.style.top = `${clamp(y, POPOVER_MARGIN_PX, maxTop)}px`;
  popover.style.visibility = 'visible';
}

// Glass popover with the details of one event (spec 14), rendered in
// .calendar-container, outside the scroll of .cal-body. Lines without data
// are not rendered. Closes with the X, Esc and a pointerdown outside it and
// its anchor; the card closes it on navigation, Day/Week, the idle return to
// today and when the event no longer exists after a reload.
function CalendarEventPopover({ event, anchor, containerRef, onClose }: CalendarEventPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Placed before paint, and again when the content, the scroll of the
  // views or the window size move the anchor
  useLayoutEffect(() => {
    const popover = popoverRef.current;
    const container = containerRef.current;
    if (!popover || !container) return;
    const place = () => placePopover(popover, anchor, container);
    place();
    container.addEventListener('scroll', place, { capture: true, passive: true });
    window.addEventListener('resize', place);
    return () => {
      container.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
    };
  }, [anchor, containerRef, event]);

  useEffect(() => {
    popoverRef.current?.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') onCloseRef.current(true);
    };
    const onPointerDown = (pointerEvent: PointerEvent) => {
      const target = pointerEvent.target as Node;
      if (popoverRef.current?.contains(target) || anchor.contains(target)) return;
      onCloseRef.current(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [anchor]);

  return (
    <div
      ref={popoverRef}
      className="cal-popover"
      role="dialog"
      aria-label={event.title}
      tabIndex={-1}
      style={{ visibility: 'hidden' }}
    >
      <button
        type="button"
        className="cal-popover-close"
        onClick={() => onClose(true)}
        aria-label="Close"
        title="Close"
      >
        <X />
      </button>
      <div className="cal-popover-title">{event.title}</div>
      <div className="cal-popover-row">
        <span className="cal-popover-dot" style={{ background: `var(--cal-${event.color}-border)` }} />
        <span>{event.calendarName}</span>
      </div>
      <div className="cal-popover-row cal-popover-time">{formatEventRange(event)}</div>
      {event.location && (
        <div className="cal-popover-row">
          <MapPin />
          <span>{event.location}</span>
        </div>
      )}
      {event.meetLink && (
        <a className="cal-popover-row cal-popover-link" href={event.meetLink} target="_blank" rel="noopener noreferrer">
          <VideoCamera />
          <span>Join Google Meet</span>
        </a>
      )}
      {event.description && <p className="cal-popover-desc">{event.description}</p>}
      {event.htmlLink && (
        <a className="cal-popover-row cal-popover-link" href={event.htmlLink} target="_blank" rel="noopener noreferrer">
          <ArrowSquareOut />
          <span>Open in Google Calendar</span>
        </a>
      )}
    </div>
  );
}

export default CalendarEventPopover;
