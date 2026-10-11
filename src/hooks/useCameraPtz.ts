import { useCallback, useEffect, useRef, useState } from 'react';
import type { PtzDirection } from '../types/camera';
import { PTZ_API_BASE, PTZ_ERROR_DISPLAY_MS, PTZ_HEARTBEAT_MS } from '../constants/camera';

interface CameraPtzControls {
  startMove(direction: PtzDirection): void;
  stopMove(): void;
  goHome(): void;
  error: string | null;
  activeDirection: PtzDirection | null; // for .is-pressed
}

class PtzRequestError extends Error {}

async function postPtz(route: 'move' | 'stop' | 'home', body?: unknown): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${PTZ_API_BASE}/${route}`, {
      method: 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive: route === 'stop', // still delivered if the tab is closing
    });
  } catch {
    throw new PtzRequestError('Camera not responding');
  }
  if (response.ok) return;

  const payload: unknown = await response.json().catch(() => null);
  const message = (payload as { error?: unknown } | null)?.error;
  throw new PtzRequestError(typeof message === 'string' ? message : `HTTP ${response.status}`);
}

// Hold-to-move PTZ against the Vite middleware (spec 09). While a direction
// is held, move is re-sent every PTZ_HEARTBEAT_MS to feed the server watchdog.
// Requests are serialized so a stop can never overtake a pending move.
export function useCameraPtz(): CameraPtzControls {
  const [error, setError] = useState<string | null>(null);
  const [activeDirection, setActiveDirection] = useState<PtzDirection | null>(null);

  const directionRef = useRef<PtzDirection | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const errorTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingMovesRef = useRef(0);

  const clearMovement = useCallback(() => {
    clearInterval(heartbeatRef.current);
    heartbeatRef.current = undefined;
    directionRef.current = null;
    setActiveDirection(null);
  }, []);

  const showError = useCallback(
    (requestError: unknown) => {
      clearMovement();
      const message =
        requestError instanceof PtzRequestError ? requestError.message : 'Camera not responding';
      setError(message);
      clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = setTimeout(() => setError(null), PTZ_ERROR_DISPLAY_MS);
    },
    [clearMovement],
  );

  const enqueue = useCallback(
    (request: () => Promise<void>) => {
      const next = queueRef.current.then(request);
      queueRef.current = next.catch(() => undefined);
      return next.catch(showError);
    },
    [showError],
  );

  const sendMove = useCallback(
    (direction: PtzDirection) => {
      pendingMovesRef.current += 1;
      void enqueue(() =>
        postPtz('move', { direction }).finally(() => {
          pendingMovesRef.current -= 1;
        }),
      );
    },
    [enqueue],
  );

  const startMove = useCallback(
    (direction: PtzDirection) => {
      if (directionRef.current === direction) return;
      // A new direction replaces the previous one without an intermediate stop.
      clearInterval(heartbeatRef.current);
      directionRef.current = direction;
      setActiveDirection(direction);
      sendMove(direction);
      heartbeatRef.current = setInterval(() => {
        const current = directionRef.current;
        // Skip the beat if the camera is slow: never stack moves.
        if (current && pendingMovesRef.current === 0) sendMove(current);
      }, PTZ_HEARTBEAT_MS);
    },
    [sendMove],
  );

  const stopMove = useCallback(() => {
    if (directionRef.current === null) return;
    clearMovement();
    void enqueue(() => postPtz('stop'));
  }, [clearMovement, enqueue]);

  const goHome = useCallback(() => {
    void enqueue(() => postPtz('home'));
  }, [enqueue]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') stopMove();
    }

    window.addEventListener('blur', stopMove);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('blur', stopMove);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopMove();
    };
  }, [stopMove]);

  useEffect(() => () => clearTimeout(errorTimeoutRef.current), []);

  return { startMove, stopMove, goHome, error, activeDirection };
}
