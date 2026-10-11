import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_POMODORO_SETTINGS,
  POMODORO_SETTING_LIMITS,
  POMODORO_STORAGE_VERSION,
  SOUND_URLS,
  type TransitionSound,
} from '../constants/pomodoro';
import { clearPersistedState, loadPersistedState, savePersistedState } from '../services/timerPersistence';
import type {
  PhaseTransitionContext,
  PhaseTransitionEvent,
  PomodoroSettings,
  PomodoroState,
} from '../types/pomodoro';

export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function playSound(sound: TransitionSound) {
  const audio = new Audio(SOUND_URLS[sound]);
  // Autoplay policy can reject play() (e.g. after a reload with no user
  // gesture); the notification still arrives, so the rejection is ignored.
  void audio.play().catch(() => {});
}

// Defense in depth for updateSettings: the UI already clamps on commit, but
// any caller passing a non-finite or out-of-range value gets a sane one.
function clampSetting(key: keyof PomodoroSettings, value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_POMODORO_SETTINGS[key];
  const { min, max } = POMODORO_SETTING_LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

interface PhaseTransition {
  state: PomodoroState;
  sound?: TransitionSound;
  event?: PhaseTransitionEvent;
}

function nextPhaseState(prev: PomodoroState, settings: PomodoroSettings): PhaseTransition {
  const { focusMinutes, restMinutes, totalReps } = settings;

  if (prev.phase === 'focus') {
    if (prev.currentRep >= totalReps) {
      return {
        state: { ...prev, phase: 'done', timeRemainingSeconds: 0, isRunning: false },
        sound: 'sessionComplete',
        event: 'session-complete',
      };
    }
    return {
      state: { ...prev, phase: 'rest', timeRemainingSeconds: restMinutes * 60 },
      sound: 'focusEnd',
      event: 'focus-end',
    };
  }

  if (prev.phase === 'rest') {
    return {
      state: {
        ...prev,
        phase: 'focus',
        currentRep: prev.currentRep + 1,
        timeRemainingSeconds: focusMinutes * 60,
      },
      sound: 'restEnd',
      event: 'rest-end',
    };
  }

  if (prev.phase === 'idle') {
    return { state: { ...prev, phase: 'focus', timeRemainingSeconds: focusMinutes * 60 } };
  }

  return { state: prev };
}

function computeRemaining(endTimestamp: number): number {
  return Math.max(0, Math.round((endTimestamp - Date.now()) / 1000));
}

interface MultiPhaseTransition {
  state: PomodoroState;
  sound?: TransitionSound;
  events: { event: PhaseTransitionEvent; context: PhaseTransitionContext }[];
}

// Given how far past the current phase's end we already are (overshootMs),
// walks through as many complete phase transitions as needed and returns the
// resulting state, the full ordered list of transition events that occurred
// (one per skipped phase), and only the most recent transition's sound (no
// intermediate sounds are played for skipped phases).
function advancePhases(
  prev: PomodoroState,
  settings: PomodoroSettings,
  overshootMs: number,
): MultiPhaseTransition {
  let current = prev;
  let remainingOvershootMs = overshootMs;
  let lastSound: TransitionSound | undefined;
  const events: { event: PhaseTransitionEvent; context: PhaseTransitionContext }[] = [];

  const maxIterations = settings.totalReps * 2 + 2;
  for (let i = 0; i < maxIterations; i++) {
    const { state: next, sound, event } = nextPhaseState(current, settings);
    if (sound) lastSound = sound;
    if (event) {
      events.push({
        event,
        context: { currentRep: next.currentRep, totalReps: settings.totalReps },
      });
    }
    current = next;

    if (current.phase === 'done') {
      return { state: current, sound: lastSound, events };
    }

    const phaseDurationMs = current.timeRemainingSeconds * 1000;
    if (remainingOvershootMs < phaseDurationMs) {
      const remainingSeconds = Math.max(0, Math.round((phaseDurationMs - remainingOvershootMs) / 1000));
      return {
        state: { ...current, timeRemainingSeconds: remainingSeconds },
        sound: lastSound,
        events,
      };
    }

    remainingOvershootMs -= phaseDurationMs;
  }

  return { state: current, sound: lastSound, events };
}

interface InitialSnapshot {
  settings: PomodoroSettings;
  state: PomodoroState;
  phaseEndTimestamp: number | null;
}

function defaultSnapshot(): InitialSnapshot {
  return {
    settings: DEFAULT_POMODORO_SETTINGS,
    state: {
      phase: 'idle',
      currentRep: 1,
      timeRemainingSeconds: DEFAULT_POMODORO_SETTINGS.focusMinutes * 60,
      isRunning: false,
    },
    phaseEndTimestamp: null,
  };
}

// Builds the state the hook mounts with, restoring a previously persisted
// session when there is a valid one. A session that was running is reconciled
// against the wall clock the same way reconcileWithClock does, but the sound
// and the transition events returned by advancePhases are deliberately
// discarded: those transitions happened while the tab did not exist, so the
// state simply appears already up to date on first paint.
function createInitialSnapshot(): InitialSnapshot {
  const persisted = loadPersistedState();
  if (!persisted) return defaultSnapshot();

  const { settings } = persisted;
  const restored: PomodoroState = {
    phase: persisted.phase,
    currentRep: persisted.currentRep,
    timeRemainingSeconds: persisted.timeRemainingSeconds,
    isRunning: persisted.isRunning,
  };

  if (!persisted.isRunning || persisted.phaseEndTimestamp === null) {
    return {
      settings,
      state: { ...restored, isRunning: false },
      phaseEndTimestamp: null,
    };
  }

  const remaining = computeRemaining(persisted.phaseEndTimestamp);
  if (remaining > 0) {
    return {
      settings,
      state: { ...restored, timeRemainingSeconds: remaining },
      phaseEndTimestamp: persisted.phaseEndTimestamp,
    };
  }

  const overshootMs = Date.now() - persisted.phaseEndTimestamp;
  const { state: next } = advancePhases(restored, settings, overshootMs);
  return {
    settings,
    state: next,
    phaseEndTimestamp: next.phase === 'done' ? null : Date.now() + next.timeRemainingSeconds * 1000,
  };
}

export interface UsePomodoroTimerOptions {
  onPhaseTransition?: (event: PhaseTransitionEvent, context: PhaseTransitionContext) => void;
}

export function usePomodoroTimer(options: UsePomodoroTimerOptions = {}) {
  // Read once per mount and shared by the settings/state initializers and the
  // phase-end ref below, so localStorage is only parsed a single time.
  const [initial] = useState(createInitialSnapshot);

  const [settings, setSettings] = useState<PomodoroSettings>(initial.settings);
  const [state, setState] = useState<PomodoroState>(initial.state);

  const onPhaseTransitionRef = useRef(options.onPhaseTransition);
  useEffect(() => {
    onPhaseTransitionRef.current = options.onPhaseTransition;
  }, [options.onPhaseTransition]);

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // epoch ms marking when the current phase should end; null while not running.
  const phaseEndTimestampRef = useRef<number | null>(initial.phaseEndTimestamp);

  // Mirrors the full timer state into localStorage on every state/settings
  // change, with no debounce, so a reload (or a closed browser) can pick the
  // session back up exactly where it was. phaseEndTimestamp is only meaningful
  // while running; when paused the frozen timeRemainingSeconds is the truth.
  useEffect(() => {
    // A finished session is stored as a fresh idle record instead of as 'done':
    // the progress is gone, but the customized durations must survive, so a
    // later reload starts clean rather than reopening a session that ended.
    if (state.phase === 'done') {
      savePersistedState({
        version: POMODORO_STORAGE_VERSION,
        settings,
        phase: 'idle',
        currentRep: 1,
        timeRemainingSeconds: settings.focusMinutes * 60,
        isRunning: false,
        phaseEndTimestamp: null,
      });
      return;
    }

    savePersistedState({
      version: POMODORO_STORAGE_VERSION,
      settings,
      phase: state.phase,
      currentRep: state.currentRep,
      timeRemainingSeconds: state.timeRemainingSeconds,
      isRunning: state.isRunning,
      phaseEndTimestamp: state.isRunning ? phaseEndTimestampRef.current : null,
    });
  }, [state, settings]);

  // Recomputes timeRemainingSeconds against phaseEndTimestampRef instead of
  // decrementing a counter, so it stays correct even if setInterval ticks
  // were throttled or missed while the tab was in the background. Used by
  // both the 1s tick and the visibilitychange listener. Side effects (sound,
  // transition callback) run here, outside the setState updater, so React
  // StrictMode's double-invocation of updaters doesn't duplicate them.
  const reconcileWithClock = useCallback(() => {
    const endTimestamp = phaseEndTimestampRef.current;
    if (endTimestamp == null) return;

    const prev = stateRef.current;
    const remaining = computeRemaining(endTimestamp);
    if (remaining > 0) {
      setState({ ...prev, timeRemainingSeconds: remaining });
      return;
    }

    const overshootMs = Date.now() - endTimestamp;
    const { state: next, sound, events } = advancePhases(prev, settingsRef.current, overshootMs);
    if (next.phase === 'done') clearPersistedState();
    if (sound) playSound(sound);
    for (const { event, context } of events) {
      onPhaseTransitionRef.current?.(event, context);
    }
    phaseEndTimestampRef.current = next.phase === 'done' ? null : Date.now() + next.timeRemainingSeconds * 1000;
    setState(next);
  }, []);

  // 1s tick loop; each tick reconciles against the phase end timestamp
  // instead of decrementing a counter.
  useEffect(() => {
    if (!state.isRunning) return;

    const intervalId = window.setInterval(() => {
      reconcileWithClock();
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [state.isRunning, reconcileWithClock]);

  // Forces an immediate reconcile when the tab regains visibility, covering
  // the case where the browser paused/throttled the setInterval while it was
  // hidden and the next tick would otherwise arrive late.
  useEffect(() => {
    if (!state.isRunning) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        reconcileWithClock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [state.isRunning, reconcileWithClock]);

  const start = useCallback(() => {
    if (stateRef.current.phase === 'idle' || stateRef.current.phase === 'done') {
      playSound('sessionStart');
    }

    setState((prev) => {
      if (prev.phase === 'done') {
        const timeRemainingSeconds = settingsRef.current.focusMinutes * 60;
        phaseEndTimestampRef.current = Date.now() + timeRemainingSeconds * 1000;
        return {
          phase: 'focus',
          currentRep: 1,
          timeRemainingSeconds,
          isRunning: true,
        };
      }
      phaseEndTimestampRef.current = Date.now() + prev.timeRemainingSeconds * 1000;
      return {
        ...prev,
        phase: prev.phase === 'idle' ? 'focus' : prev.phase,
        isRunning: true,
      };
    });
  }, []);

  const pause = useCallback(() => {
    phaseEndTimestampRef.current = null;
    setState((prev) => ({ ...prev, isRunning: false }));
  }, []);

  const reset = useCallback(() => {
    phaseEndTimestampRef.current = null;
    // Drops the saved session progress. The persistence effect then writes a
    // fresh idle record with the current settings, so a later reload starts
    // clean without losing the user's customized durations.
    clearPersistedState();
    setState({
      phase: 'idle',
      currentRep: 1,
      timeRemainingSeconds: settingsRef.current.focusMinutes * 60,
      isRunning: false,
    });
  }, []);

  const skip = useCallback(() => {
    const prev = stateRef.current;
    if (prev.phase === 'idle' || prev.phase === 'done') return;
    const { state: next, sound, event } = nextPhaseState(prev, settingsRef.current);
    if (next.phase === 'done') clearPersistedState();
    if (sound) playSound(sound);
    if (event) {
      onPhaseTransitionRef.current?.(event, {
        currentRep: next.currentRep,
        totalReps: settingsRef.current.totalReps,
      });
    }
    phaseEndTimestampRef.current = next.phase === 'done' ? null : Date.now() + next.timeRemainingSeconds * 1000;
    setState(next);
  }, []);

  const updateSettings = useCallback((partial: Partial<PomodoroSettings>) => {
    const next = { ...settingsRef.current };
    for (const key of Object.keys(partial) as (keyof PomodoroSettings)[]) {
      const value = partial[key];
      if (value !== undefined) next[key] = clampSetting(key, value);
    }
    settingsRef.current = next;
    setSettings(next);

    // Mirrors the prototype's `timeRemaining = focusTime` on settings
    // change while idle, updating the display immediately.
    setState((prev) => {
      if (prev.isRunning || prev.phase !== 'idle') return prev;
      const focusSeconds = next.focusMinutes * 60;
      if (prev.timeRemainingSeconds === focusSeconds) return prev;
      return { ...prev, timeRemainingSeconds: focusSeconds };
    });
  }, []);

  return { settings, state, start, pause, reset, skip, updateSettings };
}
