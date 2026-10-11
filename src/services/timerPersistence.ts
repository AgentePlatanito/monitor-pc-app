import { POMODORO_STORAGE_KEY, POMODORO_STORAGE_VERSION } from '../constants/pomodoro';
import type { PersistedTimerStateV1, PomodoroPhase, PomodoroSettings } from '../types/pomodoro';

const PHASES: PomodoroPhase[] = ['idle', 'focus', 'rest', 'done'];

function isPhase(value: unknown): value is PomodoroPhase {
  return typeof value === 'string' && (PHASES as string[]).includes(value);
}

function isSettings(value: unknown): value is PomodoroSettings {
  if (typeof value !== 'object' || value === null) return false;
  const settings = value as Record<string, unknown>;
  return (
    typeof settings.focusMinutes === 'number' &&
    typeof settings.restMinutes === 'number' &&
    typeof settings.totalReps === 'number'
  );
}

export function savePersistedState(data: PersistedTimerStateV1): void {
  try {
    window.localStorage.setItem(POMODORO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be unavailable (private mode, quota exceeded). Persistence
    // is best-effort: never let it break the running timer.
  }
}

// Validates the full shape before trusting it. Anything unexpected — missing
// key, invalid JSON, wrong types, unknown phase, different schema version —
// returns null so the app starts as if nothing had been saved.
export function loadPersistedState(): PersistedTimerStateV1 | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(POMODORO_STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const data = parsed as Record<string, unknown>;

  if (data.version !== POMODORO_STORAGE_VERSION) return null;
  if (!isSettings(data.settings)) return null;
  if (!isPhase(data.phase)) return null;
  if (typeof data.currentRep !== 'number') return null;
  if (typeof data.timeRemainingSeconds !== 'number') return null;
  if (typeof data.isRunning !== 'boolean') return null;
  if (data.phaseEndTimestamp !== null && typeof data.phaseEndTimestamp !== 'number') return null;

  return {
    version: POMODORO_STORAGE_VERSION,
    settings: data.settings,
    phase: data.phase,
    currentRep: data.currentRep,
    timeRemainingSeconds: data.timeRemainingSeconds,
    isRunning: data.isRunning,
    phaseEndTimestamp: data.phaseEndTimestamp,
  };
}

export function clearPersistedState(): void {
  try {
    window.localStorage.removeItem(POMODORO_STORAGE_KEY);
  } catch {
    // Same as savePersistedState: best-effort, never throws into the caller.
  }
}
