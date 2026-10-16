import { useCallback, useEffect, useRef, useState } from 'react';
import { CALENDAR_REFRESH_INTERVAL_MS } from '../constants/calendar';
import {
  CALENDAR_AUTH_START_URL,
  CalendarHttpError,
  fetchCalendarEvents,
  fetchCalendarStatus,
  pollDeviceFlow,
  signOutCalendar,
  startDeviceFlow,
  type DeviceFlowStart,
} from '../services/calendarApi';
import type { CalendarEvent, CalendarNotice, CalendarStatus } from '../types/calendar';

const AUTH_NOTICE_PARAM = 'calendarAuth';
const AUTH_NOTICES: CalendarNotice[] = ['denied', 'scope', 'error'];

export interface GoogleCalendarState {
  status: CalendarStatus;
  email: string | null;
  canConnect: boolean;
  deviceCode: { userCode: string; verificationUrl: string; expiresAt: number } | null;
  events: CalendarEvent[];
  isRefreshing: boolean;
  isOffline: boolean; // the last refresh failed and there are previous events
  loadError: boolean; // the load failed and there are no previous events
  notice: CalendarNotice | null;
  signIn: () => void; // localhost: redirect to /auth/start. LAN: device flow
  cancelDeviceFlow: () => void;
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

// Session, device flow and events of the week starting at `weekStart`
// (Monday 00:00 local). Loads on mount, every hour, on manual refresh and
// whenever `weekStart` changes.
export function useGoogleCalendar(weekStart: Date): GoogleCalendarState {
  const [status, setStatus] = useState<CalendarStatus>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const [canConnect, setCanConnect] = useState(false);
  const [deviceFlow, setDeviceFlow] = useState<DeviceFlowStart | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(true); // the mount load
  const [isOffline, setIsOffline] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState<CalendarNotice | null>(readAuthNotice);

  const syncIdRef = useRef(0); // only the latest sync may write state
  const hasLoadedRef = useRef(false); // a load succeeded for the shown session
  const deviceFlowRef = useRef<DeviceFlowStart | null>(null);
  const weekStartMs = weekStart.getTime();

  const clearEvents = useCallback(() => {
    hasLoadedRef.current = false;
    setEvents([]);
    setIsOffline(false);
    setLoadError(false);
  }, []);

  const markLoadFailure = useCallback(() => {
    if (hasLoadedRef.current) setIsOffline(true);
    else setLoadError(true);
  }, []);

  // Drops any in-flight sync: only the latest one may write state
  const invalidateSync = useCallback(() => {
    syncIdRef.current++;
  }, []);

  // Callers set isRefreshing to true before calling it
  const sync = useCallback(async () => {
    const syncId = ++syncIdRef.current;
    const isStale = () => syncId !== syncIdRef.current;
    try {
      let session;
      try {
        session = await fetchCalendarStatus();
      } catch (error) {
        if (isStale()) return;
        console.error('Calendar status failed:', error);
        markLoadFailure();
        return;
      }
      if (isStale()) return;

      setEmail(session.email);
      setCanConnect(session.canConnect);
      if (!session.configured) {
        clearEvents();
        setStatus('not-configured');
        return;
      }
      if (!session.email) {
        clearEvents();
        setStatus(deviceFlowRef.current ? 'device-pending' : 'signed-out');
        return;
      }
      if (!session.calendarConnected) {
        clearEvents();
        setStatus('needs-connection');
        return;
      }

      const start = new Date(weekStartMs);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      try {
        const loaded = await fetchCalendarEvents(start, end);
        if (isStale()) return;
        hasLoadedRef.current = true;
        setEvents(loaded);
        setIsOffline(false);
        setLoadError(false);
        setStatus('ready');
      } catch (error) {
        if (isStale()) return;
        if (error instanceof CalendarHttpError && error.status === 401) {
          clearEvents();
          setEmail(null);
          setStatus('signed-out');
        } else if (error instanceof CalendarHttpError && error.status === 409) {
          clearEvents();
          setStatus('needs-connection');
        } else {
          console.error('Calendar events failed:', error);
          markLoadFailure();
          setStatus('ready');
        }
      }
    } finally {
      if (!isStale()) setIsRefreshing(false);
    }
  }, [weekStartMs, clearEvents, markLoadFailure]);

  // Latest sync for the device flow poller, so a week change doesn't restart it
  const syncRef = useRef(sync);
  useEffect(() => {
    syncRef.current = sync;
    deviceFlowRef.current = deviceFlow;
  }, [sync, deviceFlow]);

  useEffect(() => {
    removeAuthNoticeParam();
  }, []);

  // Mount, every hour and on week change (sync's identity follows weekStart)
  useEffect(() => {
    void sync();
    const intervalId = setInterval(() => {
      setIsRefreshing(true);
      void sync();
    }, CALENDAR_REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
      invalidateSync(); // drop the in-flight sync on unmount / week change
    };
  }, [sync, invalidateSync]);

  // Device flow: poll every intervalSec until ok / denied / expired
  useEffect(() => {
    if (!deviceFlow) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const finish = (result: CalendarNotice | null) => {
      setDeviceFlow(null);
      deviceFlowRef.current = null;
      if (result) {
        setNotice(result);
        setStatus('signed-out');
      } else {
        setIsRefreshing(true);
        void syncRef.current();
      }
    };

    const schedule = (intervalSec: number) => {
      timer = setTimeout(() => void tick(), intervalSec * 1000);
    };

    const tick = async () => {
      if (Date.now() >= deviceFlow.expiresAt) {
        finish('expired');
        return;
      }
      try {
        const result = await pollDeviceFlow(deviceFlow.flowId);
        if (cancelled) return;
        if (result.status === 'pending') schedule(result.intervalSec ?? deviceFlow.intervalSec);
        else finish(result.status === 'ok' ? null : result.status);
      } catch (error) {
        if (cancelled) return;
        console.error('Calendar device poll failed:', error);
        schedule(deviceFlow.intervalSec); // transient: keep trying until it expires
      }
    };

    schedule(deviceFlow.intervalSec);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deviceFlow]);

  const signIn = useCallback(() => {
    setNotice(null);
    if (canConnect) {
      window.location.assign(CALENDAR_AUTH_START_URL);
      return;
    }
    void (async () => {
      try {
        const flow = await startDeviceFlow();
        deviceFlowRef.current = flow;
        setDeviceFlow(flow);
        setStatus('device-pending');
      } catch (error) {
        console.error('Calendar device flow failed to start:', error);
        setNotice('error');
      }
    })();
  }, [canConnect]);

  const cancelDeviceFlow = useCallback(() => {
    deviceFlowRef.current = null;
    setDeviceFlow(null);
    setStatus('signed-out');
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
    canConnect,
    deviceCode: deviceFlow
      ? { userCode: deviceFlow.userCode, verificationUrl: deviceFlow.verificationUrl, expiresAt: deviceFlow.expiresAt }
      : null,
    events,
    isRefreshing,
    isOffline,
    loadError,
    notice,
    signIn,
    cancelDeviceFlow,
    refresh,
    signOut,
  };
}
