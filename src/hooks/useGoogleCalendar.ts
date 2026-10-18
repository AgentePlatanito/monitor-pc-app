import { useCallback, useEffect, useRef, useState } from 'react';
import { CALENDAR_REFRESH_INTERVAL_MS } from '../constants/calendar';
import {
  CALENDAR_AUTH_START_URL,
  CalendarHttpError,
  fetchCalendarEvents,
  fetchCalendarStatus,
  signOutCalendar,
} from '../services/calendarApi';
import type { CalendarEvent, CalendarNotice, CalendarStatus } from '../types/calendar';

const AUTH_NOTICE_PARAM = 'calendarAuth';
const AUTH_NOTICES: CalendarNotice[] = ['denied', 'scope', 'error'];

export interface GoogleCalendarState {
  status: CalendarStatus;
  email: string | null;
  events: CalendarEvent[];
  isRefreshing: boolean;
  isWeekLoading: boolean; // the shown week has no events loaded nor cached yet
  isOffline: boolean; // the last refresh failed and the week has cached events
  loadError: boolean; // the load failed and the week has no cached events
  notice: CalendarNotice | null;
  signIn: () => void; // redirect to /auth/start
  refresh: () => void;
  signOut: () => void;
}

// `?calendarAuth=denied|scope|error` left by the OAuth callback redirect
function readAuthNotice(): CalendarNotice | null {
  const value = new URLSearchParams(window.location.search).get(AUTH_NOTICE_PARAM);
  return AUTH_NOTICES.find((notice) => notice === value) ?? null;
}

function removeAuthNoticeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(AUTH_NOTICE_PARAM)) return;
  url.searchParams.delete(AUTH_NOTICE_PARAM);
  window.history.replaceState(window.history.state, '', url);
}

// Connection and events of the week starting at `weekStart`
// (Monday 00:00 local). Loads on mount, every hour, on manual refresh and
// whenever `weekStart` changes; the hourly and manual loads only reload the
// shown week. Every loaded week stays in an in-memory cache while the hook is
// mounted: a cached week shows at once and reloads in the background. The
// cache is emptied on sign out and whenever the status stops being `ready`.
export function useGoogleCalendar(weekStart: Date): GoogleCalendarState {
  const [status, setStatus] = useState<CalendarStatus>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(true); // the mount load
  const [isWeekLoading, setIsWeekLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<CalendarNotice | null>(readAuthNotice);

  const syncIdRef = useRef(0); // only the latest sync may write state
  // Loaded events per week, keyed by the week's Monday 00:00 getTime()
  const weekCacheRef = useRef(new Map<number, CalendarEvent[]>());
  const weekStartMs = weekStart.getTime();

  const clearEvents = useCallback(() => {
    weekCacheRef.current.clear();
    setEvents([]);
    setIsWeekLoading(false);
    setIsOffline(false);
    setLoadError(false);
  }, []);

  const markLoadFailure = useCallback((requestedWeekMs: number) => {
    if (weekCacheRef.current.has(requestedWeekMs)) setIsOffline(true);
    else setLoadError(true);
    setIsWeekLoading(false);
  }, []);

  // On mount and week change: the cached events of the new week (or none,
  // with isWeekLoading) until its load arrives
  const showCachedWeek = useCallback(() => {
    const cached = weekCacheRef.current.get(weekStartMs);
    setEvents(cached ?? []);
    setIsWeekLoading(!cached);
    setIsOffline(false);
    setLoadError(false);
    setIsRefreshing(true);
  }, [weekStartMs]);

  // Drops any in-flight sync: only the latest one may write state
  const invalidateSync = useCallback(() => {
    syncIdRef.current++;
  }, []);

  // Callers set isRefreshing to true before calling it
  const sync = useCallback(async () => {
    const syncId = ++syncIdRef.current;
    const isStale = () => syncId !== syncIdRef.current;
    // The cache is written with the requested week, not the one shown later
    const requestedWeekMs = weekStartMs;
    try {
      let session;
      try {
        session = await fetchCalendarStatus();
      } catch (error) {
        if (isStale()) return;
        console.error('Calendar status failed:', error);
        markLoadFailure(requestedWeekMs);
        return;
      }
      if (isStale()) return;

      setEmail(session.email);
      if (!session.configured) {
        clearEvents();
        setStatus('not-configured');
        return;
      }
      if (!session.isLocal) {
        clearEvents();
        setStatus('local-only');
        return;
      }
      if (!session.email) {
        clearEvents();
        setStatus('signed-out');
        return;
      }

      const start = new Date(requestedWeekMs);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      try {
        const loaded = await fetchCalendarEvents(start, end);
        if (isStale()) return;
        weekCacheRef.current.set(requestedWeekMs, loaded);
        setEvents(loaded);
        setIsWeekLoading(false);
        setIsOffline(false);
        setLoadError(false);
        setStatus('ready');
      } catch (error) {
        if (isStale()) return;
        if (error instanceof CalendarHttpError && error.status === 401) {
          clearEvents();
          setEmail(null);
          setStatus('signed-out');
        } else if (error instanceof CalendarHttpError && error.status === 403) {
          clearEvents();
          setEmail(null);
          setStatus('local-only');
        } else {
          console.error('Calendar events failed:', error);
          markLoadFailure(requestedWeekMs);
          setStatus('ready');
        }
      }
    } finally {
      if (!isStale()) setIsRefreshing(false);
    }
  }, [weekStartMs, clearEvents, markLoadFailure]);

  useEffect(() => {
    removeAuthNoticeParam();
  }, []);

  // Mount, every hour and on week change (sync's identity follows weekStart)
  useEffect(() => {
    showCachedWeek();
    void sync();
    const intervalId = setInterval(() => {
      setIsRefreshing(true);
      void sync();
    }, CALENDAR_REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
      invalidateSync(); // drop the in-flight sync on unmount / week change
    };
  }, [sync, invalidateSync, showCachedWeek]);

  const signIn = useCallback(() => {
    setNotice(null);
    window.location.assign(CALENDAR_AUTH_START_URL);
  }, []);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    void sync();
  }, [sync]);

  const signOut = useCallback(() => {
    void (async () => {
      try {
        await signOutCalendar();
      } catch (error) {
        console.error('Calendar sign out failed:', error);
      }
      invalidateSync(); // an in-flight load must not bring the events back
      setIsRefreshing(false);
      clearEvents();
      setEmail(null);
      setNotice(null);
      setStatus('signed-out');
    })();
  }, [clearEvents, invalidateSync]);

  return {
    status,
    email,
    events,
    isRefreshing,
    isWeekLoading,
    isOffline,
    loadError,
    notice,
    signIn,
    refresh,
    signOut,
  };
}
